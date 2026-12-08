import detectorLists from '../../../data/rulesets/detector-lists.json';
import scoringPolicy from '../../../data/rulesets/scoring-policy.json';
import type { CategoryRule, PageSnapshot, ThreatSignal } from '../engine/types';
import { AhoCorasick } from '../text/aho-corasick';
import { normalizeText } from '../text/normalizer';
import { extractEtldPlusOne, isDomainInList } from './policy-gate';

const SEARCH_ENGINE_DOMAINS: readonly string[] = detectorLists.searchEngineDomains;
const EDITORIAL_AND_NEWS_EXEMPT_DOMAINS: readonly string[] =
  detectorLists.editorialAndNewsExemptDomains;
const PROTECTIVE_CONTEXT_PHRASES: readonly string[] = detectorLists.protectiveContextPhrases;

const protectiveAc = new AhoCorasick(
  PROTECTIVE_CONTEXT_PHRASES.map((p) => ({
    pattern: normalizeText(p),
    tag: 'protective',
    weight: 1,
  })).filter((e) => e.pattern.length >= 3),
);

interface CompiledCategoryMatchers {
  fullAc: AhoCorasick | null;
  platformAc: AhoCorasick | null;
  catScopeById: Map<string, 'full' | 'platform'>;
  queryAcsByCat: Map<string, AhoCorasick>;
}

const categoryMatcherCache = new WeakMap<
  readonly CategoryRule[],
  Map<string, CompiledCategoryMatchers>
>();

function getCompiledCategoryMatchers(
  categories: readonly CategoryRule[],
  enabledCategoryIds: readonly string[],
): CompiledCategoryMatchers {
  const sortedKey = [...new Set(enabledCategoryIds)].sort().join(',');
  let byKey = categoryMatcherCache.get(categories);
  if (!byKey) {
    byKey = new Map();
    categoryMatcherCache.set(categories, byKey);
  }
  const existing = byKey.get(sortedKey);
  if (existing) return existing;

  const enabledSet = new Set(enabledCategoryIds);
  const fullEntries: Array<{ pattern: string; tag: string; weight: number }> = [];
  const platformEntries: Array<{ pattern: string; tag: string; weight: number }> = [];
  const catScopeById = new Map<string, 'full' | 'platform'>();
  const queryAcsByCat = new Map<string, AhoCorasick>();

  for (const cat of categories) {
    if (!enabledSet.has(cat.id)) continue;
    const scope = cat.contentScope ?? 'full';
    catScopeById.set(cat.id, scope);
    const queryEntries: Array<{ pattern: string; tag: string; weight: number }> = [];
    for (const kw of cat.canonicalKeywords) {
      const normalized = normalizeText(kw);
      if (normalized.length < 3) continue;
      queryEntries.push({ pattern: normalized, tag: cat.id, weight: 100 });
      if (scope === 'platform') {
        if (normalized.includes(' ')) {
          platformEntries.push({ pattern: normalized, tag: cat.id, weight: 1 });
        }
      } else {
        fullEntries.push({ pattern: normalized, tag: cat.id, weight: 1 });
      }
    }
    if (queryEntries.length > 0) {
      queryAcsByCat.set(cat.id, new AhoCorasick(queryEntries));
    }
  }

  const compiled: CompiledCategoryMatchers = {
    fullAc: fullEntries.length > 0 ? new AhoCorasick(fullEntries) : null,
    platformAc: platformEntries.length > 0 ? new AhoCorasick(platformEntries) : null,
    catScopeById,
    queryAcsByCat,
  };
  byKey.set(sortedKey, compiled);
  return compiled;
}

export function isEditorialOrEducationalDomain(etldPlusOne: string, hostname: string): boolean {
  const lower = (etldPlusOne || hostname).toLowerCase();
  if (
    /\.edu$/.test(lower) ||
    /\.edu\.[a-z]{2}$/.test(lower) ||
    /\.gov$/.test(lower) ||
    /\.gov\.[a-z]{2}$/.test(lower) ||
    /\.ac\.[a-z]{2}$/.test(lower)
  ) {
    return true;
  }
  return isDomainInList(hostname, EDITORIAL_AND_NEWS_EXEMPT_DOMAINS);
}

