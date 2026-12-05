import type { ThreatSignal } from '../engine/types';
import { extractEtldPlusOne, isDomainInList } from './policy-gate';

export const URL_SHORTENER_DOMAINS = [
  'bit.ly',
  'tinyurl.com',
  't.co',
  'cutt.ly',
  'rb.gy',
  'shorturl.at',
  'rebrand.ly',
  'is.gd',
  'ow.ly',
  'lnkd.in',
  's.id',
  'bom.so',
  'by.com.vn',
  'rutgon.com.vn',
  'linktr.ee',
  'tiny.cc',
  'v.gd',
  'short.io',
];

const CHAIN_TTL_MS = 15_000;

interface TabChainState {
  lastUpdatedAt: number;
  lastEtld: string;
  redirectHops: number;
  cameFromShortener: boolean;
}

export class RedirectChainTracker {
  private readonly chains = new Map<number, TabChainState>();

  recordNavigation(tabId: number, url: string, isRedirect: boolean, now = Date.now()): void {
    if (tabId < 0) return;
    let hostname = '';
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return;
      hostname = parsed.hostname.toLowerCase();
    } catch {
      return;
    }

    const etld = extractEtldPlusOne(hostname).etldPlusOne || hostname;
    const isShortener = isDomainInList(hostname, URL_SHORTENER_DOMAINS);
    const prev = this.chains.get(tabId);
    const expired = !prev || now - prev.lastUpdatedAt > CHAIN_TTL_MS;

    if (expired) {
      this.chains.set(tabId, {
        lastUpdatedAt: now,
        lastEtld: etld,
        redirectHops: isRedirect ? 1 : 0,
        cameFromShortener: isShortener,
      });
      return;
    }

    const crossDomainHop = etld !== prev.lastEtld;
    if (isRedirect || prev.cameFromShortener) {
      this.chains.set(tabId, {
        lastUpdatedAt: now,
        lastEtld: etld,
        redirectHops: prev.redirectHops + (isRedirect || crossDomainHop ? 1 : 0),
        cameFromShortener: prev.cameFromShortener || isShortener,
      });
    } else {
      this.chains.set(tabId, {
        lastUpdatedAt: now,
        lastEtld: etld,
        redirectHops: 0,
        cameFromShortener: isShortener,
      });
    }
  }

  getChainContext(
    tabId: number,
    currentUrl: string,
    now = Date.now(),
  ): { redirectHops: number; cameFromShortener: boolean } {
    const state = this.chains.get(tabId);
    if (!state || now - state.lastUpdatedAt > CHAIN_TTL_MS) {
      return { redirectHops: 0, cameFromShortener: false };
    }
    try {
      const parsed = new URL(currentUrl);
      if (isDomainInList(parsed.hostname, URL_SHORTENER_DOMAINS)) {
        return { redirectHops: state.redirectHops, cameFromShortener: false };
      }
    } catch {
      // Ignore invalid URL
    }
    return {
      redirectHops: state.redirectHops,
      cameFromShortener: state.cameFromShortener,
    };
  }

  clearTab(tabId: number): void {
    this.chains.delete(tabId);
  }
}

export function analyzeRedirectChain(
  hasSensitiveInputs: boolean,
  isPopularDomain: boolean,
  redirectHops: number,
  cameFromShortener: boolean,
): ThreatSignal[] {
  if (!hasSensitiveInputs || isPopularDomain) return [];
  if (!cameFromShortener && redirectHops < 2) return [];

  const hops = Math.max(1, redirectHops);
  return [
    {
      id: 'url.suspicious_redirect_chain',
      layer: 'url',
      category: 'phishing',
      severity: 'medium',
      weight: 22,
      evidence: cameFromShortener ? `shortener -> ${hops} hop(s)` : `${hops} redirect hops`,
      i18nKey: 'signal.url.suspiciousRedirectChain',
      i18nParams: { hops },
    },
  ];
}
