import detectorLists from '../../data/rulesets/detector-lists.json';
import { extractEtldPlusOne, isDomainInList } from '../core/detectors/policy-gate';
import {
  classifyExfiltrationSink,
  detectClickFixPageLure,
  detectExfilSinkInSource,
  type RuntimeThreatKind,
} from '../core/detectors/runtime-guard';
import type { AnalysisResult, FormSnapshot, PageSnapshot } from '../core/engine/types';
import { isInternalBrowserUrl } from '../platform/browser-env';
import { onMessage, sendMessage } from '../platform/messaging';
import { getDictionary, type LanguageCode } from '../ui/i18n/dictionaries';
import { formatSignalMessage } from '../ui/i18n/signal-messages';

const MAX_VISIBLE_TEXT_CHARS = 50_000;
const BANNER_HOST_ID = 'guardnet-banner-root';

const SENSITIVE_FIELD_RE =
  /password|passwd|card.?num|credit.?card|passport|seed.?phrase|recovery.?phrase|private.?key|auth.?code|security.?code|(?:^|[^a-z])(?:pin|otp|cvv|cvc|cccd|cmnd|ssn)(?:$|[^a-z])/i;
const POSTAL_SHIPPING_RE = /(?:zip|postal|post.?code|shipping|billing)/i;
const OAUTH_TEXT_RE =
  /(?:sign|log)\s*in\s*(?:with|using|via)|continue\s*with|connect\s*with|dang\s*nhap\s*(?:bang|voi)|tiep\s*tuc\s*(?:bang|voi)/i;
const MODAL_CONTAINER_RE =
  /\b(?:modal|dialog|drawer|dropdown|offcanvas|collapse|popover|popup|menu)\b/i;
const CLOSE_CONTROL_SELECTOR =
  'button[aria-label*="close" i], button[aria-label*="dong" i], [data-dismiss], [data-bs-dismiss], .btn-close, .modal-close, .Modal-close';

const OAUTH_PROVIDER_DOMAINS: readonly string[] = detectorLists.oauthProviderDomains;
const BENIGN_INFRA_IFRAME_DOMAINS: readonly string[] = detectorLists.benignInfraIframeDomains;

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

function isSensitiveFieldDescriptor(descriptor: string): boolean {
  if (!SENSITIVE_FIELD_RE.test(descriptor)) return false;
  // Prevent "shipping_name", "shipping_address", "postal_pin_code" from matching "pin"
  if (POSTAL_SHIPPING_RE.test(descriptor)) {
    const withoutPostal = descriptor.replace(/shipping|billing|postal|post.?code|zip/gi, ' ');
    return SENSITIVE_FIELD_RE.test(withoutPostal);
  }
  return true;
}

function isInClosedOverlayContainer(el: Element): boolean {
  let cur: Element | null = el;
  while (cur && cur !== document.documentElement) {
    const role = (cur.getAttribute('role') ?? '').toLowerCase();
    const classStr = typeof cur.className === 'string' ? cur.className : '';
    const isContainer =
      role === 'dialog' ||
      role === 'menu' ||
      cur.tagName === 'DIALOG' ||
      MODAL_CONTAINER_RE.test(classStr);
    if (isContainer) {
      const st = window.getComputedStyle(cur);
      if (
        st.display === 'none' ||
        st.visibility === 'hidden' ||
        Number.parseFloat(st.opacity || '1') <= 0.05 ||
        cur.getAttribute('aria-hidden') === 'true'
      ) {
        return true;
      }
    }
    cur = cur.parentElement;
  }
  return false;
}

function hasAnyHiddenAncestor(el: Element): boolean {
  let cur: Element | null = el;
  while (cur && cur !== document.documentElement) {
    if (
      cur.hasAttribute('hidden') ||
      cur.hasAttribute('inert') ||
      cur.getAttribute('aria-hidden') === 'true'
    ) {
      return true;
    }
    const st = window.getComputedStyle(cur);
    if (st.display === 'none') return true;
    cur = cur.parentElement;
  }
  return false;
}