export function extractSearchQuery(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl);
    if (!isDomainInList(u.hostname, SEARCH_ENGINE_DOMAINS)) return null;
    const q =
      u.searchParams.get('q') ??
      u.searchParams.get('p') ??
      u.searchParams.get('query') ??
      u.searchParams.get('text');
    return q ? q.trim() : null;
  } catch {
    return null;
  }
}

export interface CategoryMatchResult {
  categoryId: string;
  reason: 'domain' | 'url_token' | 'search_query' | 'content';
  evidence: string;
}

export function matchCategoryInUrl(
  url: string,
  hostname: string,
  enabledCategoryIds: readonly string[],
  categories: readonly CategoryRule[],
): CategoryMatchResult | null {
  if (enabledCategoryIds.length === 0) return null;
  const enabledSet = new Set(enabledCategoryIds);

  let pathname = '';
  try {
    pathname = decodeURIComponent(new URL(url).pathname);
  } catch {
    pathname = '';
  }

  const { etldPlusOne } = extractEtldPlusOne(hostname);
  const isEditorial = isEditorialOrEducationalDomain(etldPlusOne, hostname);
  const compactHost = normalizeText(hostname).replace(/\s+/g, '');
  const compactFullUrl = isEditorial
    ? compactHost
    : normalizeText(`${hostname} ${pathname}`).replace(/\s+/g, '');
  const searchQuery = extractSearchQuery(url);
  const normalizedQuery = searchQuery ? normalizeText(searchQuery) : '';

  const { queryAcsByCat } = getCompiledCategoryMatchers(categories, enabledCategoryIds);

  for (const cat of categories) {
    if (!enabledSet.has(cat.id)) continue;

    // 1. Exact domain / subdomain match
    if (isDomainInList(hostname, cat.domains)) {
      return { categoryId: cat.id, reason: 'domain', evidence: hostname };
    }

    // 2. Unambiguous URL token match:
    // Platform categories check hostname ONLY; full categories check path only when token >= 5 chars on non-editorial sites.
    const isPlatform = cat.contentScope === 'platform';
    for (const token of cat.urlTokens) {
      const cleanToken = normalizeText(token).replace(/\s+/g, '');
      if (cleanToken.length < 4) continue;
      if (isPlatform) {
        if (compactHost.includes(cleanToken)) {
          return { categoryId: cat.id, reason: 'url_token', evidence: cleanToken };
        }
      } else {
        const target = cleanToken.length >= 5 ? compactFullUrl : compactHost;
        if (target.includes(cleanToken)) {
          return { categoryId: cat.id, reason: 'url_token', evidence: cleanToken };
        }
      }
    }

    // 3. Search engine query match (google.com/search?q=...)
    if (normalizedQuery) {
      const queryAc = queryAcsByCat.get(cat.id);
      if (queryAc) {
        const hits = queryAc.search(normalizedQuery, { wordBoundary: true });
        if (hits.length > 0) {
          return { categoryId: cat.id, reason: 'search_query', evidence: hits[0]!.pattern };
        }
      }
    }
  }

  return null;
}

interface CategoryScoreBucket {
  headUnique: Set<string>;
  metaUnique: Set<string>;
  bodyUnique: Set<string>;
  bodyTotalHits: number;
  isPlatform: boolean;
}

