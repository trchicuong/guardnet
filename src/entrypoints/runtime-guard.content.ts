import {
  classifyExfiltrationSink,
  detectClickFixCommand,
  type RuntimeThreatKind,
} from '../core/detectors/runtime-guard';

const SENSITIVE_RUNTIME_FIELD_RE = /password|passwd|pin|otp|cvv|cvc|cccd|cmnd|seed|mnemonic/i;

function emitRuntimeAlert(kind: RuntimeThreatKind, evidence: string): void {
  try {
    window.dispatchEvent(
      new CustomEvent('guardnet:runtime-alert', {
        detail: JSON.stringify({ kind, evidence }),
      }),
    );
  } catch {
    // Ignore dispatch errors in restricted contexts
  }
}

function pageHasCredentialInputs(): boolean {
  if (document.querySelector('input[type="password"]')) return true;
  const inputs = document.querySelectorAll('input');
  for (let i = 0; i < Math.min(inputs.length, 20); i++) {
    const el = inputs[i];
    if (!el || el.type === 'hidden') continue;
    const desc = `${el.name ?? ''} ${el.id ?? ''} ${el.placeholder ?? ''} ${el.getAttribute('autocomplete') ?? ''}`;
    if (SENSITIVE_RUNTIME_FIELD_RE.test(desc)) return true;
  }
  return false;
}

function resolveFetchUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

function userSelectionMatches(text: string): boolean {
  try {
    const selected = window.getSelection()?.toString().trim() ?? '';
    if (!selected) return false;
    return selected.includes(text.trim()) || text.trim().includes(selected);
  } catch {
    return false;
  }
}

export default defineContentScript({
  matches: ['<all_urls>'],
  world: 'MAIN',
  runAt: 'document_start',
  main() {
    // 1. Intercept fetch() exfiltration to Telegram Bot API / Discord Webhooks / Dropboxes
    if (typeof window.fetch === 'function') {
      const origFetch = window.fetch.bind(window);
      window.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
        const targetUrl = resolveFetchUrl(input);
        const match = classifyExfiltrationSink(targetUrl, window.location.hostname);
        if (match && pageHasCredentialInputs()) {
          emitRuntimeAlert(match.kind, match.targetHost);
          return Promise.reject(new Error('GuardNet blocked suspicious credential exfiltration'));
        }
        return origFetch(input, init);
      };
    }

    // 2. Intercept XMLHttpRequest exfiltration
    const xhrProto = window.XMLHttpRequest?.prototype;
    if (xhrProto && typeof xhrProto.open === 'function') {
      const origOpen = xhrProto.open as (
        method: string,
        url: string | URL,
        async?: boolean,
        username?: string | null,
        password?: string | null,
      ) => void;
      const blockedXhr = new WeakMap<XMLHttpRequest, { kind: RuntimeThreatKind; host: string }>();

      xhrProto.open = function (
        method: string,
        url: string | URL,
        asyncFlag = true,
        username?: string | null,
        password?: string | null,
      ): void {
        const targetUrl = typeof url === 'string' ? url : url.href;
        const match = classifyExfiltrationSink(targetUrl, window.location.hostname);
        if (match && pageHasCredentialInputs()) {
          blockedXhr.set(this, { kind: match.kind, host: match.targetHost });
        } else {
          blockedXhr.delete(this);
        }
        origOpen.call(this, method, url, Boolean(asyncFlag), username ?? null, password ?? null);
      };

      const origSend = xhrProto.send;
      xhrProto.send = function (body?: Document | XMLHttpRequestBodyInit | null): void {
        const flagged = blockedXhr.get(this);
        if (flagged) {
          emitRuntimeAlert(flagged.kind, flagged.host);
          this.abort();
          return;
        }
        origSend.call(this, body);
      };
    }

    // 3. Intercept navigator.sendBeacon exfiltration
    if (navigator && typeof navigator.sendBeacon === 'function') {
      const origBeacon = navigator.sendBeacon.bind(navigator);
      navigator.sendBeacon = (url: string | URL, data?: BodyInit | null): boolean => {
        const targetUrl = typeof url === 'string' ? url : url.href;
        const match = classifyExfiltrationSink(targetUrl, window.location.hostname);
        if (match && pageHasCredentialInputs()) {
          emitRuntimeAlert(match.kind, match.targetHost);
          return false;
        }
        return origBeacon(url, data);
      };
    }

    // 4. Intercept ClickFix / Fake CAPTCHA clipboard command injection
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      const origWriteText = navigator.clipboard.writeText.bind(navigator.clipboard);
      navigator.clipboard.writeText = (text: string): Promise<void> => {
        const clickfix = detectClickFixCommand(text);
        if (clickfix.matched && !userSelectionMatches(text)) {
          emitRuntimeAlert('clickfix_clipboard', clickfix.indicator);
          return Promise.reject(new Error('GuardNet blocked suspicious clipboard payload'));
        }
        return origWriteText(text);
      };
    }

    // 5. Catch copy-event clipboard hijacking (e.clipboardData.setData with shell payload)
    document.addEventListener(
      'copy',
      (e: ClipboardEvent) => {
        const selected = window.getSelection()?.toString().trim() ?? '';
        if (selected.length >= 12) return;
        const active = document.activeElement as HTMLInputElement | HTMLTextAreaElement | null;
        const candidate = active && 'value' in active ? String(active.value ?? '') : '';
        if (!candidate) return;
        const clickfix = detectClickFixCommand(candidate);
        if (clickfix.matched) {
          e.preventDefault();
          e.stopImmediatePropagation();
          emitRuntimeAlert('clickfix_clipboard', clickfix.indicator);
        }
      },
      true,
    );
  },
});
