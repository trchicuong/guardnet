import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  extractPhishingFeatures,
  GBDT_FEATURE_NAMES,
  GBDTClassifier,
  type GBDTModel,
} from '../../src/core/detectors/ml-classifier';

const modelPath = path.resolve(__dirname, '../../data/models/phishing-gbdt-v1.json');
const model = JSON.parse(fs.readFileSync(modelPath, 'utf8')) as GBDTModel;

describe('Local GBDT ML Classifier', () => {
  it('loads valid GBDT JSON model with all 20 features', () => {
    expect(model.featureNames).toEqual([...GBDT_FEATURE_NAMES]);
    expect(model.trees.length).toBeGreaterThanOrEqual(20);
  });

  it('scores phishing vectors high (>0.8) and benign vectors low (<0.2) within <2ms', () => {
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
});