export function matchCategoryInContent(
  etldPlusOne: string,
  snapshot: PageSnapshot,
  enabledCategoryIds: readonly string[],
  categories: readonly CategoryRule[],
): ThreatSignal | null {
  if (enabledCategoryIds.length === 0) return null;
  if (isEditorialOrEducationalDomain(etldPlusOne, snapshot.hostname)) return null;

  const { fullAc, platformAc, catScopeById } = getCompiledCategoryMatchers(
    categories,
    enabledCategoryIds,
  );

  if (!fullAc && !platformAc) return null;

  const headText = normalizeText(
    [snapshot.title, snapshot.ogTitle ?? '', snapshot.primaryHeading ?? ''].join(' '),
  );
  const metaText = normalizeText(
    [
      snapshot.metaDescription ?? '',
      snapshot.ogDescription ?? '',
      snapshot.metaKeywords ?? '',
    ].join(' '),
  );
  const bodyText = normalizeText(snapshot.visibleText);
  const wordCount = Math.max(1, bodyText ? bodyText.split(' ').filter(Boolean).length : 0);

  const combinedText = [headText, metaText, bodyText].filter(Boolean).join(' ');
  const protectiveHits = combinedText
    ? protectiveAc.search(combinedText, { wordBoundary: true })
    : [];
  const uniqueProtective = new Set(protectiveHits.map((h) => h.pattern)).size;
  const headHasProtective = headText
    ? protectiveAc.search(headText, { wordBoundary: true }).length > 0
    : false;

  const buckets = new Map<string, CategoryScoreBucket>();
  const getBucket = (catId: string): CategoryScoreBucket => {
    let b = buckets.get(catId);
    if (!b) {
      b = {
        headUnique: new Set(),
        metaUnique: new Set(),
        bodyUnique: new Set(),
        bodyTotalHits: 0,
        isPlatform: catScopeById.get(catId) === 'platform',
      };
      buckets.set(catId, b);
    }
    return b;
  };

  if (platformAc && headText) {
    for (const hit of platformAc.search(headText, { wordBoundary: true })) {
      getBucket(hit.tag).headUnique.add(hit.pattern);
    }
  }

  if (fullAc) {
    if (headText) {
      for (const hit of fullAc.search(headText, { wordBoundary: true })) {
        getBucket(hit.tag).headUnique.add(hit.pattern);
      }
    }
    if (metaText) {
      for (const hit of fullAc.search(metaText, { wordBoundary: true })) {
        getBucket(hit.tag).metaUnique.add(hit.pattern);
      }
    }
    if (bodyText) {
      for (const hit of fullAc.search(bodyText, { wordBoundary: true })) {
        const b = getBucket(hit.tag);
        b.bodyUnique.add(hit.pattern);
        b.bodyTotalHits++;
      }
    }
  }

  const policy = scoringPolicy.categoryContent;
  let topCategory: string | null = null;
  let topScore = 0;

  for (const [catId, b] of buckets.entries()) {
    if (b.isPlatform) {
      if (b.headUnique.size >= 1 && uniqueProtective < policy.protectiveSuppressionMinMatches) {
        const score = b.headUnique.size * policy.headWeight;
        if (score > topScore) {
          topScore = score;
          topCategory = catId;
        }
      }
      continue;
    }

    const headAnchored =
      b.headUnique.size >= 1 &&
      (b.headUnique.size >= 2 || b.metaUnique.size >= 1 || b.bodyUnique.size >= 1) &&
      !(
        uniqueProtective >= policy.protectiveSuppressionMinMatches &&
        b.headUnique.size === 1 &&
        headHasProtective
      );

    const metaAnchored =
      b.metaUnique.size >= 2 &&
      b.bodyUnique.size >= 2 &&
      uniqueProtective < policy.protectiveSuppressionMinMatches;

    const bodyDensityPer1k = (b.bodyTotalHits * 1000) / Math.max(50, wordCount);
    const bodyOnly =
      b.bodyUnique.size >= policy.bodyOnlyMinDistinct &&
      b.bodyTotalHits >= policy.bodyOnlyMinOccurrences &&
      bodyDensityPer1k >= policy.bodyOnlyMinDensityPer1kWords &&
      uniqueProtective === 0;

    if (!headAnchored && !metaAnchored && !bodyOnly) {
      continue;
    }

    const score =
      b.headUnique.size * policy.headWeight +
      b.metaUnique.size * policy.metaWeight +
      b.bodyUnique.size * policy.bodyWeight;

    if (score >= policy.blockThreshold && score > topScore) {
      topScore = score;
      topCategory = catId;
    }
  }

  if (!topCategory) return null;

  return {
    id: `policy.category.${topCategory}`,
    layer: 'policy',
    category: 'category',
    severity: 'critical',
    weight: 100,
    evidence: topCategory,
    i18nKey: 'signal.policy.categoryBlocked',
    i18nParams: {
      category: topCategory,
      domain: etldPlusOne || snapshot.hostname,
    },
  };
}
