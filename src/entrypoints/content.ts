import { extractEtldPlusOne, isDomainInList } from '../core/detectors/policy-gate';
import {
  classifyExfiltrationSink,
  detectClickFixPageLure,
  detectExfilSinkInSource,
  type RuntimeThreatKind,
} from '../core/detectors/runtime-guard';
import type { AnalysisResult, FormSnapshot, PageSnapshot } from '../core/engine/types';
import { onMessage, sendMessage } from '../platform/messaging';
import { getDictionary, type LanguageCode } from '../ui/i18n/dictionaries';
import { formatSignalMessage } from '../ui/i18n/signal-messages';

const MAX_VISIBLE_TEXT_CHARS = 50_000;
const BANNER_HOST_ID = 'guardnet-banner-root';
const SENSITIVE_FIELD_RE =
  /password|passwd|pin|otp|cvv|cvc|card.?num|credit.?card|cccd|cmnd|passport|ssn|secret|seed.?phrase|recovery.?phrase|private.?key|auth.?code|security.?code/i;

const OAUTH_TEXT_RE =
  /(?:sign|log)\s*in\s*(?:with|using|via)|continue\s*with|connect\s*with|dang\s*nhap\s*(?:bang|voi)|tiep\s*tuc\s*(?:bang|voi)/i;

const OAUTH_PROVIDER_DOMAINS = [
  'accounts.google.com',
  'facebook.com',
  'github.com',
  'appleid.apple.com',
  'login.microsoftonline.com',
  'login.live.com',
  'oauth.zaloapp.com',
  'id.zalo.me',
];

const BENIGN_INFRA_IFRAME_DOMAINS = [
  'googletagmanager.com',
  'google.com',
  'gstatic.com',
  'recaptcha.net',
  'challenges.cloudflare.com',
  'hcaptcha.com',
  'stripe.com',
  'stripe.network',
  'apple.com',
  'intercom.io',
  'intercomcdn.com',
  'youtube.com',
  'youtube-nocookie.com',
  'vimeo.com',
  'auth0.com',
  'doubleclick.net',
  'facebook.com',
  'connect.facebook.net',
  'cloudflareinsights.com',
];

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

