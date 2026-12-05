import { parse as parseDomain } from 'tldts';
import type { AccessControlPolicy, CategoryRule, ThreatSignal } from '../engine/types';
import { AhoCorasick } from '../text/aho-corasick';
import { normalizeText } from '../text/normalizer';
import { matchCategoryInUrl } from './category-classifier';

export interface ParsedDomainInfo {
  hostname: string;
  etldPlusOne: string;
  subdomain: string;
  publicSuffix: string;
  isIp: boolean;
}

export type PolicyDecision =
  | { action: 'skip'; reason: 'internal_url' | 'invalid_url'; domainInfo: ParsedDomainInfo }
  | {
      action: 'allow';
      reason: 'user_whitelist';
      domainInfo: ParsedDomainInfo;
      signals: ThreatSignal[];
    }
  | {
      action: 'bypass';
      reason: 'session_bypass';
      bypassedUntil: number;
      domainInfo: ParsedDomainInfo;
      signals: ThreatSignal[];
    }
  | {
      action: 'block';
      reason: 'user_blacklist' | 'blocked_keyword' | 'category_domain';
      domainInfo: ParsedDomainInfo;
      signals: ThreatSignal[];
    }
  | {
      action: 'trusted';
      reason: 'curated_allowlist';
      domainInfo: ParsedDomainInfo;
      signals: ThreatSignal[];
    }
  | { action: 'evaluate'; domainInfo: ParsedDomainInfo };

const INTERNAL_PROTOCOLS = new Set([
  'chrome:',
  'chrome-extension:',
  'edge:',
  'about:',
  'devtools:',
  'view-source:',
  'moz-extension:',
  'data:',
  'blob:',
]);

export function extractEtldPlusOne(urlOrHost: string): ParsedDomainInfo {
  const trimmed = urlOrHost.trim();
  const parsed = parseDomain(trimmed, { allowPrivateDomains: false });
  const hostname = (parsed.hostname ?? '').toLowerCase().replace(/^\.+|\.+$/g, '');
  const etldPlusOne = (parsed.domain ?? hostname).toLowerCase();
  return {
    hostname,
    etldPlusOne,
    subdomain: (parsed.subdomain ?? '').toLowerCase(),
    publicSuffix: (parsed.publicSuffix ?? '').toLowerCase(),
    isIp: Boolean(parsed.isIp),
  };
}

/**
 * Strict domain matching helper: matches ONLY exact hostname or proper subdomain.
 * Never uses substring .includes() or unanchored prefix regexes.
 */
export function matchesDomain(hostname: string, target: string): boolean {
  const host = hostname
    .trim()
    .toLowerCase()
    .replace(/^\.+|\.+$/g, '');
  const tgt = target
    .trim()
    .toLowerCase()
    .replace(/^\.+|\.+$/g, '');
  if (!host || !tgt) return false;
  return host === tgt || host.endsWith(`.${tgt}`);
}

export function isDomainInList(hostname: string, list: readonly string[]): boolean {
  for (const item of list) {
    if (matchesDomain(hostname, item)) return true;
  }
  return false;
}

function safeDecodeUrl(rawUrl: string): string {
  try {
    return decodeURIComponent(rawUrl);
  } catch {
    return rawUrl;
  }
}

