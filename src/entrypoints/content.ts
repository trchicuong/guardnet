import type { AnalysisResult, FormSnapshot, PageSnapshot } from '../core/engine/types';
import { sendMessage } from '../platform/messaging';
import { formatSignalMessage } from '../ui/i18n/signal-messages';

const MAX_VISIBLE_TEXT_CHARS = 50_000;
const BANNER_HOST_ID = 'guardnet-banner-root';
const SENSITIVE_FIELD_RE =
  /password|passwd|pin|otp|token|cvv|cvc|card|credit|cccd|cmnd|passport|ssn|account|secret|seed/i;

function extractVisibleText(limit: number): string {
  const root = document.body ?? document.documentElement;
  if (!root) return '';
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let out = '';
  let node: Node | null = walker.nextNode();
  while (node && out.length < limit) {
    const parentTag = node.parentElement?.tagName;
    if (parentTag !== 'SCRIPT' && parentTag !== 'STYLE' && parentTag !== 'NOSCRIPT') {
      const chunk = (node.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (chunk) {
        out += out ? ` ${chunk}` : chunk;
      }
    }
    node = walker.nextNode();
  }
  return out.slice(0, limit);
}

function collectPageSnapshot(): PageSnapshot {
  const visibleText = extractVisibleText(MAX_VISIBLE_TEXT_CHARS);

  const forms: FormSnapshot[] = [];
  const formEls = document.querySelectorAll('form');
  for (let i = 0; i < Math.min(formEls.length, 25); i++) {
    const form = formEls[i]!;
    const actionAttr = form.getAttribute('action');
    let actionUrl: string | null = null;
    if (actionAttr) {
      try {
        actionUrl = new URL(actionAttr, window.location.href).href;
      } catch {
        actionUrl = null;
      }
    }

    const inputs = form.querySelectorAll('input, select, textarea');
    let hasPasswordInput = false;
    let sensitiveFieldCount = 0;
    for (let j = 0; j < inputs.length; j++) {
      const el = inputs[j] as HTMLInputElement;
      const type = (el.type ?? '').toLowerCase();
      if (type === 'password') {
        hasPasswordInput = true;
      }
      const descriptor = `${el.name ?? ''} ${el.id ?? ''} ${el.placeholder ?? ''} ${el.getAttribute('autocomplete') ?? ''}`;
      if (SENSITIVE_FIELD_RE.test(descriptor) || type === 'password') {
        sensitiveFieldCount++;
      }
    }

    const style = window.getComputedStyle(form);
    const isHidden =
      style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0';

    forms.push({
      actionUrl,
      hasPasswordInput,
      hasHiddenCredentialInput: isHidden && (hasPasswordInput || sensitiveFieldCount > 0),
      sensitiveFieldCount,
      inputCount: inputs.length,
    });
  }

  // Also detect standalone password inputs outside <form>
  const standalonePwd = document.querySelectorAll('input[type="password"]');
  if (standalonePwd.length > 0 && forms.length === 0) {
    forms.push({
      actionUrl: null,
      hasPasswordInput: true,
      hasHiddenCredentialInput: false,
      sensitiveFieldCount: standalonePwd.length,
      inputCount: document.querySelectorAll('input').length,
    });
  }

  let hiddenExternalIframeCount = 0;
  const iframes = document.querySelectorAll('iframe');
  for (let i = 0; i < Math.min(iframes.length, 30); i++) {
    const frame = iframes[i]!;
    const src = frame.getAttribute('src');
    if (!src) continue;
    try {
      const targetOrigin = new URL(src, window.location.href).origin;
      if (targetOrigin === window.location.origin) continue;
      const st = window.getComputedStyle(frame);
      const rect = frame.getBoundingClientRect();
      if (
        frame.hidden ||
        st.display === 'none' ||
        st.visibility === 'hidden' ||
        st.opacity === '0' ||
        rect.width <= 1 ||
        rect.height <= 1
      ) {
        hiddenExternalIframeCount++;
      }
    } catch {
      // Ignore invalid iframe src
    }
  }

  const anchors = document.querySelectorAll('a[href]');
  let externalLinks = 0;
  const sampledLinks = Math.min(anchors.length, 150);
  for (let i = 0; i < sampledLinks; i++) {
    const href = anchors[i]!.getAttribute('href');
    if (!href || href.startsWith('#') || href.startsWith('javascript:')) continue;
    try {
      const parsed = new URL(href, window.location.href);
      if (parsed.hostname && parsed.hostname !== window.location.hostname) {
        externalLinks++;
      }
    } catch {
      // Ignore
    }
  }
  const externalLinkRatio = sampledLinks > 0 ? externalLinks / sampledLinks : 0;

  let mixedContentCount = 0;
  if (window.location.protocol === 'https:') {
    const activeRefs = document.querySelectorAll('script[src^="http://"], link[href^="http://"]');
    mixedContentCount = activeRefs.length;
  }

  const brandCues: string[] = [];
  const cueNodes = document.querySelectorAll('h1, h2, img[alt], [aria-label], form legend');
  for (let i = 0; i < Math.min(cueNodes.length, 25); i++) {
    const node = cueNodes[i]!;
    const txt =
      node.getAttribute('alt') ?? node.getAttribute('aria-label') ?? node.textContent ?? '';
    const cleaned = txt.replace(/\s+/g, ' ').trim();
    if (cleaned && cleaned.length <= 120) {
      brandCues.push(cleaned);
    }
  }

  let metaRefreshDelaySec: number | null = null;
  const metaRefresh = document.querySelector('meta[http-equiv="refresh" i]');
  if (metaRefresh) {
    const content = metaRefresh.getAttribute('content') ?? '';
    const delay = Number.parseFloat(content.split(';')[0] ?? '');
    if (Number.isFinite(delay) && delay >= 0) {
      metaRefreshDelaySec = delay;
    }
  }

  const getMetaContent = (selector: string): string => {
    const el = document.querySelector(selector);
    return (el?.getAttribute('content') ?? '').replace(/\s+/g, ' ').trim().slice(0, 400);
  };

  let hasFullscreenCredentialOverlay = false;
  const pwdInputs = document.querySelectorAll('input[type="password"]');
  if (pwdInputs.length > 0) {
    const vw = window.innerWidth || 0;
    const vh = window.innerHeight || 0;
    if (vw > 0 && vh > 0) {
      for (let i = 0; i < Math.min(pwdInputs.length, 5); i++) {
        let el: HTMLElement | null = pwdInputs[i] as HTMLElement;
        while (el && el !== document.body && el !== document.documentElement) {
          const st = window.getComputedStyle(el);
          if (st.position === 'fixed' || st.position === 'sticky') {
            const rect = el.getBoundingClientRect();
            if (rect.width >= vw * 0.65 && rect.height >= vh * 0.65) {
              hasFullscreenCredentialOverlay = true;
              break;
            }
          }
          el = el.parentElement;
        }
        if (hasFullscreenCredentialOverlay) break;
      }
    }
  }

  return {
    url: window.location.href,
    hostname: window.location.hostname,
    protocol: window.location.protocol,
    title: document.title.slice(0, 200),
    metaDescription: getMetaContent('meta[name="description" i]'),
    metaKeywords: getMetaContent('meta[name="keywords" i]'),
    ogTitle: getMetaContent('meta[property="og:title" i]'),
    ogDescription: getMetaContent('meta[property="og:description" i]'),
    visibleText,
    forms,
    hiddenExternalIframeCount,
    externalLinkRatio,
    mixedContentCount,
    brandCues,
    metaRefreshDelaySec,
    hasFullscreenCredentialOverlay,
  };
}

function createShieldSvg(color: string): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', '18');
  svg.setAttribute('height', '18');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', color);
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');

  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z');
  const line1 = document.createElementNS(ns, 'line');
  line1.setAttribute('x1', '12');
  line1.setAttribute('y1', '8');
  line1.setAttribute('x2', '12');
  line1.setAttribute('y2', '12');
  const line2 = document.createElementNS(ns, 'line');
  line2.setAttribute('x1', '12');
  line2.setAttribute('y1', '16');
  line2.setAttribute('x2', '12.01');
  line2.setAttribute('y2', '16');

  svg.append(path, line1, line2);
  return svg;
}

