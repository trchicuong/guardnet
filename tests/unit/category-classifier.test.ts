import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { BloomFilterReader } from '../../src/core/detectors/bloom-format';
import type { GBDTModel } from '../../src/core/detectors/ml-classifier';
import { evaluatePolicyGate } from '../../src/core/detectors/policy-gate';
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

const categories = readJson<CategoryRule[]>('data/rulesets/categories.json');
const trustedDomains = readJson<string[]>('data/rulesets/trusted-domains.json');

const engine = new GuardNetEngine({
  brands: readJson<BrandRule[]>('data/rulesets/brands.json'),
  categories,
  trustedDomains,
  tldRisk: readJson<Record<string, number>>('data/rulesets/tld-risk.json'),
  threatPatterns,
  gbdtModel: readJson<GBDTModel>('data/models/phishing-gbdt-v1.json'),
  bloomFilter: BloomFilterReader.fromBuffer(
    fs.readFileSync(path.join(root, 'public/data/bloom-v1.bin')),
  ),
});

function makeContext(overrides?: Partial<EvalContext['accessControl']>): EvalContext {
  return {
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
      ...overrides,
    },
    sessionBypasses: {},
  };
}

describe('Smart Category Blocking & Keyword Classifier', () => {
  it('blocks gambling & adult domains, unambiguous URL tokens, and search queries in Phase 1', () => {
    const gamblingUrls = [
      'https://kubet88.com/',
      'https://jun88vip.net/register',
      'https://taixiu789.win/',
      'https://www.google.com/search?q=choi+co+bac+online',
    ];
    for (const url of gamblingUrls) {
      const res = engine.evaluatePhase1(url, makeContext({ blockedCategories: ['gambling'] }));
      expect(res?.verdict, `Expected gambling block for ${url}`).toBe('blocked');
    }

    const adultUrls = [
      'https://vlxx.bz/',
      'https://phimsexviet.tv/watch/123',
      'https://www.google.com/search?q=xem+phim+sex',
    ];
    for (const url of adultUrls) {
      const res = engine.evaluatePhase1(url, makeContext({ blockedCategories: ['adult'] }));
      expect(res?.verdict, `Expected adult block for ${url}`).toBe('blocked');
    }
  });

  it('blocks unknown-domain category pages in Phase 2 via title/meta/body scoring', () => {
    const unknownAdultSite: PageSnapshot = {
      url: 'https://random-cdn-mirror.xyz/watch',
      hostname: 'random-cdn-mirror.xyz',
      protocol: 'https:',
      title: 'Xem phim sex HD vietsub mien phi',
      metaDescription: 'Kho phim nguoi lon va clip nong cap nhat hang ngay',
      visibleText: 'Chon the loai phim cap 3 moi nhat',
      forms: [],
      hiddenExternalIframeCount: 0,
      externalLinkRatio: 0.2,
      mixedContentCount: 0,
      brandCues: [],
      metaRefreshDelaySec: null,
    };

    const res = engine.evaluatePhase2(
      unknownAdultSite,
      makeContext({ blockedCategories: ['adult'] }),
    );
    expect(res.verdict).toBe('blocked');
    expect(res.signals[0]?.id).toBe('policy.category.adult');
  });

  it('does NOT false-block news or educational sites reporting on gambling/crime', () => {
    const newsArticle: PageSnapshot = {
      url: 'https://vnexpress.net/triet-pha-duong-day-co-bac-12345.html',
      hostname: 'vnexpress.net',
      protocol: 'https:',
      title: 'Triet pha duong day co bac va ca do bong da nghin ty',
      metaDescription: 'Cong an triet pha duong day tai xiu online',
      visibleText: 'Co quan dieu tra da khoi to cac doi tuong to chuc danh bac qua mang.',
      forms: [],
      hiddenExternalIframeCount: 0,
      externalLinkRatio: 0.1,
      mixedContentCount: 0,
      brandCues: [],
      metaRefreshDelaySec: null,
    };

    const res = engine.evaluatePhase2(
      newsArticle,
      makeContext({ blockedCategories: ['gambling'] }),
    );
    expect(res.verdict).toBe('safe');
  });

  it('blocks user-defined keywords inside compact hostnames such as kubet999.vip', () => {
    const gate = evaluatePolicyGate(
      'https://kubet999.vip/login',
      {
        whitelist: [],
        blacklist: [],
        blockedKeywords: ['kubet'],
        blockedCategories: [],
      },
      {},
      categories,
      new Set(trustedDomains),
    );
    expect(gate.action).toBe('block');
    if (gate.action === 'block') {
      expect(gate.reason).toBe('blocked_keyword');
    }
  });
});
