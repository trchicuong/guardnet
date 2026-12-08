import scoringPolicy from '../../../data/rulesets/scoring-policy.json';
import type { ProtectionProfileId, ThreatSignal, VerdictLevel } from './types';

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
  isPopularDomain?: boolean;
  profile?: ProtectionProfileId;
}

const STRONG_EXACT_SIGNAL_IDS = new Set([
  'url.ip_host',
  'url.at_authority',
  'url.open_redirect_trap',
  'url.dangerous_download_path',
  'url.abused_hosting_credential',
  'url.suspicious_redirect_chain',
  'dom.cross_origin_form',
  'dom.hidden_credential_form',
  'dom.dead_link_credential_clone',
  'dom.exfil_sink_script',
  'dom.clickfix_lure',
  'content.credential_solicitation',
]);

export function isStrongSignal(s: ThreatSignal, hasSupportingNonMlSignal = true): boolean {
  if (s.layer === 'bloom' || s.layer === 'policy' || s.layer === 'runtime') return true;
  if (s.severity === 'critical') return true;
  if (STRONG_EXACT_SIGNAL_IDS.has(s.id)) return true;
  if (s.id.startsWith('url.typosquat') || s.id.startsWith('url.homograph')) return true;
  if (s.id.startsWith('dom.brand_mismatch') || s.id.startsWith('dom.favicon_brand_mismatch')) {
    return true;
  }
  if (s.id === 'url.insecure_http' && s.weight >= 25) return true;
  if (s.id === 'content.scam_language' && s.weight >= 24) return true;
  if (s.id === 'ml.gbdt_phishing' && s.severity === 'high' && hasSupportingNonMlSignal) return true;
  return false;
}

export function getProfilePolicy(profile: ProtectionProfileId = 'balanced') {
  return scoringPolicy.profiles[profile] ?? scoringPolicy.profiles.balanced;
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
  const policy = getProfilePolicy(options.profile ?? 'balanced');
  const signals: ThreatSignal[] = [...rawSignals];

  if (mlProbability !== null && mlProbability >= policy.mlThreshold) {
    const mlWeight = Math.min(
      policy.mlMaxWeight,
      Math.round((mlProbability - (policy.mlThreshold - 0.13)) * 65),
    );
    if (mlWeight > 0) {
      signals.push({
        id: 'ml.gbdt_phishing',
        layer: 'ml',
        category: 'phishing',
        severity: mlProbability >= policy.mlHighThreshold ? 'high' : 'medium',
        weight: mlWeight,
        evidence: `${(mlProbability * 100).toFixed(0)}%`,
        i18nKey: 'signal.ml.phishingProbability',
        i18nParams: { percent: Math.round(mlProbability * 100) },
      });
    }
  }

  const hasCritical = signals.some((s) => s.severity === 'critical');
  const dampenContent = !hasCritical && isEducationalOrGovDomain(etldPlusOne);
  const dampenPopular =
    !hasCritical &&
    Boolean(options.isPopularDomain) &&
    !signals.some(
      (s) =>
        s.id.startsWith('dom.brand_mismatch') ||
        s.id.startsWith('dom.favicon_brand_mismatch') ||
        s.id.startsWith('url.typosquat') ||
        s.id.startsWith('url.homograph'),
    );

  let totalWeight = 0;
  for (const s of signals) {
    let w = s.weight;
    if (s.layer !== 'runtime') {
      if (dampenContent && s.layer === 'content') {
        w = Math.round(w * policy.eduContentDampen);
      }
      if (dampenPopular && s.severity !== 'critical') {
        w = Math.round(w * policy.popularDampen);
      }
    }
    totalWeight += w;
  }

  const hasSupportingNonMlSignal = signals.some(
    (s) =>
      s.layer !== 'ml' && (s.weight >= 14 || s.severity === 'high' || s.severity === 'critical'),
  );
  const hasStrong = signals.some((s) => isStrongSignal(s, hasSupportingNonMlSignal));
  if (!hasStrong) {
    totalWeight = Math.min(totalWeight, policy.corroborationCap);
  }

  const riskScore = Math.max(0, Math.min(100, totalWeight));
  const safetyScore = 100 - riskScore;

  let verdict: VerdictLevel;
  if (options.bloomHit && options.autoBlockCritical) {
    verdict = 'blocked';
  } else if (riskScore >= policy.dangerThreshold) {
    verdict = 'danger';
  } else if (riskScore >= policy.cautionThreshold) {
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