function isElementEffectivelyVisible(el: Element): boolean {
  if (hasAnyHiddenAncestor(el)) return false;
  const st = window.getComputedStyle(el);
  if (st.visibility === 'hidden') return false;
  if (Number.parseFloat(st.opacity || '1') <= 0.05) return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 2 && rect.height > 2;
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

function hasVisibleCredentialInputsOnPage(): boolean {
  const pwds = document.querySelectorAll('input[type="password"]');
  for (let i = 0; i < Math.min(pwds.length, 10); i++) {
    const el = pwds[i];
    if (el && isElementEffectivelyVisible(el)) return true;
  }
  const inputs = document.querySelectorAll('input');
  for (let i = 0; i < Math.min(inputs.length, 20); i++) {
    const el = inputs[i];
    if (!el || el.type === 'hidden') continue;
    const desc = `${el.name ?? ''} ${el.id ?? ''} ${el.placeholder ?? ''} ${el.getAttribute('autocomplete') ?? ''}`;
    if (isSensitiveFieldDescriptor(desc) && isElementEffectivelyVisible(el)) return true;
  }
  return false;
}

export function collectPageSnapshot(): PageSnapshot {
  const visibleText = extractVisibleText(MAX_VISIBLE_TEXT_CHARS);
  const pageDomainInfo = extractEtldPlusOne(window.location.href);

  const forms: FormSnapshot[] = [];
  const formBrandCuesSet = new Set<string>();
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
      if (type === 'password' || isSensitiveFieldDescriptor(descriptor)) {
        sensitiveFieldCount++;
      }
    }

    const isCrossOriginAction = Boolean(
      actionUrl &&
        extractEtldPlusOne(actionUrl).etldPlusOne &&
        extractEtldPlusOne(actionUrl).etldPlusOne !== pageDomainInfo.etldPlusOne,
    );

    const hiddenByAncestor = hasAnyHiddenAncestor(form);
    const closedOverlay = isInClosedOverlayContainer(form);
    const style = window.getComputedStyle(form);
    const rect = form.getBoundingClientRect();
    const isRendered = !hiddenByAncestor && form.getClientRects().length > 0;
    const isOffscreenTrap = isRendered && (rect.right < -50 || rect.bottom < -50);
    const isMicroClippedTrap = isRendered && (rect.width <= 2 || rect.height <= 2);
    const isInvisibleActiveTrap =
      isRendered && !closedOverlay && style.opacity === '0' && style.pointerEvents !== 'none';

    const isVisible =
      !hiddenByAncestor &&
      !closedOverlay &&
      style.visibility !== 'hidden' &&
      Number.parseFloat(style.opacity || '1') > 0.05 &&
      rect.width > 2 &&
      rect.height > 2;

    const isSneakyHidden =
      isOffscreenTrap ||
      isMicroClippedTrap ||
      isInvisibleActiveTrap ||
      (style.display === 'none' && isCrossOriginAction);

    if ((hasPasswordInput || sensitiveFieldCount > 0) && (isVisible || isCrossOriginAction)) {
      const cueEls = form.querySelectorAll('legend, h1, h2, h3, img[alt]');
      for (let k = 0; k < Math.min(cueEls.length, 8); k++) {
        const node = cueEls[k]!;
        const txt = (node.getAttribute('alt') ?? node.textContent ?? '')
          .replace(/\s+/g, ' ')
          .trim();
        if (txt && txt.length <= 120 && !isOAuthNode(node, txt)) {
          formBrandCuesSet.add(txt);
        }
      }
    }

    forms.push({
      actionUrl,
      hasPasswordInput,
      hasHiddenCredentialInput: isSneakyHidden && (hasPasswordInput || sensitiveFieldCount > 0),
      sensitiveFieldCount,
      inputCount: inputs.length,
      isVisible,
    });
  }

  // Also detect standalone password inputs outside any <form> (modern SPA logins)
  const standalonePwdEls: HTMLInputElement[] = [];
  const allPwdInputs = document.querySelectorAll('input[type="password"]');
  for (let i = 0; i < Math.min(allPwdInputs.length, 10); i++) {
    const pwdEl = allPwdInputs[i] as HTMLInputElement | undefined;
    if (pwdEl && !pwdEl.closest('form')) {
      standalonePwdEls.push(pwdEl);
    }
  }
  if (standalonePwdEls.length > 0) {
    let anyVisible = false;
    let anyHiddenTrap = false;
    for (const pwdEl of standalonePwdEls) {
      if (isElementEffectivelyVisible(pwdEl)) {
        anyVisible = true;
      } else if (!hasAnyHiddenAncestor(pwdEl) && !isInClosedOverlayContainer(pwdEl)) {
        const rect = pwdEl.getBoundingClientRect();
        const st = window.getComputedStyle(pwdEl);
        if (rect.width <= 2 || rect.height <= 2 || st.opacity === '0') {
          anyHiddenTrap = true;
        }
      }
      if (isElementEffectivelyVisible(pwdEl)) {
        const container = pwdEl.closest('section, article, main, [role="dialog"], div');
        if (container) {
          const cueEls = container.querySelectorAll('legend, h1, h2, h3, label, img[alt]');
          for (let k = 0; k < Math.min(cueEls.length, 6); k++) {
            const node = cueEls[k]!;
            const txt = (node.getAttribute('alt') ?? node.textContent ?? '')
              .replace(/\s+/g, ' ')
              .trim();
            if (txt && txt.length <= 120 && !isOAuthNode(node, txt)) {
              formBrandCuesSet.add(txt);
            }
          }
        }
      }
    }
    forms.push({
      actionUrl: null,
      hasPasswordInput: true,
      hasHiddenCredentialInput: anyHiddenTrap,
      sensitiveFieldCount: standalonePwdEls.length,
      inputCount: standalonePwdEls.length,
      isVisible: anyVisible,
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
    const anchor = anchors[i]!;
    const href = (anchor.getAttribute('href') ?? '').trim();
    const isInteractiveTrigger =
      anchor.getAttribute('role') === 'button' ||
      anchor.hasAttribute('aria-controls') ||
      anchor.hasAttribute('aria-expanded') ||
      anchor.hasAttribute('data-bs-toggle') ||
      anchor.hasAttribute('data-toggle');

    // Valid in-page section anchors (#faq) and SPA hash routes (#/download) are NOT dead links
    if (href.startsWith('#') && href.length > 1) {
      validNavLinks++;
      continue;
    }

    if (!href || href === '#' || href.startsWith('javascript:')) {
      if (!isInteractiveTrigger) {
        deadLinks++;
      }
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

  // Primary heading + identity-zone brand cues (header logo, main h1, active credential forms)
  let primaryHeading = '';
  const oauthProviders = new Set<string>();
  const oauthCandidateEls = document.querySelectorAll('a, button, [role="button"]');
  for (let i = 0; i < Math.min(oauthCandidateEls.length, 30); i++) {
    const node = oauthCandidateEls[i]!;
    const txt = (node.getAttribute('aria-label') ?? node.textContent ?? '')
      .replace(/\s+/g, ' ')
      .trim();
    if (txt && txt.length <= 120 && isOAuthNode(node, txt)) {
      oauthProviders.add(txt.slice(0, 60));
    }
  }

  const h1Els = document.querySelectorAll('h1');
  const brandCuesSet = new Set<string>(formBrandCuesSet);
  for (let i = 0; i < Math.min(h1Els.length, 2); i++) {
    const node = h1Els[i]!;
    if (!isElementEffectivelyVisible(node)) continue;
    const cleaned = (node.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (!cleaned || cleaned.length > 120) continue;
    if (!primaryHeading) primaryHeading = cleaned;
    if (!isOAuthNode(node, cleaned)) {
      brandCuesSet.add(cleaned);
    }
  }

  const headerLogoEls = document.querySelectorAll(
    'header img[alt], [class*="logo" i] img[alt], a[href="/"] img[alt]',
  );
  for (let i = 0; i < Math.min(headerLogoEls.length, 6); i++) {
    const img = headerLogoEls[i]!;
    if (img.closest('footer')) continue;
    const alt = (img.getAttribute('alt') ?? '').replace(/\s+/g, ' ').trim();
    if (alt && alt.length <= 120 && !isOAuthNode(img, alt)) {
      brandCuesSet.add(alt);
    }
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
        const pwdEl = pwdInputs[i] as HTMLElement;
        if (!isElementEffectivelyVisible(pwdEl)) continue;
        let el: HTMLElement | null = pwdEl;
        while (el && el !== document.body && el !== document.documentElement) {
          const st = window.getComputedStyle(el);
          if (
            (st.position === 'fixed' || st.position === 'sticky') &&
            st.display !== 'none' &&
            st.visibility !== 'hidden' &&
            Number.parseFloat(st.opacity || '1') > 0.05
          ) {
            const rect = el.getBoundingClientRect();
            const hasCloseButton = el.querySelector(CLOSE_CONTROL_SELECTOR) !== null;
            if (!hasCloseButton && rect.width >= vw * 0.75 && rect.height >= vh * 0.75) {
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
    primaryHeading,
    metaDescription: getMetaContent('meta[name="description" i]'),
    metaKeywords: getMetaContent('meta[name="keywords" i]'),
    ogTitle: getMetaContent('meta[property="og:title" i]'),
    ogDescription: getMetaContent('meta[property="og:description" i]'),
    visibleText,
    forms,
    hiddenExternalIframeCount,
    externalLinkRatio,
    mixedContentCount,
    brandCues: Array.from(brandCuesSet),
    formBrandCues: Array.from(formBrandCuesSet),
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
  svg.setAttribute('width', '17');
  svg.setAttribute('height', '17');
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

function resolveBannerTheme(themeSetting: 'light' | 'dark' | 'system'): 'light' | 'dark' {
  if (themeSetting === 'light' || themeSetting === 'dark') return themeSetting;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function renderShadowBanner(
  result: AnalysisResult,
  lang: LanguageCode,
  themeSetting: 'light' | 'dark' | 'system',
  onDismiss: () => void,
): void {
  removeBanner();

  const dict = getDictionary(lang);
  const resolvedTheme = resolveBannerTheme(themeSetting);
  const isDark = resolvedTheme === 'dark';
  const isDanger = result.verdict === 'danger';
  const accent = isDanger ? (isDark ? '#ef4444' : '#d70015') : isDark ? '#f59e0b' : '#d97706';
  const host = document.createElement('div');
  host.id = BANNER_HOST_ID;
  host.style.cssText = 'position:fixed;top:16px;right:16px;z-index:2147483647;max-width:376px;';

  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = `
    .gn-card {
      font-family: "Be Vietnam Pro", -apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", system-ui, "Segoe UI", sans-serif;
      background: ${isDark ? '#13252c' : '#ffffff'};
      color: ${isDark ? '#f3f8f9' : '#0c2126'};
      border: 1px solid ${isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(12, 33, 38, 0.12)'};
      border-radius: 16px;
      overflow: hidden;
      box-shadow: ${isDark ? '0 18px 44px rgba(0, 0, 0, 0.54)' : '0 14px 36px rgba(10, 31, 37, 0.16)'};
      width: 364px;
      box-sizing: border-box;
      -webkit-font-smoothing: antialiased;
    }
    .gn-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 12px 14px;
      background: #0d2a31;
      color: #ffffff;
      border-bottom: 2px solid ${accent};
    }
    .gn-title-wrap { display: flex; align-items: center; gap: 8px; font-size: 13.5px; font-weight: 700; letter-spacing: -0.01em; }
    .gn-score {
      font-variant-numeric: tabular-nums;
      font-size: 11.5px;
      font-weight: 700;
      padding: 2px 9px;
      border-radius: 9999px;
      background: rgba(255, 255, 255, 0.12);
      color: ${isDanger ? '#fca5a5' : '#fcd34d'};
      white-space: nowrap;
    }
    .gn-body { padding: 13px 15px 15px; }
    .gn-meta {
      font-size: 12.5px;
      font-weight: 600;
      color: ${isDark ? '#b6cbd1' : '#3a5259'};
      margin: 0 0 8px;
      line-height: 1.4;
      word-break: break-all;
    }
    .gn-list {
      margin: 0 0 12px;
      padding-left: 16px;
      font-size: 12.5px;
      line-height: 1.5;
      color: ${isDark ? '#f3f8f9' : '#0c2126'};
    }
    .gn-actions { display: flex; justify-content: flex-end; gap: 8px; }
    .gn-btn {
      font-family: inherit;
      background: ${isDark ? '#1a323b' : '#f2f8f7'};
      border: 1px solid ${isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(12, 33, 38, 0.16)'};
      border-radius: 10px;
      padding: 6px 12px;
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
      color: ${isDark ? '#f3f8f9' : '#0c2126'};
      transition: background-color 0.15s ease;
    }
    .gn-btn:hover { background: ${isDark ? '#21404b' : '#d7e7e4'}; }
  `;

  const card = document.createElement('div');
  card.className = 'gn-card';

  const head = document.createElement('div');
  head.className = 'gn-head';

  const titleWrap = document.createElement('div');
  titleWrap.className = 'gn-title-wrap';
  titleWrap.appendChild(createShieldSvg(isDanger ? '#f87171' : '#fbbf24'));
  const titleText = document.createElement('span');
  titleText.textContent = isDanger ? dict.banner.dangerTitle : dict.banner.cautionTitle;
  titleWrap.appendChild(titleText);

  const scoreEl = document.createElement('span');
  scoreEl.className = 'gn-score';
  scoreEl.textContent = `${dict.verdict.riskScore} ${result.riskScore}/100`;

  head.append(titleWrap, scoreEl);

  const body = document.createElement('div');
  body.className = 'gn-body';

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

  body.append(meta, list, actions);
  card.append(head, body);
  shadow.append(style, card);
  (document.documentElement || document.body).appendChild(host);
}

export default defineContentScript({
  matches: ['<all_urls>'],
  runAt: 'document_idle',
  main() {
    const dismissedUrls = new Set<string>();
    const reportedExfilKeys = new Set<string>();
    let lastAnalyzedUrl = '';
    let lastPasswordCount = 0;
    let dynamicRescanCount = 0;
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    let activeBannerResult: AnalysisResult | null = null;
    let currentLang: LanguageCode = 'en';
    let currentTheme: 'light' | 'dark' | 'system' = 'system';

    onMessage('collectCurrentPageSnapshot', () => {
      return collectPageSnapshot();
    });

    if (chrome.storage?.onChanged) {
      chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName !== 'local' || !changes.guardnet_config_v2?.newValue) return;
        const nextCfg = changes.guardnet_config_v2.newValue as {
          settings?: { language?: LanguageCode; theme?: 'light' | 'dark' | 'system' };
        };
        const nextLang = nextCfg.settings?.language;
        const nextTheme = nextCfg.settings?.theme;
        const changed =
          (nextLang && nextLang !== currentLang) || (nextTheme && nextTheme !== currentTheme);
        if (nextLang) currentLang = nextLang;
        if (nextTheme) currentTheme = nextTheme;
        if (
          changed &&
          activeBannerResult &&
          document.getElementById(BANNER_HOST_ID) &&
          !dismissedUrls.has(window.location.href)
        ) {
          renderShadowBanner(activeBannerResult, currentLang, currentTheme, () => {
            dismissedUrls.add(window.location.href);
            activeBannerResult = null;
          });
        }
      });
    }

    const getPasswordCount = () => document.querySelectorAll('input[type="password"]').length;

    const runAnalysis = async (force = false) => {
      const currentUrl = window.location.href;
      if (isInternalBrowserUrl(currentUrl)) {
        return;
      }

      const urlChanged = currentUrl !== lastAnalyzedUrl;
      if (!urlChanged && !force) {
        return;
      }

      if (urlChanged) {
        lastAnalyzedUrl = currentUrl;
        dynamicRescanCount = 0;
        reportedExfilKeys.clear();
      }
      lastPasswordCount = getPasswordCount();

      try {
        const snapshot = collectPageSnapshot();
        const result = await sendMessage('analyzePageSnapshot', snapshot);
        if (
          (result.verdict === 'caution' || result.verdict === 'danger') &&
          !dismissedUrls.has(currentUrl)
        ) {
          const prefs = await sendMessage('getContentUiPrefs', undefined);
          currentLang = prefs.language;
          currentTheme = prefs.theme;
          activeBannerResult = result;
          renderShadowBanner(result, currentLang, currentTheme, () => {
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

    // Re-evaluate immediately when Chrome restores a page from Back/Forward Cache (BFCache)
    window.addEventListener('pageshow', (event: PageTransitionEvent) => {
      if (event.persisted) {
        void runAnalysis(true);
      }
    });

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
          const prefs = await sendMessage('getContentUiPrefs', undefined);
          currentLang = prefs.language;
          currentTheme = prefs.theme;
          activeBannerResult = escalated;
          renderShadowBanner(escalated, currentLang, currentTheme, () => {
            dismissedUrls.add(currentUrl);
            activeBannerResult = null;
          });
        }
      } catch {
        // Ignore if extension context invalidated
      }
    };

    // Passive Isolated-world PerformanceObserver for exfiltration resource requests (zero stack pollution)
    if (typeof PerformanceObserver !== 'undefined') {
      try {
        const perfObserver = new PerformanceObserver((list) => {
          if (!hasVisibleCredentialInputsOnPage()) return;
          for (const entry of list.getEntries()) {
            const match = classifyExfiltrationSink(entry.name, window.location.hostname);
            if (!match) continue;
            const key = `${window.location.href}|${match.kind}|${match.targetHost}`;
            if (reportedExfilKeys.has(key)) continue;
            reportedExfilKeys.add(key);
            void handleRuntimeAlert(match.kind, match.targetHost);
          }
        });
        perfObserver.observe({ type: 'resource', buffered: true });
      } catch {
        // Ignore PerformanceObserver unsupported environments
      }
    }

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