function removeBanner(): void {
  document.getElementById(BANNER_HOST_ID)?.remove();
}

function renderShadowBanner(
  result: AnalysisResult,
  lang: 'en' | 'vi',
  onDismiss: () => void,
): void {
  removeBanner();

  const isDanger = result.verdict === 'danger';
  const accent = isDanger ? '#D70015' : '#B25000';
  const host = document.createElement('div');
  host.id = BANNER_HOST_ID;
  host.style.cssText = 'position:fixed;top:16px;right:16px;z-index:2147483647;max-width:368px;';

  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = `
    .gn-card {
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", system-ui, "Segoe UI", sans-serif;
      background: #FFFFFF;
      color: #1D1D1F;
      border: 1px solid rgba(0, 0, 0, 0.08);
      border-radius: 16px;
      padding: 14px 16px;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.14);
      width: 352px;
      box-sizing: border-box;
      -webkit-font-smoothing: antialiased;
    }
    @media (prefers-color-scheme: dark) {
      .gn-card {
        background: #242426;
        color: #F5F5F7;
        border-color: rgba(255, 255, 255, 0.12);
        box-shadow: 0 12px 32px rgba(0, 0, 0, 0.55);
      }
      .gn-meta { color: #A1A1A6 !important; }
      .gn-btn { border-color: rgba(255, 255, 255, 0.16) !important; color: #F5F5F7 !important; }
      .gn-btn:hover { background: #313135 !important; }
    }
    .gn-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .gn-title-wrap { display: flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 600; letter-spacing: -0.01em; }
    .gn-score {
      font-variant-numeric: tabular-nums;
      font-size: 12px;
      font-weight: 600;
      color: ${accent};
    }
    .gn-meta { font-size: 13px; color: #6E6E73; margin: 6px 0 8px; line-height: 1.4; }
    .gn-list { margin: 0 0 12px; padding-left: 18px; font-size: 13px; line-height: 1.45; }
    .gn-actions { display: flex; justify-content: flex-end; gap: 8px; }
    .gn-btn {
      font-family: inherit;
      background: transparent;
      border: 1px solid rgba(0, 0, 0, 0.12);
      border-radius: 10px;
      padding: 6px 12px;
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
      color: #1D1D1F;
    }
    .gn-btn:hover { background: #F5F5F7; }
  `;

  const card = document.createElement('div');
  card.className = 'gn-card';

  const head = document.createElement('div');
  head.className = 'gn-head';

  const titleWrap = document.createElement('div');
  titleWrap.className = 'gn-title-wrap';
  titleWrap.appendChild(createShieldSvg(accent));
  const titleText = document.createElement('span');
  titleText.textContent = isDanger
    ? lang === 'vi'
      ? 'GuardNet: Nguy co cao'
      : 'GuardNet: High Risk Detected'
    : lang === 'vi'
      ? 'GuardNet: Canh bao than trong'
      : 'GuardNet: Caution Advised';
  titleWrap.appendChild(titleText);

  const scoreEl = document.createElement('span');
  scoreEl.className = 'gn-score';
  scoreEl.textContent = `Risk ${result.riskScore}/100`;

  head.append(titleWrap, scoreEl);

  const meta = document.createElement('div');
  meta.className = 'gn-meta';
  meta.textContent = result.etldPlusOne || result.hostname;

  const list = document.createElement('ul');
  list.className = 'gn-list';
  for (const sig of result.signals.slice(0, 2)) {
    const li = document.createElement('li');
    li.textContent = formatSignalMessage(sig.i18nKey, lang, sig.i18nParams, sig.evidence);
    list.appendChild(li);
  }

  const actions = document.createElement('div');
  actions.className = 'gn-actions';
  const dismissBtn = document.createElement('button');
  dismissBtn.type = 'button';
  dismissBtn.className = 'gn-btn';
  dismissBtn.textContent = lang === 'vi' ? 'Bo qua' : 'Dismiss';
  dismissBtn.addEventListener('click', () => {
    removeBanner();
    onDismiss();
  });
  actions.appendChild(dismissBtn);

  card.append(head, meta, list, actions);
  shadow.append(style, card);
  (document.documentElement || document.body).appendChild(host);
}

