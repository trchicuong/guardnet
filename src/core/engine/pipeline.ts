import { type BloomFilterReader, canonicalizeThreatKey } from '../detectors/bloom-format';
import { analyzeBrandMismatch } from '../detectors/brand-mismatch';
import {
  isEditorialOrEducationalDomain,
  matchCategoryInContent,
} from '../detectors/category-classifier';
import { ContentScanner } from '../detectors/content-scanner';
import { analyzeFormsAndDom } from '../detectors/form-guard';
import { analyzeHomograph, decodeHostnameIdn, toConfusableSkeleton } from '../detectors/homograph';
import {
  extractPhishingFeatures,
  GBDTClassifier,
  type GBDTModel,
} from '../detectors/ml-classifier';
import { evaluatePolicyGate, extractEtldPlusOne, isDomainInList } from '../detectors/policy-gate';
import { analyzeTyposquatting, damerauLevenshtein } from '../detectors/typosquatting';
import { analyzeUrlStructure, calculateShannonEntropy } from '../detectors/url-analyzer';
import { AhoCorasick, type PatternEntry } from '../text/aho-corasick';
import { normalizeText } from '../text/normalizer';
import { aggregateRisk } from './scoring';
import type {
  AccessControlPolicy,
  AnalysisResult,
  BrandRule,
  CategoryRule,
  PageSnapshot,
  ProtectionSettings,
  ThreatSignal,
} from './types';

export interface EngineDependencies {
  brands: BrandRule[];
  categories: CategoryRule[];
  trustedDomains: string[];
  tldRisk: Record<string, number>;
  threatPatterns: PatternEntry[];
  gbdtModel: GBDTModel;
  bloomFilter?: BloomFilterReader | null;
}

export interface EvalContext {
  protection: ProtectionSettings;
  accessControl: AccessControlPolicy;
  sessionBypasses: Record<string, number>;
  now?: number;
}

function getSld(etldPlusOne: string, publicSuffix: string): string {
  if (!publicSuffix) return etldPlusOne;
  const suffix = `.${publicSuffix}`;
  return etldPlusOne.endsWith(suffix) ? etldPlusOne.slice(0, -suffix.length) : etldPlusOne;
}

export class GuardNetEngine {
  private readonly brands: BrandRule[];
  private readonly categories: CategoryRule[];
  private readonly trustedDomains: Set<string>;
  private readonly tldRisk: Record<string, number>;
  private readonly contentScanner: ContentScanner;
  private readonly mlClassifier: GBDTClassifier;
  private bloomFilter: BloomFilterReader | null;

  constructor(deps: EngineDependencies) {
    this.brands = deps.brands;
    this.categories = deps.categories;
    this.trustedDomains = new Set(deps.trustedDomains.map((d) => d.toLowerCase()));
    this.tldRisk = deps.tldRisk;
    this.contentScanner = new ContentScanner(deps.threatPatterns);
    this.mlClassifier = new GBDTClassifier(deps.gbdtModel);
    this.bloomFilter = deps.bloomFilter ?? null;
  }

  updateBloomFilter(reader: BloomFilterReader | null): void {
    this.bloomFilter = reader;
  }

  private checkBloom(url: string, hostname: string, etldPlusOne: string): ThreatSignal | null {
    if (!this.bloomFilter) return null;

    const urlKey = canonicalizeThreatKey(url);
    const hit =
      (etldPlusOne && this.bloomFilter.has(etldPlusOne)) ||
      (hostname && this.bloomFilter.has(hostname)) ||
      (urlKey !== null && this.bloomFilter.has(urlKey));

    if (!hit) return null;

    return {
      id: 'bloom.threat_feed_hit',
      layer: 'bloom',
      category: 'phishing',
      severity: 'critical',
      weight: 85,
      evidence: etldPlusOne || hostname,
      i18nKey: 'signal.bloom.threatFeedHit',
      i18nParams: { domain: etldPlusOne || hostname },
    };
  }

