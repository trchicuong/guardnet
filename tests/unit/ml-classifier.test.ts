import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  extractPhishingFeatures,
  GBDT_FEATURE_NAMES,
  GBDTClassifier,
  type GBDTModel,
  type GBDTNode,
} from '../../src/core/detectors/ml-classifier';

const modelPath = path.resolve(__dirname, '../../data/models/phishing-gbdt-v1.json');
const model = JSON.parse(fs.readFileSync(modelPath, 'utf8')) as GBDTModel;

function collectSplitFeatures(node: GBDTNode, out: Set<number>): void {
  if ('f' in node) {
    out.add(node.f);
    collectSplitFeatures(node.l, out);
    collectSplitFeatures(node.r, out);
  }
}

describe('Local GBDT ML Classifier', () => {
  it('loads valid GBDT JSON model with all 26 features and uses diverse splits (no single-feature collapse)', () => {
    expect(model.featureNames).toEqual([...GBDT_FEATURE_NAMES]);
    expect(model.featureNames.length).toBe(26);
    expect(model.trees.length).toBeGreaterThanOrEqual(32);

    const used = new Set<number>();
    for (const tree of model.trees) {
      collectSplitFeatures(tree, used);
    }
    expect(used.size).toBeGreaterThanOrEqual(12);
  });

  it('scores phishing vectors high (>0.8) and benign vectors low (<0.2) within <5ms', () => {
    const classifier = new GBDTClassifier(model);

    const phishingFeatures = extractPhishingFeatures({
      url: 'http://vietc0mbank-secure-verify-otp.tk/login/auth?session=123456',
      hostname: 'vietc0mbank-secure-verify-otp.tk',
      sld: 'vietc0mbank-secure-verify-otp',
      sldEntropy: 4.1,
      subdomainCount: 2,
      isIp: false,
      isHttps: false,
      tldRiskWeight: 25,
      hasAtSymbol: false,
      punycodeFlag: false,
      minBrandEditDist: 1,
      formCount: 2,
      passwordInputCount: 1,
      crossOriginFormFlag: true,
      hiddenIframeCount: 1,
      externalLinkRatio: 0.75,
      urgencyDensity: 0.65,
      scamDensity: 0.4,
      brandMismatchFlag: true,
      isAbusedHosting: false,
      deadLinkRatio: 0.7,
      faviconBrandMismatch: true,
    });

    const benignFeatures = extractPhishingFeatures({
      url: 'https://developer.mozilla.org/en-US/docs/Web/API',
      hostname: 'developer.mozilla.org',
      sld: 'mozilla',
      sldEntropy: 2.52,
      subdomainCount: 1,
      isIp: false,
      isHttps: true,
      tldRiskWeight: 0,
      hasAtSymbol: false,
      punycodeFlag: false,
      minBrandEditDist: 8,
      formCount: 0,
      passwordInputCount: 0,
      crossOriginFormFlag: false,
      hiddenIframeCount: 0,
      externalLinkRatio: 0.1,
      urgencyDensity: 0,
      scamDensity: 0,
      brandMismatchFlag: false,
      isAbusedHosting: false,
      deadLinkRatio: 0.05,
      faviconBrandMismatch: false,
    });

    const t0 = performance.now();
    const pPhish = classifier.predictProbability(phishingFeatures);
    const pBenign = classifier.predictProbability(benignFeatures);
    const elapsed = performance.now() - t0;

    expect(pPhish).toBeGreaterThan(0.8);
    expect(pPhish).toBeLessThanOrEqual(1);
    expect(pBenign).toBeLessThan(0.2);
    expect(pBenign).toBeGreaterThanOrEqual(0);
    expect(elapsed).toBeLessThan(5);
  });

  it('does not false-positive on benign high-external-link pages or SaaS logins, and catches low-external-link phish', () => {
    const classifier = new GBDTClassifier(model);

    const highExternalBlog = extractPhishingFeatures({
      url: 'https://dev-notes.site/awesome-links-2026',
      hostname: 'dev-notes.site',
      sld: 'dev-notes',
      sldEntropy: 2.95,
      subdomainCount: 0,
      isIp: false,
      isHttps: true,
      tldRiskWeight: 12,
      hasAtSymbol: false,
      punycodeFlag: false,
      minBrandEditDist: 8,
      formCount: 1,
      passwordInputCount: 0,
      crossOriginFormFlag: false,
      hiddenIframeCount: 1,
      externalLinkRatio: 0.85,
      urgencyDensity: 0,
      scamDensity: 0,
      brandMismatchFlag: false,
      isAbusedHosting: false,
      deadLinkRatio: 0.05,
      faviconBrandMismatch: false,
    });
    expect(classifier.predictProbability(highExternalBlog)).toBeLessThan(0.25);

    const saasLogin = extractPhishingFeatures({
      url: 'https://app.myproject.io/login',
      hostname: 'app.myproject.io',
      sld: 'myproject',
      sldEntropy: 3.1,
      subdomainCount: 1,
      isIp: false,
      isHttps: true,
      tldRiskWeight: 0,
      hasAtSymbol: false,
      punycodeFlag: false,
      minBrandEditDist: 8,
      formCount: 1,
      passwordInputCount: 1,
      crossOriginFormFlag: false,
      hiddenIframeCount: 0,
      externalLinkRatio: 0.55,
      urgencyDensity: 0,
      scamDensity: 0,
      brandMismatchFlag: false,
      isAbusedHosting: false,
      deadLinkRatio: 0.1,
      faviconBrandMismatch: false,
    });
    expect(classifier.predictProbability(saasLogin)).toBeLessThan(0.35);

    const selfContainedPhish = extractPhishingFeatures({
      url: 'https://secure-auth-check.xyz/signin',
      hostname: 'secure-auth-check.xyz',
      sld: 'secure-auth-check',
      sldEntropy: 3.6,
      subdomainCount: 0,
      isIp: false,
      isHttps: true,
      tldRiskWeight: 15,
      hasAtSymbol: false,
      punycodeFlag: false,
      minBrandEditDist: 6,
      formCount: 1,
      passwordInputCount: 1,
      crossOriginFormFlag: true,
      hiddenIframeCount: 1,
      externalLinkRatio: 0.05,
      urgencyDensity: 0.4,
      scamDensity: 0.1,
      brandMismatchFlag: true,
      isAbusedHosting: false,
      deadLinkRatio: 0.85,
      faviconBrandMismatch: false,
    });
    expect(classifier.predictProbability(selfContainedPhish)).toBeGreaterThan(0.8);
  });
});