export default defineContentScript({
  matches: ['<all_urls>'],
  runAt: 'document_idle',
  main() {
    const dismissedUrls = new Set<string>();
    let lastAnalyzedUrl = '';
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;

    const runAnalysis = async () => {
      const currentUrl = window.location.href;
      if (
        currentUrl.startsWith('chrome-extension://') ||
        currentUrl.startsWith('chrome://') ||
        currentUrl === lastAnalyzedUrl
      ) {
        return;
      }
      lastAnalyzedUrl = currentUrl;

      try {
        const snapshot = collectPageSnapshot();
        const result = await sendMessage('analyzePageSnapshot', snapshot);
        if (
          (result.verdict === 'caution' || result.verdict === 'danger') &&
          !dismissedUrls.has(currentUrl)
        ) {
          const status = await sendMessage('getTabStatus', {});
          const lang = status.config.settings.language;
          renderShadowBanner(result, lang, () => {
            dismissedUrls.add(currentUrl);
          });
        } else {
          removeBanner();
        }
      } catch {
        // Extension context may be invalidated during reload
      }
    };

    const scheduleCheck = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        if (window.location.href !== lastAnalyzedUrl) {
          void runAnalysis();
        }
      }, 600);
    };

    void runAnalysis();
    window.addEventListener('popstate', scheduleCheck);
    window.addEventListener('hashchange', scheduleCheck);

    const observer = new MutationObserver(() => {
      if (window.location.href !== lastAnalyzedUrl) {
        scheduleCheck();
      }
    });
    if (document.documentElement) {
      observer.observe(document.documentElement, { childList: true, subtree: true });
    }
  },
});
