import type { BrandRule, PageSnapshot, ThreatSignal } from '../engine/types';
import { normalizeText } from '../text/normalizer';
import { extractEtldPlusOne, isDomainInList } from './policy-gate';

const OAUTH_PHRASE_RE =
  /\b(?:sign\s+in|log\s+in|login|signin|continue|connect|register|sign\s+up|dang\s+nhap|tiep\s+tuc)\s+(?:with|using|via|bang|voi)\s+[a-z0-9]+/g;

export function stripOAuthPhrases(text: string): string {
  return text.replace(OAUTH_PHRASE_RE, ' ').replace(/\s+/g, ' ').trim();
}

function buildCueSearchText(snapshot: PageSnapshot): string {
  const cleanedDomCues = snapshot.brandCues
    .map((cue) => stripOAuthPhrases(normalizeText(cue)))
    .filter(Boolean);

  return normalizeText(
    [
      snapshot.title,
      snapshot.ogTitle ?? '',
      snapshot.metaDescription ?? '',
      ...cleanedDomCues,
    ].join(' '),
  );
}

function matchBrandInText(
  hostname: string,
  normalizedCueText: string,
  brands: readonly BrandRule[],
): BrandRule | null {
  if (!normalizedCueText) return null;

  for (const brand of brands) {
    if (isDomainInList(hostname, brand.officialDomains)) {
      continue;
    }

    for (const cue of brand.cues) {
      const normalizedCue = normalizeText(cue);
      if (!normalizedCue) continue;
      if (normalizedCueText.includes(normalizedCue)) {
        return brand;
      }
    }
  }
  return null;
}

export function hasAnyBrandCue(
  hostname: string,
  snapshot: PageSnapshot,
  brands: readonly BrandRule[],
): boolean {
  const normalizedCueText = buildCueSearchText(snapshot);
  if (matchBrandInText(hostname, normalizedCueText, brands)) {
    return true;
  }
  return analyzeFaviconBrandMismatch(hostname, snapshot, brands).length > 0;
}

/**
 * Detects pages whose <link rel="icon"> points directly to a known brand's official domain
 * from an unofficial origin (a strong indicator of cloned phishing templates).
 */
export function analyzeFaviconBrandMismatch(
  hostname: string,
  snapshot: PageSnapshot,
  brands: readonly BrandRule[],
): ThreatSignal[] {
  if (!snapshot.faviconUrl) return [];

  const faviconInfo = extractEtldPlusOne(snapshot.faviconUrl);
  if (!faviconInfo.hostname) return [];

  const hasCredentialForm = snapshot.forms.some(
    (f) => f.hasPasswordInput || f.hasHiddenCredentialInput || f.sensitiveFieldCount > 0,
  );

  for (const brand of brands) {
    if (isDomainInList(hostname, brand.officialDomains)) {
      continue;
    }
    if (isDomainInList(faviconInfo.hostname, brand.officialDomains)) {
      return [
        {
          id: `dom.favicon_brand_mismatch.${brand.id}`,
          layer: 'dom',
          category: 'phishing',
          severity: hasCredentialForm ? 'critical' : 'medium',
          weight: hasCredentialForm ? 60 : 28,
          evidence: `Favicon from ${faviconInfo.hostname} on ${hostname}`,
          i18nKey: 'signal.dom.faviconBrandMismatch',
          i18nParams: { brand: brand.name, domain: hostname },
        },
      ];
    }
  }

  return [];
}

/**
 * Detects credential/payment forms impersonating a known brand on an unofficial eTLD+1,
 * while ignoring standard OAuth login buttons ("Sign in with Google", etc.) in page body cues.
 */
export function analyzeBrandMismatch(
  hostname: string,
  snapshot: PageSnapshot,
  brands: readonly BrandRule[],
): ThreatSignal[] {
  const signals: ThreatSignal[] = [];

  const hasCredentialForm = snapshot.forms.some(
    (f) => f.hasPasswordInput || f.hasHiddenCredentialInput || f.sensitiveFieldCount > 0,
  );

  let matchedBrandId: string | null = null;
  if (hasCredentialForm) {
    const normalizedCueText = buildCueSearchText(snapshot);
    const matchedBrand = matchBrandInText(hostname, normalizedCueText, brands);
    if (matchedBrand) {
      matchedBrandId = matchedBrand.id;
      signals.push({
        id: `dom.brand_mismatch.${matchedBrand.id}`,
        layer: 'dom',
        category: 'phishing',
        severity: 'critical',
        weight: 70,
        evidence: `${matchedBrand.name} on ${hostname}`,
        i18nKey: 'signal.dom.brandMismatch',
        i18nParams: { brand: matchedBrand.name, domain: hostname },
      });
    }
  }

  const faviconSignals = analyzeFaviconBrandMismatch(hostname, snapshot, brands);
  for (const sig of faviconSignals) {
    const brandId = sig.id.split('.').pop();
    if (matchedBrandId && brandId === matchedBrandId) {
      continue;
    }
    signals.push(sig);
  }

  return signals;
}