function isOAuthNode(node: Element, text: string): boolean {
  if (OAUTH_TEXT_RE.test(text)) return true;
  const interactive = node.closest('a, button, [role="button"]');
  if (!interactive) return false;
  const interactiveText = (interactive.getAttribute('aria-label') ?? interactive.textContent ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (OAUTH_TEXT_RE.test(interactiveText)) return true;
  const href = interactive.getAttribute('href');
  if (href) {
    try {
      const parsed = new URL(href, window.location.href);
      if (isDomainInList(parsed.hostname, OAUTH_PROVIDER_DOMAINS)) {
        return true;
      }
    } catch {
      // Ignore malformed href
    }
  }
  return false;
}

export function collectPageSnapshot(): PageSnapshot {
  const visibleText = extractVisibleText(MAX_VISIBLE_TEXT_CHARS);
  const pageDomainInfo = extractEtldPlusOne(window.location.href);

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
      if (type === 'hidden') continue;
      if (type === 'password') {
        hasPasswordInput = true;
      }
      const descriptor = `${el.name ?? ''} ${el.id ?? ''} ${el.placeholder ?? ''} ${el.getAttribute('autocomplete') ?? ''}`;
      if (SENSITIVE_FIELD_RE.test(descriptor) || type === 'password') {
        sensitiveFieldCount++;
      }
    }

    const style = window.getComputedStyle(form);
    const rect = form.getBoundingClientRect();
    const isCrossOriginAction = Boolean(
      actionUrl &&
        extractEtldPlusOne(actionUrl).etldPlusOne &&
        extractEtldPlusOne(actionUrl).etldPlusOne !== pageDomainInfo.etldPlusOne,
    );
    const isSneakyHidden =
      style.opacity === '0' ||
      style.visibility === 'hidden' ||
      (style.display !== 'none' && (rect.width <= 2 || rect.height <= 2)) ||
      (style.display === 'none' && isCrossOriginAction);

    forms.push({
      actionUrl,
      hasPasswordInput,
      hasHiddenCredentialInput: isSneakyHidden && (hasPasswordInput || sensitiveFieldCount > 0),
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
      const parsedSrc = new URL(src, window.location.href);
      if (parsedSrc.origin === window.location.origin) continue;
      if (isDomainInList(parsedSrc.hostname, BENIGN_INFRA_IFRAME_DOMAINS)) continue;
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
  let validNavLinks = 0;
  let deadLinks = 0;
  const sampledLinks = Math.min(anchors.length, 150);
  for (let i = 0; i < sampledLinks; i++) {
    const href = (anchors[i]!.getAttribute('href') ?? '').trim();
    if (!href || href === '#' || href.startsWith('#') || href.startsWith('javascript:')) {
      deadLinks++;
      continue;
    }
    try {
      const parsed = new URL(href, window.location.href);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        validNavLinks++;
        const linkEtld = extractEtldPlusOne(parsed.hostname).etldPlusOne;
        if (linkEtld && linkEtld !== pageDomainInfo.etldPlusOne) {
          externalLinks++;
        }
      }
    } catch {
      // Ignore malformed link
    }
  }
  const externalLinkRatio = validNavLinks > 0 ? externalLinks / validNavLinks : 0;
  const deadLinkRatio = sampledLinks >= 4 ? deadLinks / sampledLinks : 0;

  let mixedContentCount = 0;
  if (window.location.protocol === 'https:') {
    const activeRefs = document.querySelectorAll('script[src^="http://"], link[href^="http://"]');
    mixedContentCount = activeRefs.length;
  }

  const brandCues: string[] = [];
  const oauthProviders = new Set<string>();
  const cueNodes = document.querySelectorAll('h1, h2, img[alt], [aria-label], form legend');
  for (let i = 0; i < Math.min(cueNodes.length, 25); i++) {
    const node = cueNodes[i]!;
    const txt =
      node.getAttribute('alt') ?? node.getAttribute('aria-label') ?? node.textContent ?? '';
    const cleaned = txt.replace(/\s+/g, ' ').trim();
    if (!cleaned || cleaned.length > 120) continue;
    if (isOAuthNode(node, cleaned)) {
      oauthProviders.add(cleaned.slice(0, 60));
      continue;
    }
    brandCues.push(cleaned);
  }

  let faviconUrl: string | null = null;
  const iconEl = document.querySelector(
    'link[rel~="icon" i], link[rel="apple-touch-icon" i], link[rel="shortcut icon" i]',
  );
  const iconHref = iconEl?.getAttribute('href');
  if (iconHref) {
    try {
      faviconUrl = new URL(iconHref, window.location.href).href;
    } catch {
      faviconUrl = null;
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

  let hasExfilSinkRef = false;
  let exfilSinkHost: string | null = null;
  for (const f of forms) {
    if (f.actionUrl) {
      const sinkMatch = classifyExfiltrationSink(f.actionUrl, window.location.hostname);
      if (sinkMatch) {
        hasExfilSinkRef = true;
        exfilSinkHost = sinkMatch.targetHost;
        break;
      }
    }
  }
  if (!hasExfilSinkRef) {
    const scripts = document.querySelectorAll('script:not([src])');
    let inlineSource = '';
    for (let i = 0; i < Math.min(scripts.length, 15) && inlineSource.length < 50_000; i++) {
      inlineSource += `\n${scripts[i]?.textContent ?? ''}`;
    }
    const inlineMatch = detectExfilSinkInSource(inlineSource, window.location.hostname);
    if (inlineMatch) {
      hasExfilSinkRef = true;
      exfilSinkHost = inlineMatch.targetHost;
    }
  }

  const hasClickFixLure = detectClickFixPageLure(visibleText);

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
    faviconUrl,
    deadLinkRatio,
    oauthProviders: Array.from(oauthProviders),
    hasExfilSinkRef,
    exfilSinkHost,
    hasClickFixLure,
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
  lang: LanguageCode,
  onDismiss: () => void,
): void {
  removeBanner();

  const dict = getDictionary(lang);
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
  titleText.textContent = isDanger ? dict.banner.dangerTitle : dict.banner.cautionTitle;
  titleWrap.appendChild(titleText);

  const scoreEl = document.createElement('span');
  scoreEl.className = 'gn-score';
  scoreEl.textContent = `${dict.verdict.riskScore} ${result.riskScore}/100`;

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
  dismissBtn.textContent = dict.banner.dismiss;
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
    let lastPasswordCount = 0;
    let dynamicRescanCount = 0;
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    let activeBannerResult: AnalysisResult | null = null;
    let currentLang: LanguageCode = 'en';

    onMessage('collectCurrentPageSnapshot', () => {
      return collectPageSnapshot();
    });

    if (chrome.storage?.onChanged) {
      chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName !== 'local' || !changes.guardnet_config_v2?.newValue) return;
        const nextCfg = changes.guardnet_config_v2.newValue as {
          settings?: { language?: LanguageCode };
        };
        const nextLang = nextCfg.settings?.language;
        if (nextLang && nextLang !== currentLang) {
          currentLang = nextLang;
          if (
            activeBannerResult &&
            document.getElementById(BANNER_HOST_ID) &&
            !dismissedUrls.has(window.location.href)
          ) {
            renderShadowBanner(activeBannerResult, currentLang, () => {
              dismissedUrls.add(window.location.href);
              activeBannerResult = null;
            });
          }
        }
      });
    }

    const getPasswordCount = () => document.querySelectorAll('input[type="password"]').length;

    const runAnalysis = async (force = false) => {
      const currentUrl = window.location.href;
      if (currentUrl.startsWith('chrome-extension://') || currentUrl.startsWith('chrome://')) {
        return;
      }

      const urlChanged = currentUrl !== lastAnalyzedUrl;
      if (!urlChanged && !force) {
        return;
      }

      if (urlChanged) {
        lastAnalyzedUrl = currentUrl;
        dynamicRescanCount = 0;
      }
      lastPasswordCount = getPasswordCount();

      try {
        const snapshot = collectPageSnapshot();
        const result = await sendMessage('analyzePageSnapshot', snapshot);
        if (
          (result.verdict === 'caution' || result.verdict === 'danger') &&
          !dismissedUrls.has(currentUrl)
        ) {
          const status = await sendMessage('getTabStatus', {});
          currentLang = status.config.settings.language;
          activeBannerResult = result;
          renderShadowBanner(result, currentLang, () => {
            dismissedUrls.add(currentUrl);
            activeBannerResult = null;
          });
        } else {
          activeBannerResult = null;
          removeBanner();
        }
      } catch {
        // Extension context may be invalidated during reload
      }
    };

    const scheduleCheck = (delayMs = 800, force = false) => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        const urlChanged = window.location.href !== lastAnalyzedUrl;
        if (urlChanged || force) {
          void runAnalysis(force);
        }
      }, delayMs);
    };

    void runAnalysis();
    window.addEventListener('popstate', () => scheduleCheck(600, false));
    window.addEventListener('hashchange', () => scheduleCheck(600, false));

    const observer = new MutationObserver(() => {
      if (window.location.href !== lastAnalyzedUrl) {
        scheduleCheck(600, false);
        return;
      }
      const pwdCount = getPasswordCount();
      if (pwdCount > lastPasswordCount && dynamicRescanCount < 3) {
        dynamicRescanCount++;
        lastPasswordCount = pwdCount;
        scheduleCheck(800, true);
      }
    });
    if (document.documentElement) {
      observer.observe(document.documentElement, { childList: true, subtree: true });
    }

    const handleRuntimeAlert = async (kind: RuntimeThreatKind, evidence: string) => {
      const currentUrl = window.location.href;
      try {
        const escalated = await sendMessage('reportRuntimeThreat', {
          url: currentUrl,
          kind,
          evidence: evidence.slice(0, 120),
        });
        if (escalated && (escalated.verdict === 'danger' || escalated.verdict === 'caution')) {
          const status = await sendMessage('getTabStatus', {});
          currentLang = status.config.settings.language;
          activeBannerResult = escalated;
          renderShadowBanner(escalated, currentLang, () => {
            dismissedUrls.add(currentUrl);
            activeBannerResult = null;
          });
        }
      } catch {
        // Ignore if extension context invalidated
      }
    };

    window.addEventListener('guardnet:runtime-alert', (ev: Event) => {
      const rawDetail = (ev as CustomEvent<unknown>).detail;
      if (typeof rawDetail !== 'string') return;
      try {
        const parsed = JSON.parse(rawDetail) as { kind?: unknown; evidence?: unknown };
        if (
          (parsed.kind === 'telegram_exfil' ||
            parsed.kind === 'webhook_exfil' ||
            parsed.kind === 'clickfix_clipboard') &&
          typeof parsed.evidence === 'string'
        ) {
          void handleRuntimeAlert(parsed.kind, parsed.evidence);
        }
      } catch {
        // Ignore malformed custom event
      }
    });

    document.addEventListener(
      'submit',
      (e: SubmitEvent) => {
        const form = e.target as HTMLFormElement | null;
        if (!form?.querySelector('input[type="password"]')) return;
        const actionAttr = form.getAttribute('action');
        if (!actionAttr) return;
        try {
          const actionUrl = new URL(actionAttr, window.location.href).href;
          const match = classifyExfiltrationSink(actionUrl, window.location.hostname);
          if (match) {
            e.preventDefault();
            e.stopImmediatePropagation();
            void handleRuntimeAlert(match.kind, match.targetHost);
          }
        } catch {
          // Ignore invalid form action
        }
      },
      true,
    );
  },
});