export function evaluatePolicyGate(
  url: string,
  accessControl: AccessControlPolicy,
  sessionBypasses: Record<string, number>,
  categories: readonly CategoryRule[],
  trustedDomains: ReadonlySet<string>,
  now: number = Date.now(),
): PolicyDecision {
  let protocol = '';
  try {
    const u = new URL(url);
    protocol = u.protocol.toLowerCase();
  } catch {
    return {
      action: 'skip',
      reason: 'invalid_url',
      domainInfo: extractEtldPlusOne(url),
    };
  }

  if (INTERNAL_PROTOCOLS.has(protocol)) {
    return {
      action: 'skip',
      reason: 'internal_url',
      domainInfo: extractEtldPlusOne(url),
    };
  }

  const domainInfo = extractEtldPlusOne(url);
  if (!domainInfo.hostname) {
    return { action: 'skip', reason: 'invalid_url', domainInfo };
  }

  // 1. User Whitelist (highest user override)
  if (isDomainInList(domainInfo.hostname, accessControl.whitelist)) {
    return {
      action: 'allow',
      reason: 'user_whitelist',
      domainInfo,
      signals: [
        {
          id: 'policy.whitelist',
          layer: 'policy',
          category: 'policy',
          severity: 'info',
          weight: 0,
          evidence: domainInfo.etldPlusOne,
          i18nKey: 'signal.policy.whitelist',
          i18nParams: { domain: domainInfo.etldPlusOne },
        },
      ],
    };
  }

  // 2. 15-minute Session Bypass (exact hostname)
  const bypassExpiry = sessionBypasses[domainInfo.hostname];
  if (typeof bypassExpiry === 'number' && bypassExpiry > now) {
    return {
      action: 'bypass',
      reason: 'session_bypass',
      bypassedUntil: bypassExpiry,
      domainInfo,
      signals: [
        {
          id: 'policy.session_bypass',
          layer: 'policy',
          category: 'policy',
          severity: 'info',
          weight: 0,
          evidence: domainInfo.hostname,
          i18nKey: 'signal.policy.sessionBypass',
          i18nParams: { domain: domainInfo.hostname },
        },
      ],
    };
  }

  // 3. User Blacklist
  if (isDomainInList(domainInfo.hostname, accessControl.blacklist)) {
    return {
      action: 'block',
      reason: 'user_blacklist',
      domainInfo,
      signals: [
        {
          id: 'policy.blacklist',
          layer: 'policy',
          category: 'policy',
          severity: 'critical',
          weight: 100,
          evidence: domainInfo.etldPlusOne,
          i18nKey: 'signal.policy.blacklist',
          i18nParams: { domain: domainInfo.etldPlusOne },
        },
      ],
    };
  }

  // 4. User Blocked Keywords against decoded URL (runs before High-Trust Allowlist)
  if (accessControl.blockedKeywords.length > 0) {
    const entries = accessControl.blockedKeywords
      .map((kw) => ({ pattern: normalizeText(kw), tag: kw.trim(), weight: 100 }))
      .filter((e) => e.pattern.length >= 2);
    if (entries.length > 0) {
      const ac = new AhoCorasick(entries);
      const normalizedUrl = normalizeText(safeDecodeUrl(url));
      const matches = ac.search(normalizedUrl, { wordBoundary: true });
      const compactHost = normalizeText(domainInfo.hostname).replace(/\s+/g, '');
      const hostMatch = entries.find(
        (e) => !e.pattern.includes(' ') && e.pattern.length >= 4 && compactHost.includes(e.pattern),
      );
      const hit = matches[0] ?? hostMatch;
      if (hit) {
        return {
          action: 'block',
          reason: 'blocked_keyword',
          domainInfo,
          signals: [
            {
              id: 'policy.blocked_keyword',
              layer: 'policy',
              category: 'policy',
              severity: 'critical',
              weight: 100,
              evidence: hit.tag.slice(0, 80),
              i18nKey: 'signal.policy.blockedKeyword',
              i18nParams: { keyword: hit.tag.slice(0, 40) },
            },
          ],
        };
      }
    }
  }

  // 5. Enabled Content Categories (domain, unambiguous URL tokens, and search queries)
  const categoryHit = matchCategoryInUrl(
    url,
    domainInfo.hostname,
    accessControl.blockedCategories,
    categories,
  );
  if (categoryHit) {
    return {
      action: 'block',
      reason: 'category_domain',
      domainInfo,
      signals: [
        {
          id: `policy.category.${categoryHit.categoryId}`,
          layer: 'policy',
          category: 'category',
          severity: 'critical',
          weight: 100,
          evidence: categoryHit.evidence,
          i18nKey: 'signal.policy.categoryBlocked',
          i18nParams: {
            category: categoryHit.categoryId,
            domain: domainInfo.etldPlusOne,
          },
        },
      ],
    };
  }

  // 6. Curated High-Trust Allowlist (exact eTLD+1 match)
  if (trustedDomains.has(domainInfo.etldPlusOne) || trustedDomains.has(domainInfo.hostname)) {
    return {
      action: 'trusted',
      reason: 'curated_allowlist',
      domainInfo,
      signals: [],
    };
  }

  return { action: 'evaluate', domainInfo };
}
