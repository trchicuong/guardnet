import type { CategoryRule, PageSnapshot, ThreatSignal } from '../engine/types';
import { AhoCorasick } from '../text/aho-corasick';
import { normalizeText } from '../text/normalizer';
import { extractEtldPlusOne, isDomainInList } from './policy-gate';

const SEARCH_ENGINE_DOMAINS = [
  'google.com',
  'google.com.vn',
  'bing.com',
  'duckduckgo.com',
  'search.yahoo.com',
  'coccoc.com',
];

const EDITORIAL_AND_NEWS_EXEMPT_DOMAINS = [
  'wikipedia.org',
  'wikimedia.org',
  'vnexpress.net',
  'tuoitre.vn',
  'thanhnien.vn',
  'dantri.com.vn',
  'vietnamnet.vn',
  'vtv.vn',
  'bbc.com',
  'reuters.com',
  'nytimes.com',
  'theguardian.com',
  'stackoverflow.com',
  'github.com',
  'developer.mozilla.org',
];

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
  const compactUrl = isEditorial
    ? compactHost
    : normalizeText(`${hostname} ${pathname}`).replace(/\s+/g, '');
  const searchQuery = extractSearchQuery(url);
  const normalizedQuery = searchQuery ? normalizeText(searchQuery) : '';

  for (const cat of categories) {
    if (!enabledSet.has(cat.id)) continue;

    // 1. Exact domain / subdomain match
    if (isDomainInList(hostname, cat.domains)) {
      return { categoryId: cat.id, reason: 'domain', evidence: hostname };
    }

    // 2. Unambiguous URL token match (hostname always; path only on non-editorial sites)
    for (const token of cat.urlTokens) {
      const cleanToken = normalizeText(token).replace(/\s+/g, '');
      if (cleanToken.length >= 4 && compactUrl.includes(cleanToken)) {
        return { categoryId: cat.id, reason: 'url_token', evidence: cleanToken };
      }
    }

    // 3. Search engine query match (google.com/search?q=...)
    if (normalizedQuery) {
      const entries = cat.canonicalKeywords
        .map((kw) => ({ pattern: normalizeText(kw), tag: cat.id, weight: 100 }))
        .filter((e) => e.pattern.length >= 3);
      if (entries.length > 0) {
        const ac = new AhoCorasick(entries);
        const hits = ac.search(normalizedQuery, { wordBoundary: true });
        if (hits.length > 0) {
          return { categoryId: cat.id, reason: 'search_query', evidence: hits[0]!.pattern };
        }
      }
    }
  }

  return null;
}

export function matchCategoryInContent(
  etldPlusOne: string,
  snapshot: PageSnapshot,
  enabledCategoryIds: readonly string[],
  categories: readonly CategoryRule[],
): ThreatSignal | null {
  if (enabledCategoryIds.length === 0) return null;
  if (isEditorialOrEducationalDomain(etldPlusOne, snapshot.hostname)) return null;

  const enabledSet = new Set(enabledCategoryIds);
  const entries: Array<{ pattern: string; tag: string; weight: number }> = [];

  for (const cat of categories) {
    if (!enabledSet.has(cat.id)) continue;
    for (const kw of cat.canonicalKeywords) {
      const normalized = normalizeText(kw);
      if (normalized.length >= 3) {
        entries.push({ pattern: normalized, tag: cat.id, weight: 1 });
      }
    }
  }

  if (entries.length === 0) return null;
  const ac = new AhoCorasick(entries);

  const headText = normalizeText(
    [
      snapshot.title,
      snapshot.ogTitle ?? '',
      snapshot.metaDescription ?? '',
      snapshot.ogDescription ?? '',
      snapshot.metaKeywords ?? '',
    ].join(' '),
  );
  const bodyText = normalizeText(snapshot.visibleText);

  const scores = new Map<string, { score: number; matched: Set<string> }>();
  const addHit = (categoryId: string, pattern: string, pts: number) => {
    let bucket = scores.get(categoryId);
    if (!bucket) {
      bucket = { score: 0, matched: new Set() };
      scores.set(categoryId, bucket);
    }
    if (!bucket.matched.has(pattern)) {
      bucket.matched.add(pattern);
      bucket.score += pts;
    }
  };

  if (headText) {
    for (const hit of ac.search(headText, { wordBoundary: true })) {
      addHit(hit.tag, hit.pattern, 55);
    }
  }
  if (bodyText) {
    for (const hit of ac.search(bodyText, { wordBoundary: true })) {
      addHit(hit.tag, hit.pattern, 20);
    }
  }

  let topCategory: string | null = null;
  let topScore = 0;
  for (const [catId, data] of scores.entries()) {
    if (data.score >= 50 && data.score > topScore) {
      topScore = data.score;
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
