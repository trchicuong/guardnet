import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { BloomFilterReader } from '../../src/core/detectors/bloom-format';
import type { GBDTModel } from '../../src/core/detectors/ml-classifier';
import { type EvalContext, GuardNetEngine } from '../../src/core/engine/pipeline';
import type { BrandRule, CategoryRule, PageSnapshot } from '../../src/core/engine/types';

const root = path.resolve(__dirname, '../..');
const readJson = <T>(rel: string) => JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8')) as T;

const patternsJson = readJson<Record<string, Array<{ pattern: string; weight: number }>>>(
  'data/rulesets/threat-patterns.json',
);
const threatPatterns = Object.entries(patternsJson).flatMap(([tag, items]) =>
  items.map((i) => ({ pattern: i.pattern, tag, weight: i.weight })),
);

const bloomBuffer = fs.readFileSync(path.join(root, 'public/data/bloom-v1.bin'));
const engine = new GuardNetEngine({
  brands: readJson<BrandRule[]>('data/rulesets/brands.json'),
  categories: readJson<CategoryRule[]>('data/rulesets/categories.json'),
  trustedDomains: readJson<string[]>('data/rulesets/trusted-domains.json'),
  tldRisk: readJson<Record<string, number>>('data/rulesets/tld-risk.json'),
  threatPatterns,
  gbdtModel: readJson<GBDTModel>('data/models/phishing-gbdt-v1.json'),
  bloomFilter: BloomFilterReader.fromBuffer(bloomBuffer),
});

const baseCtx: EvalContext = {
  protection: {
    phishingDetection: true,
    autoBlockCritical: true,
    scriptBlocking: true,
    blockAds: true,
    blockTrackers: true,
    blockMalwareMiners: true,
    mlClassifier: true,
    feedAutoSync: true,
  },
  accessControl: {
    whitelist: [],
    blacklist: [],
    blockedKeywords: [],
    blockedCategories: [],
  },
  sessionBypasses: {},
};

describe('GuardNet Two-Phase Risk Pipeline', () => {
  it('blocks known threat feed domains in Phase 1 before page load', () => {
    const res = engine.evaluatePhase1('https://paypa1-secure-verify.tk/auth', baseCtx);
    expect(res).not.toBeNull();
    expect(res?.verdict).toBe('blocked');
    expect(res?.riskScore).toBeGreaterThanOrEqual(85);
  });

  it('skips internal chrome:// URLs and respects exact whitelist precedence', () => {
    expect(engine.evaluatePhase1('chrome://extensions', baseCtx)).toBeNull();

    const whitelisted = engine.evaluatePhase1('https://paypa1-secure-verify.tk/auth', {
      ...baseCtx,
      accessControl: { ...baseCtx.accessControl, whitelist: ['paypa1-secure-verify.tk'] },
    });
    expect(whitelisted?.verdict).toBe('safe');
    expect(whitelisted?.riskScore).toBe(0);
  });

  it('escalates Brand-Domain Mismatch + credential phishing in Phase 2 to danger', () => {
    const phishPage: PageSnapshot = {
      url: 'https://xacnhan-taikhoan-nganhang.xyz/login',
      hostname: 'xacnhan-taikhoan-nganhang.xyz',
      protocol: 'https:',
      title: 'Vietcombank VCB Digibank - Xac minh ngay',
      visibleText:
        'Tai khoan bi tam khoa. Nhap mat khau ngan hang va nhap ma otp trong 24 gio de dong bo tai khoan.',
      forms: [
        {
          actionUrl: 'https://collect-otp.xyz/submit',
          hasPasswordInput: true,
          hasHiddenCredentialInput: false,
          sensitiveFieldCount: 2,
          inputCount: 3,
        },
      ],
      hiddenExternalIframeCount: 0,
      externalLinkRatio: 0.7,
      mixedContentCount: 0,
      brandCues: ['Vietcombank VCB Digibank'],
      metaRefreshDelaySec: null,
    };

    const res = engine.evaluatePhase2(phishPage, baseCtx);
    expect(res.verdict).toBe('danger');
    expect(res.riskScore).toBeGreaterThanOrEqual(70);
    expect(res.mlProbability).not.toBeNull();
  });

  it('dampens content keyword score on .edu domains when no critical signals exist', () => {
    const eduArticle: PageSnapshot = {
      url: 'https://security-course.university.edu/lectures/phishing-101',
      hostname: 'security-course.university.edu',
      protocol: 'https:',
      title: 'Understanding Phishing and Scam Tactics',
      visibleText:
        'Common phishing phrases include verify immediately, account suspended, and enter your seed phrase.',
      forms: [],
      hiddenExternalIframeCount: 0,
      externalLinkRatio: 0.1,
      mixedContentCount: 0,
      brandCues: [],
      metaRefreshDelaySec: null,
    };

    const res = engine.evaluatePhase2(eduArticle, baseCtx);
    expect(res.verdict).toBe('safe');
    expect(res.riskScore).toBeLessThan(35);
  });
});