  private computeMinBrandEditDist(hostname: string, etldPlusOne: string): number {
    const decoded = decodeHostnameIdn(etldPlusOne);
    const info = extractEtldPlusOne(decoded);
    const sldSkeleton = toConfusableSkeleton(getSld(info.etldPlusOne, info.publicSuffix));
    if (!sldSkeleton) return 10;

    let minDist = 10;
    for (const brand of this.brands) {
      if (isDomainInList(hostname, brand.officialDomains)) return 10;
      for (const official of brand.officialDomains) {
        const offInfo = extractEtldPlusOne(official);
        const brandSld = toConfusableSkeleton(getSld(offInfo.etldPlusOne, offInfo.publicSuffix));
        if (brandSld.length < 4) continue;
        const dist = damerauLevenshtein(sldSkeleton, brandSld);
        if (dist < minDist) minDist = dist;
      }
    }
    return minDist;
  }

  /**
   * Phase 1: Pre-navigation evaluation (L0 Policy + L1 Bloom + L2 URL/IDN/Typosquatting).
   * Returns null for internal/invalid URLs that should not be tracked or badged.
   */
  evaluatePhase1(url: string, ctx: EvalContext): AnalysisResult | null {
    const now = ctx.now ?? Date.now();
    const gate = evaluatePolicyGate(
      url,
      ctx.accessControl,
      ctx.sessionBypasses,
      this.categories,
      this.trustedDomains,
      now,
    );

    if (gate.action === 'skip') return null;

    const { domainInfo } = gate;

    if (gate.action === 'allow' || gate.action === 'trusted') {
      return {
        url,
        etldPlusOne: domainInfo.etldPlusOne,
        hostname: domainInfo.hostname,
        verdict: 'safe',
        riskScore: 0,
        safetyScore: 100,
        mlProbability: null,
        signals: gate.signals,
        analyzedAt: now,
      };
    }

    if (gate.action === 'bypass') {
      return {
        url,
        etldPlusOne: domainInfo.etldPlusOne,
        hostname: domainInfo.hostname,
        verdict: 'safe',
        riskScore: 0,
        safetyScore: 100,
        mlProbability: null,
        signals: gate.signals,
        analyzedAt: now,
        bypassedUntil: gate.bypassedUntil,
      };
    }

    if (gate.action === 'block') {
      return {
        url,
        etldPlusOne: domainInfo.etldPlusOne,
        hostname: domainInfo.hostname,
        verdict: 'blocked',
        riskScore: 100,
        safetyScore: 0,
        mlProbability: null,
        signals: gate.signals,
        analyzedAt: now,
      };
    }

    if (!ctx.protection.phishingDetection) {
      return {
        url,
        etldPlusOne: domainInfo.etldPlusOne,
        hostname: domainInfo.hostname,
        verdict: 'safe',
        riskScore: 0,
        safetyScore: 100,
        mlProbability: null,
        signals: [],
        analyzedAt: now,
      };
    }

    const signals: ThreatSignal[] = [];
    const bloomSignal = this.checkBloom(url, domainInfo.hostname, domainInfo.etldPlusOne);
    if (bloomSignal) signals.push(bloomSignal);

    signals.push(...analyzeUrlStructure(url, this.tldRisk, false));
    signals.push(...analyzeHomograph(domainInfo.hostname));
    signals.push(...analyzeTyposquatting(domainInfo.hostname, this.brands));

    const scored = aggregateRisk(domainInfo.etldPlusOne, signals, null, {
      autoBlockCritical: ctx.protection.autoBlockCritical,
      bloomHit: bloomSignal !== null,
    });

    return {
      url,
      etldPlusOne: domainInfo.etldPlusOne,
      hostname: domainInfo.hostname,
      verdict: scored.verdict,
      riskScore: scored.riskScore,
      safetyScore: scored.safetyScore,
      mlProbability: null,
      signals: scored.signals,
      analyzedAt: now,
    };
  }

