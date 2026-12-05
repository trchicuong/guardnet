import type { ThreatSignal, VerdictLevel } from './types';

const EDUCATIONAL_OR_GOV_PATTERNS = [
  /\.edu$/,
  /\.edu\.[a-z]{2}$/,
  /\.gov$/,
  /\.gov\.[a-z]{2}$/,
  /\.ac\.[a-z]{2}$/,
];

export function isEducationalOrGovDomain(etldPlusOne: string): boolean {
  const lower = etldPlusOne.toLowerCase();
  return EDUCATIONAL_OR_GOV_PATTERNS.some((re) => re.test(lower));
}

export interface ScoringOptions {
  autoBlockCritical: boolean;
  bloomHit: boolean;
}

export function aggregateRisk(
  etldPlusOne: string,
  rawSignals: readonly ThreatSignal[],
  mlProbability: number | null,
  options: ScoringOptions,
): {
  riskScore: number;
  safetyScore: number;
  verdict: VerdictLevel;
  signals: ThreatSignal[];
} {
  const signals: ThreatSignal[] = [...rawSignals];

  if (mlProbability !== null && mlProbability >= 0.65) {
    const mlWeight = Math.min(30, Math.round((mlProbability - 0.5) * 60));
    if (mlWeight > 0) {
      signals.push({
        id: 'ml.gbdt_phishing',
        layer: 'ml',
        category: 'phishing',
        severity: mlProbability >= 0.85 ? 'high' : 'medium',
        weight: mlWeight,
        evidence: `${(mlProbability * 100).toFixed(0)}%`,
        i18nKey: 'signal.ml.phishingProbability',
        i18nParams: { percent: Math.round(mlProbability * 100) },
      });
    }
  }

  const hasCritical = signals.some((s) => s.severity === 'critical');
  const dampenContent = !hasCritical && isEducationalOrGovDomain(etldPlusOne);

  let totalWeight = 0;
  for (const s of signals) {
    if (dampenContent && s.layer === 'content') {
      totalWeight += Math.round(s.weight * 0.5);
    } else {
      totalWeight += s.weight;
    }
  }

  const riskScore = Math.max(0, Math.min(100, totalWeight));
  const safetyScore = 100 - riskScore;

  let verdict: VerdictLevel;
  if (options.bloomHit && options.autoBlockCritical) {
    verdict = 'blocked';
  } else if (riskScore >= 70) {
    verdict = 'danger';
  } else if (riskScore >= 35) {
    verdict = 'caution';
  } else {
    verdict = 'safe';
  }

  // Sort highest-weight signals first for clear explainability
  signals.sort((a, b) => b.weight - a.weight);

  return {
    riskScore,
    safetyScore,
    verdict,
    signals,
  };
}
