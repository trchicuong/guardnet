import scoringPolicy from '../../../data/rulesets/scoring-policy.json';
import type { BrandRule, ThreatSignal } from '../engine/types';
import { decodeHostnameIdn, toConfusableSkeleton } from './homograph';
import { DEFAULT_ABUSED_HOSTING_PLATFORMS, matchAbusedHostingPlatform } from './hosting-guard';
import { extractEtldPlusOne, isDomainInList } from './policy-gate';

/**
 * Optimal string alignment / Damerau-Levenshtein distance supporting adjacent transpositions.
 */
export function damerauLevenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i]![0] = i;
  for (let j = 0; j <= n; j++) dp[0]![j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(dp[i - 1]![j]! + 1, dp[i]![j - 1]! + 1, dp[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2]![j - 2]! + cost);
      }
      dp[i]![j] = val;
    }
  }
  return dp[m]![n]!;
}

function getSld(domain: string): string {
  const info = extractEtldPlusOne(domain);
  if (!info.publicSuffix) return info.etldPlusOne;
  const suffix = `.${info.publicSuffix}`;
  return info.etldPlusOne.endsWith(suffix)
    ? info.etldPlusOne.slice(0, -suffix.length)
    : info.etldPlusOne;
}

/**
 * Extracts the site's effective SLD for brand similarity checks:
 * On shared hosting platforms (e.g. alice-dev.github.io, paypa1.pages.dev), uses the tenant
 * subdomain label instead of the platform domain itself ("github", "pages").
 */
export function getEffectiveSiteSld(
  hostnameOrEtld: string,
  abusedPlatforms: readonly string[] = DEFAULT_ABUSED_HOSTING_PLATFORMS,
): string | null {
  const info = extractEtldPlusOne(hostnameOrEtld);
  if (!info.etldPlusOne || info.isIp) return null;

  const platform = matchAbusedHostingPlatform(info.hostname, abusedPlatforms);
  if (platform) {
    if (info.hostname === platform) return null;
    const prefix = info.hostname.slice(0, -(platform.length + 1));
    const labels = prefix.split('.').filter(Boolean);
    return labels[labels.length - 1] ?? null;
  }

  const decodedEtld = decodeHostnameIdn(info.etldPlusOne);
  return getSld(decodedEtld);
}

function getAllowedEditDistance(brandSldLen: number): number {
  const policy = scoringPolicy.typosquatting;
  if (brandSldLen <= policy.skeletonOnlyMaxLength) return 0;
  if (brandSldLen <= policy.dist1MaxLength) return 1;
  return 2;
}

interface PreparedBrandDomain {
  brand: BrandRule;
  official: string;
  rawBrandSld: string;
  brandSld: string;
  maxDist: number;
}

const preparedBrandDomainsCache = new WeakMap<readonly BrandRule[], PreparedBrandDomain[]>();

function getPreparedBrandDomains(brands: readonly BrandRule[]): PreparedBrandDomain[] {
  const cached = preparedBrandDomainsCache.get(brands);
  if (cached) return cached;

  const minLen = scoringPolicy.typosquatting.minBrandLength;
  const prepared: PreparedBrandDomain[] = [];
  for (const brand of brands) {
    for (const official of brand.officialDomains) {
      const rawBrandSld = getSld(official).toLowerCase();
      const brandSld = toConfusableSkeleton(rawBrandSld);
      if (brandSld.length < minLen) continue;
      prepared.push({
        brand,
        official,
        rawBrandSld,
        brandSld,
        maxDist: getAllowedEditDistance(brandSld.length),
      });
    }
  }
  preparedBrandDomainsCache.set(brands, prepared);
  return prepared;
}

function matchTyposquatDistance(candidate: string, brandSld: string, maxDist: number): number {
  if (candidate === brandSld) return 0;
  if (maxDist <= 0) return Number.POSITIVE_INFINITY;
  if (Math.abs(candidate.length - brandSld.length) > maxDist) {
    return Number.POSITIVE_INFINITY;
  }
  return damerauLevenshtein(candidate, brandSld);
}

export function analyzeTyposquatting(
  hostnameOrEtld: string,
  brands: readonly BrandRule[],
): ThreatSignal[] {
  const info = extractEtldPlusOne(hostnameOrEtld);
  if (!info.etldPlusOne || info.isIp) return [];

  const rawSld = getEffectiveSiteSld(info.hostname);
  if (!rawSld) return [];
  const cleanRawSld = rawSld.toLowerCase();
  const sldSkeleton = toConfusableSkeleton(cleanRawSld);
  const rawTokens = cleanRawSld.split('-').filter((t) => t.length >= 4);
  const sldTokens = sldSkeleton.split('-').filter((t) => t.length >= 4);
  const prepared = getPreparedBrandDomains(brands);

  for (const entry of prepared) {
    const { brand, official, rawBrandSld, brandSld, maxDist } = entry;
    if (isDomainInList(info.hostname, brand.officialDomains)) {
      continue;
    }

    // 1. Check full SLD (e.g. paypa1.com, g00gle.com, xn--pple-43d.com)
    const fullDist = matchTyposquatDistance(sldSkeleton, brandSld, maxDist);
    const isSkeletonSpoof = fullDist === 0 && cleanRawSld !== rawBrandSld;
    if (isSkeletonSpoof || (maxDist > 0 && fullDist > 0 && fullDist <= maxDist)) {
      return [
        {
          id: `url.typosquat.${brand.id}`,
          layer: 'url',
          category: 'phishing',
          severity: isSkeletonSpoof ? 'critical' : 'high',
          weight: isSkeletonSpoof ? 60 : 50,
          evidence: `${info.etldPlusOne} ~ ${official}`,
          i18nKey: 'signal.url.typosquatting',
          i18nParams: { domain: info.etldPlusOne, brand: brand.name },
        },
      ];
    }

    // 2. Check hyphenated tokens (e.g. vietc0mbank-login.xyz, paypa1-secure.tk)
    for (let idx = 0; idx < sldTokens.length; idx++) {
      const token = sldTokens[idx]!;
      const rawTok = rawTokens[idx] ?? token;
      const tokenDist = matchTyposquatDistance(token, brandSld, maxDist);
      const tokenSkeletonSpoof = tokenDist === 0 && rawTok !== rawBrandSld;
      if (tokenSkeletonSpoof || (maxDist > 0 && tokenDist <= maxDist)) {
        return [
          {
            id: `url.typosquat_token.${brand.id}`,
            layer: 'url',
            category: 'phishing',
            severity: tokenSkeletonSpoof ? 'critical' : 'high',
            weight: tokenSkeletonSpoof ? 60 : 50,
            evidence: `${info.etldPlusOne} ~ ${official}`,
            i18nKey: 'signal.url.typosquatting',
            i18nParams: { domain: info.etldPlusOne, brand: brand.name },
          },
        ];
      }
    }
  }

  return [];
}