  /**
   * Phase 2: Full evaluation combining L0..L2 with L3 DOM/Content/BrandMismatch and L4 GBDT ML.
   */
  evaluatePhase2(snapshot: PageSnapshot, ctx: EvalContext): AnalysisResult {
    const now = ctx.now ?? Date.now();
    const gate = evaluatePolicyGate(
      snapshot.url,
      ctx.accessControl,
      ctx.sessionBypasses,
      this.categories,
      this.trustedDomains,
      now,
    );

    if (gate.action === 'skip') {
      return {
        url: snapshot.url,
        etldPlusOne: gate.domainInfo.etldPlusOne,
        hostname: gate.domainInfo.hostname,
        verdict: 'safe',
        riskScore: 0,
        safetyScore: 100,
        mlProbability: null,
        signals: [],
        analyzedAt: now,
      };
    }

    const { domainInfo } = gate;

    if (gate.action === 'allow' || gate.action === 'trusted') {
      return {
        url: snapshot.url,
        etldPlusOne: domainInfo.etldPlusOne,
        hostname: domainInfo.hostname,
        verdict: 'safe',
        riskScore: 0,
        safetyScore: 100,
        mlProbability: null,
        signals: gate.signals,
        analyzedAt: now,
      };
    }

    if (gate.action === 'bypass') {
      return {
        url: snapshot.url,
        etldPlusOne: domainInfo.etldPlusOne,
        hostname: domainInfo.hostname,
        verdict: 'safe',
        riskScore: 0,
        safetyScore: 100,
        mlProbability: null,
        signals: gate.signals,
        analyzedAt: now,
        bypassedUntil: gate.bypassedUntil,
      };
    }

    if (gate.action === 'block') {
      return {
        url: snapshot.url,
        etldPlusOne: domainInfo.etldPlusOne,
        hostname: domainInfo.hostname,
        verdict: 'blocked',
        riskScore: 100,
        safetyScore: 0,
        mlProbability: null,
        signals: gate.signals,
        analyzedAt: now,
      };
    }

    // Phase 2 Policy Content Check: user blocked keywords + enabled categories on title/meta/body
    if (
      ctx.accessControl.blockedKeywords.length > 0 &&
      !isEditorialOrEducationalDomain(domainInfo.etldPlusOne, domainInfo.hostname)
    ) {
      const kwEntries = ctx.accessControl.blockedKeywords
        .map((kw) => ({ pattern: normalizeText(kw), tag: kw.trim(), weight: 100 }))
        .filter((e) => e.pattern.length >= 3);
      if (kwEntries.length > 0) {
        const ac = new AhoCorasick(kwEntries);
        const pageContent = normalizeText(
          `${snapshot.title} ${snapshot.metaDescription ?? ''} ${snapshot.visibleText}`,
        );
        const kwHits = ac.search(pageContent, { wordBoundary: true });
        if (kwHits.length > 0) {
          return {
            url: snapshot.url,
            etldPlusOne: domainInfo.etldPlusOne,
            hostname: domainInfo.hostname,
            verdict: 'blocked',
            riskScore: 100,
            safetyScore: 0,
            mlProbability: null,
            signals: [
              {
                id: 'policy.blocked_keyword',
                layer: 'policy',
                category: 'policy',
                severity: 'critical',
                weight: 100,
                evidence: kwHits[0]!.tag.slice(0, 80),
                i18nKey: 'signal.policy.blockedKeyword',
                i18nParams: { keyword: kwHits[0]!.tag.slice(0, 40) },
              },
            ],
            analyzedAt: now,
          };
        }
      }
    }

    const categoryContentSignal = matchCategoryInContent(
      domainInfo.etldPlusOne,
      snapshot,
      ctx.accessControl.blockedCategories,
      this.categories,
    );
    if (categoryContentSignal) {
      return {
        url: snapshot.url,
        etldPlusOne: domainInfo.etldPlusOne,
        hostname: domainInfo.hostname,
        verdict: 'blocked',
        riskScore: 100,
        safetyScore: 0,
        mlProbability: null,
        signals: [categoryContentSignal],
        analyzedAt: now,
      };
    }

    if (!ctx.protection.phishingDetection) {
      return {
        url: snapshot.url,
        etldPlusOne: domainInfo.etldPlusOne,
        hostname: domainInfo.hostname,
        verdict: 'safe',
        riskScore: 0,
        safetyScore: 100,
        mlProbability: null,
        signals: [],
        analyzedAt: now,
      };
    }

    const hasSensitiveInputs = snapshot.forms.some(
      (f) => f.hasPasswordInput || f.sensitiveFieldCount > 0,
    );

    const signals: ThreatSignal[] = [];
    const bloomSignal = this.checkBloom(snapshot.url, domainInfo.hostname, domainInfo.etldPlusOne);
    if (bloomSignal) signals.push(bloomSignal);

    signals.push(...analyzeUrlStructure(snapshot.url, this.tldRisk, hasSensitiveInputs));
    signals.push(...analyzeHomograph(domainInfo.hostname));
    signals.push(...analyzeTyposquatting(domainInfo.hostname, this.brands));

    const brandMismatchSignals = analyzeBrandMismatch(domainInfo.hostname, snapshot, this.brands);
    signals.push(...brandMismatchSignals);

    const formSignals = analyzeFormsAndDom(domainInfo.etldPlusOne, snapshot);
    signals.push(...formSignals);

    const contentResult = this.contentScanner.scan(snapshot.visibleText, snapshot.title);
    signals.push(...contentResult.signals);

    let mlProbability: number | null = null;
    if (ctx.protection.mlClassifier) {
      const sld = getSld(domainInfo.etldPlusOne, domainInfo.publicSuffix);
      const topTld = domainInfo.publicSuffix.split('.').pop() ?? '';
      const tldRiskWeight = this.tldRisk[domainInfo.publicSuffix] ?? this.tldRisk[topTld] ?? 0;

      const features = extractPhishingFeatures({
        url: snapshot.url,
        hostname: domainInfo.hostname,
        sld,
        sldEntropy: calculateShannonEntropy(sld),
        subdomainCount: domainInfo.subdomain
          ? domainInfo.subdomain.split('.').filter(Boolean).length
          : 0,
        isIp: domainInfo.isIp,
        isHttps: snapshot.protocol === 'https:',
        tldRiskWeight,
        hasAtSymbol: snapshot.url.includes('@'),
        punycodeFlag: domainInfo.hostname.includes('xn--'),
        minBrandEditDist: this.computeMinBrandEditDist(domainInfo.hostname, domainInfo.etldPlusOne),
        formCount: snapshot.forms.length,
        passwordInputCount: snapshot.forms.filter((f) => f.hasPasswordInput).length,
        crossOriginFormFlag: formSignals.some((s) => s.id === 'dom.cross_origin_form'),
        hiddenIframeCount: snapshot.hiddenExternalIframeCount,
        externalLinkRatio: snapshot.externalLinkRatio,
        urgencyDensity: contentResult.urgencyDensity,
        scamDensity: contentResult.scamDensity,
        brandMismatchFlag: brandMismatchSignals.length > 0,
      });

      mlProbability = this.mlClassifier.predictProbability(features);
    }

    const scored = aggregateRisk(domainInfo.etldPlusOne, signals, mlProbability, {
      autoBlockCritical: ctx.protection.autoBlockCritical,
      bloomHit: bloomSignal !== null,
    });

    return {
      url: snapshot.url,
      etldPlusOne: domainInfo.etldPlusOne,
      hostname: domainInfo.hostname,
      verdict: scored.verdict,
      riskScore: scored.riskScore,
      safetyScore: scored.safetyScore,
      mlProbability,
      signals: scored.signals,
      analyzedAt: now,
    };
  }
}
