import type { BrandRule, PageSnapshot, ThreatSignal } from '../engine/types';
import { normalizeText } from '../text/normalizer';
import { isDomainInList } from './policy-gate';

/**
 * Detects credential/payment forms impersonating a known brand on an unofficial eTLD+1.
 */
export function analyzeBrandMismatch(
  hostname: string,
  snapshot: PageSnapshot,
  brands: readonly BrandRule[],
): ThreatSignal[] {
  const hasCredentialForm = snapshot.forms.some(
    (f) => f.hasPasswordInput || f.hasHiddenCredentialInput || f.sensitiveFieldCount > 0,
  );
  if (!hasCredentialForm) return [];

  const normalizedCueText = normalizeText(
    [
      snapshot.title,
      snapshot.ogTitle ?? '',
      snapshot.metaDescription ?? '',
      ...snapshot.brandCues,
    ].join(' '),
  );
  if (!normalizedCueText) return [];

  for (const brand of brands) {
    if (isDomainInList(hostname, brand.officialDomains)) {
      continue;
    }

    for (const cue of brand.cues) {
      const normalizedCue = normalizeText(cue);
      if (!normalizedCue) continue;
      if (normalizedCueText.includes(normalizedCue)) {
        return [
          {
            id: `dom.brand_mismatch.${brand.id}`,
            layer: 'dom',
            category: 'phishing',
            severity: 'critical',
            weight: 70,
            evidence: `${brand.name} on ${hostname}`,
            i18nKey: 'signal.dom.brandMismatch',
            i18nParams: { brand: brand.name, domain: hostname },
          },
        ];
      }
    }
  }

  return [];
}
