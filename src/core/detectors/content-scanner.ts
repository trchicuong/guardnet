import type { ThreatSignal } from '../engine/types';
import { AhoCorasick, type PatternEntry } from '../text/aho-corasick';
import { normalizeText } from '../text/normalizer';

export interface ContentScanResult {
  signals: ThreatSignal[];
  urgencyDensity: number;
  scamDensity: number;
  matchedPatterns: string[];
}

export class ContentScanner {
  private readonly matcher: AhoCorasick;

  constructor(entries: PatternEntry[]) {
    const normalizedEntries = entries
      .map((e) => ({
        pattern: normalizeText(e.pattern),
        tag: e.tag,
        weight: e.weight,
      }))
      .filter((e) => e.pattern.length >= 3);
    this.matcher = new AhoCorasick(normalizedEntries);
  }

  scan(visibleText: string, title: string): ContentScanResult {
    const normalized = normalizeText(`${title} ${visibleText}`);
    if (!normalized) {
      return { signals: [], urgencyDensity: 0, scamDensity: 0, matchedPatterns: [] };
    }

    const matches = this.matcher.search(normalized, { wordBoundary: true });
    if (matches.length === 0) {
      return { signals: [], urgencyDensity: 0, scamDensity: 0, matchedPatterns: [] };
    }

    // Deduplicate matched patterns so repeated boilerplate doesn't inflate score infinitely
    const uniqueByPattern = new Map<string, (typeof matches)[number]>();
    for (const m of matches) {
      if (!uniqueByPattern.has(m.pattern)) {
        uniqueByPattern.set(m.pattern, m);
      }
    }

    const wordCount = Math.max(20, normalized.split(' ').length);
    let urgencyCount = 0;
    let scamCount = 0;
    let credentialCount = 0;
    let urgencyWeight = 0;
    let scamWeight = 0;
    let credentialWeight = 0;

    for (const m of uniqueByPattern.values()) {
      if (m.tag === 'urgency') {
        urgencyCount++;
        urgencyWeight += m.weight;
      } else if (m.tag === 'scam') {
        scamCount++;
        scamWeight += m.weight;
      } else if (m.tag === 'credential') {
        credentialCount++;
        credentialWeight += m.weight;
      }
    }

    const signals: ThreatSignal[] = [];

    if (urgencyCount > 0) {
      signals.push({
        id: 'content.urgency_language',
        layer: 'content',
        category: 'phishing',
        severity: urgencyWeight >= 25 ? 'medium' : 'low',
        weight: Math.min(30, urgencyWeight),
        evidence: `${urgencyCount} urgency cue(s)`,
        i18nKey: 'signal.content.urgency',
        i18nParams: { count: urgencyCount },
      });
    }

    if (scamCount > 0) {
      signals.push({
        id: 'content.scam_language',
        layer: 'content',
        category: 'scam',
        severity: scamWeight >= 30 ? 'high' : 'medium',
        weight: Math.min(40, scamWeight),
        evidence: `${scamCount} scam cue(s)`,
        i18nKey: 'signal.content.scam',
        i18nParams: { count: scamCount },
      });
    }

    if (credentialCount > 0) {
      signals.push({
        id: 'content.credential_solicitation',
        layer: 'content',
        category: 'credential',
        severity: 'high',
        weight: Math.min(45, credentialWeight),
        evidence: `${credentialCount} credential request(s)`,
        i18nKey: 'signal.content.credentialSolicitation',
        i18nParams: { count: credentialCount },
      });
    }

    return {
      signals,
      urgencyDensity: Math.min(1, (urgencyCount * 10) / wordCount),
      scamDensity: Math.min(1, (scamCount * 10) / wordCount),
      matchedPatterns: Array.from(uniqueByPattern.keys()),
    };
  }
}
