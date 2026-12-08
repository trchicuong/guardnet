export type Severity = 'info' | 'low' | 'medium' | 'high' | 'critical';
export type VerdictLevel = 'safe' | 'caution' | 'danger' | 'blocked';
export type ScanPhase = 'url_only' | 'full_dom';
export type ProtectionProfileId = 'balanced' | 'family' | 'strict';
export type SignalLayer = 'policy' | 'bloom' | 'url' | 'dom' | 'content' | 'ml' | 'runtime';
export type SignalCategory = 'phishing' | 'scam' | 'malware' | 'credential' | 'policy' | 'category';

export interface ThreatSignal {
  id: string;
  layer: SignalLayer;
  category: SignalCategory;
  severity: Severity;
  weight: number;
  evidence: string;
  i18nKey: string;
  i18nParams?: Record<string, string | number>;
}

export interface FormSnapshot {
  actionUrl: string | null;
  hasPasswordInput: boolean;
  hasHiddenCredentialInput: boolean;
  sensitiveFieldCount: number;
  inputCount: number;
  isVisible?: boolean;
}

export interface PageSnapshot {
  url: string;
  hostname: string;
  protocol: string;
  title: string;
  primaryHeading?: string;
  metaDescription?: string;
  metaKeywords?: string;
  ogTitle?: string;
  ogDescription?: string;
  visibleText: string;
  forms: FormSnapshot[];
  hiddenExternalIframeCount: number;
  externalLinkRatio: number;
  mixedContentCount: number;
  brandCues: string[];
  formBrandCues?: string[];
  metaRefreshDelaySec: number | null;
  hasFullscreenCredentialOverlay?: boolean;
  faviconUrl?: string | null;
  deadLinkRatio?: number;
  oauthProviders?: string[];
  hasExfilSinkRef?: boolean;
  exfilSinkHost?: string | null;
  hasClickFixLure?: boolean;
  redirectHops?: number;
  cameFromShortener?: boolean;
}

export interface BrandRule {
  id: string;
  name: string;
  officialDomains: string[];
  cues: string[];
  ubiquitous?: boolean;
}

export interface CategoryRule {
  id: string;
  contentScope?: 'full' | 'platform';
  domains: string[];
  urlTokens: string[];
  canonicalKeywords: string[];
}

export interface AccessControlPolicy {
  whitelist: string[];
  blacklist: string[];
  blockedKeywords: string[];
  blockedCategories: string[];
}

export interface ProtectionSettings {
  phishingDetection: boolean;
  autoBlockCritical: boolean;
  scriptBlocking: boolean;
  blockAds: boolean;
  blockTrackers: boolean;
  blockMalwareMiners: boolean;
  mlClassifier: boolean;
  feedAutoSync: boolean;
}

export interface AnalysisResult {
  url: string;
  etldPlusOne: string;
  hostname: string;
  verdict: VerdictLevel;
  scanPhase: ScanPhase;
  riskScore: number;
  safetyScore: number;
  mlProbability: number | null;
  signals: ThreatSignal[];
  analyzedAt: number;
  bypassedUntil?: number;
}
