import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { BloomFilterReader, BloomFilterWriter } from '../../src/core/detectors/bloom-format';
import type { GBDTModel } from '../../src/core/detectors/ml-classifier';
import { type EvalContext, GuardNetEngine } from '../../src/core/engine/pipeline';
import type {
  AnalysisResult,
  BrandRule,
  CategoryRule,
  PageSnapshot,
} from '../../src/core/engine/types';
import { shouldOverwriteTabAnalysis } from '../../src/platform/storage';

const root = path.resolve(__dirname, '../..');
const readJson = <T>(rel: string) => JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8')) as T;

const patternsJson = readJson<Record<string, Array<{ pattern: string; weight: number }>>>(
  'data/rulesets/threat-patterns.json',
);
const threatPatterns = Object.entries(patternsJson).flatMap(([tag, items]) =>
  items.map((i) => ({ pattern: i.pattern, tag, weight: i.weight })),
);

const repBuffer = fs.readFileSync(path.join(root, 'public/data/reputation-v1.bin'));
const bloomBuffer = fs.readFileSync(path.join(root, 'public/data/bloom-v1.bin'));

const engine = new GuardNetEngine({
  brands: readJson<BrandRule[]>('data/rulesets/brands.json'),
  categories: readJson<CategoryRule[]>('data/rulesets/categories.json'),
  trustedDomains: readJson<string[]>('data/rulesets/trusted-domains.json'),
  tldRisk: readJson<Record<string, number>>('data/rulesets/tld-risk.json'),
  threatPatterns,
  gbdtModel: readJson<GBDTModel>('data/models/phishing-gbdt-v1.json'),
  bloomFilter: BloomFilterReader.fromBuffer(bloomBuffer),
  reputationFilter: BloomFilterReader.fromBuffer(repBuffer),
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

function makeSnap(partial: Partial<PageSnapshot> & { url: string }): PageSnapshot {
  return {
    hostname: new URL(partial.url).hostname,
    protocol: new URL(partial.url).protocol,
    title: 'Untitled',
    visibleText: '',
    forms: [],
    hiddenExternalIframeCount: 0,
    externalLinkRatio: 0.1,
    mixedContentCount: 0,
    brandCues: [],
    metaRefreshDelaySec: null,
    ...partial,
  };
}

describe('P0 & P1 Score Stability, False-Positive Reduction & Local Intelligence', () => {
  it('never lets Phase 1 (url_only) overwrite Phase 2 (full_dom) for the same URL on rescan fallback', () => {
    const url = 'https://example-shop.xyz/login';
    const fullDom: AnalysisResult = {
      url,
      etldPlusOne: 'example-shop.xyz',
      hostname: 'example-shop.xyz',
      verdict: 'caution',
      scanPhase: 'full_dom',
      riskScore: 43,
      safetyScore: 57,
      mlProbability: 0.72,
      signals: [],
      analyzedAt: 1000,
    };
    const urlOnlySame: AnalysisResult = {
      ...fullDom,
      verdict: 'safe',
      scanPhase: 'url_only',
      riskScore: 15,
      safetyScore: 85,
      mlProbability: null,
      analyzedAt: 2000,
    };

    expect(shouldOverwriteTabAnalysis(fullDom, urlOnlySame)).toBe(false);
    expect(shouldOverwriteTabAnalysis(fullDom, urlOnlySame, { allowPolicyOverride: true })).toBe(
      false,
    );

    // Zero-risk url_only fallback must NOT downgrade a full_dom caution score even with allowPolicyOverride
    expect(
      shouldOverwriteTabAnalysis(
        fullDom,
        {
          ...urlOnlySame,
          riskScore: 0,
          safetyScore: 100,
          signals: [],
        },
        { allowPolicyOverride: true },
      ),
    ).toBe(false);

    // Explicitly disabling phishing protection DOES allow resetting to safe
    expect(
      shouldOverwriteTabAnalysis(
        fullDom,
        {
          ...urlOnlySame,
          riskScore: 0,
          safetyScore: 100,
          signals: [],
        },
        { allowPolicyOverride: true, protectionDisabled: true },
      ),
    ).toBe(true);

    // Session bypass (15m allow) DOES overwrite a previously blocked full_dom result
    const fullDomBlocked: AnalysisResult = {
      ...fullDom,
      verdict: 'blocked',
      riskScore: 100,
      safetyScore: 0,
    };
    expect(
      shouldOverwriteTabAnalysis(
        fullDomBlocked,
        {
          ...urlOnlySame,
          verdict: 'safe',
          riskScore: 0,
          safetyScore: 100,
          bypassedUntil: 999999,
          signals: [
            {
              id: 'policy.session_bypass',
              layer: 'policy',
              category: 'policy',
              severity: 'info',
              weight: 0,
              evidence: 'example-shop.xyz',
              i18nKey: 'signal.policy.sessionBypass',
            },
          ],
        },
        { allowPolicyOverride: true },
      ),
    ).toBe(true);

    // Phase 2 overwrites Phase 1
    expect(shouldOverwriteTabAnalysis(urlOnlySame, fullDom)).toBe(true);

    // New URL always overwrites old URL
    expect(
      shouldOverwriteTabAnalysis(fullDom, {
        ...urlOnlySame,
        url: 'https://other-site.com/',
      }),
    ).toBe(true);

    // Policy block / whitelist override IS allowed when rescanning after a rule change
    expect(
      shouldOverwriteTabAnalysis(
        fullDom,
        {
          ...urlOnlySame,
          verdict: 'blocked',
          riskScore: 100,
          safetyScore: 0,
          signals: [
            {
              id: 'policy.blacklist',
              layer: 'policy',
              category: 'policy',
              severity: 'critical',
              weight: 100,
              evidence: 'example-shop.xyz',
              i18nKey: 'signal.policy.blacklist',
            },
          ],
        },
        { allowPolicyOverride: true },
      ),
    ).toBe(true);
  });

  it('prevents the 57/100 false positive on legitimate high-external-link sites and OAuth login pages', () => {
    // Previously: .site (+12) + hidden iframe (+25) + ML externalLinkRatio=0.85 (+30) => caution/57!
    const benignBlog = engine.evaluatePhase2(
      makeSnap({
        url: 'https://tech-digest-blog.site/articles/web-security',
        title: 'Modern Browser Security Notes',
        visibleText: 'Read more documentation and references from community authors.',
        hiddenExternalIframeCount: 1,
        externalLinkRatio: 0.85,
      }),
      baseCtx,
    );
    expect(benignBlog.verdict).toBe('safe');
    expect(benignBlog.safetyScore).toBeGreaterThanOrEqual(70);
    expect(benignBlog.scanPhase).toBe('full_dom');

    // Legitimate SaaS login page with OAuth buttons ("Sign in with Google", "Continue with GitHub")
    const saasOAuthLogin = engine.evaluatePhase2(
      makeSnap({
        url: 'https://app.my-startup.io/signin',
        title: 'Acme Workspace - Sign In',
        visibleText: 'Sign in with your email and password or continue with Google.',
        forms: [
          {
            actionUrl: 'https://app.my-startup.io/api/auth',
            hasPasswordInput: true,
            hasHiddenCredentialInput: false,
            sensitiveFieldCount: 1,
            inputCount: 3,
          },
        ],
        brandCues: ['Acme Workspace', 'Sign in with Google', 'Continue with GitHub'],
        externalLinkRatio: 0.4,
        deadLinkRatio: 0.1,
      }),
      baseCtx,
    );
    expect(saasOAuthLogin.signals.some((s) => s.id.startsWith('dom.brand_mismatch'))).toBe(false);
    expect(saasOAuthLogin.verdict).toBe('safe');
  });

  it('differentiates benign portfolios from credential phishing on abused hosting platforms', () => {
    const portfolio = engine.evaluatePhase2(
      makeSnap({
        url: 'https://alice-dev.github.io/portfolio/',
        title: 'Alice Developer Portfolio',
        visibleText: 'Projects, open source notes, and contact links.',
        externalLinkRatio: 0.6,
      }),
      baseCtx,
    );
    expect(portfolio.verdict).toBe('safe');
    expect(portfolio.signals.some((s) => s.id.startsWith('url.abused_hosting'))).toBe(false);

    const hostedPhish = engine.evaluatePhase2(
      makeSnap({
        url: 'https://vcb-online-verify.pages.dev/login',
        title: 'Vietcombank Digibank - Verify',
        visibleText: 'Tai khoan bi tam khoa. Nhap ma otp trong 24 gio.',
        forms: [
          {
            actionUrl: 'https://collect.pages.dev/hook',
            hasPasswordInput: true,
            hasHiddenCredentialInput: false,
            sensitiveFieldCount: 2,
            inputCount: 3,
          },
        ],
        brandCues: ['Vietcombank'],
        deadLinkRatio: 0.85,
      }),
      baseCtx,
    );
    expect(hostedPhish.signals.some((s) => s.id === 'url.abused_hosting_credential')).toBe(true);
    expect(hostedPhish.signals.some((s) => s.id === 'dom.dead_link_credential_clone')).toBe(true);
    expect(['danger', 'blocked']).toContain(hostedPhish.verdict);
  });

  it('catches cross-origin brand favicon impersonation on unknown domains', () => {
    const faviconPhish = engine.evaluatePhase2(
      makeSnap({
        url: 'https://portal-update-99.site/auth',
        title: 'Account Login',
        visibleText: 'Enter your credentials to proceed.',
        forms: [
          {
            actionUrl: 'https://portal-update-99.site/submit',
            hasPasswordInput: true,
            hasHiddenCredentialInput: false,
            sensitiveFieldCount: 1,
            inputCount: 2,
          },
        ],
        faviconUrl: 'https://www.vietcombank.com.vn/favicon.ico',
        deadLinkRatio: 0.75,
      }),
      baseCtx,
    );
    expect(
      faviconPhish.signals.some((s) => s.id === 'dom.favicon_brand_mismatch.vietcombank'),
    ).toBe(true);
    expect(faviconPhish.verdict).toBe('danger');
  });

  it('uses 2-tier Bloom matching so shared hosting threats do not collateral-block sibling sites', () => {
    const writer = new BloomFilterWriter(1000, 0.0001);
    writer.add('https://evil-phish.pages.dev/login');
    writer.add('https://sites.google.com/view/scam-promo');

    const localEngine = new GuardNetEngine({
      brands: readJson<BrandRule[]>('data/rulesets/brands.json'),
      categories: readJson<CategoryRule[]>('data/rulesets/categories.json'),
      trustedDomains: [],
      tldRisk: readJson<Record<string, number>>('data/rulesets/tld-risk.json'),
      threatPatterns,
      gbdtModel: readJson<GBDTModel>('data/models/phishing-gbdt-v1.json'),
      bloomFilter: BloomFilterReader.fromBuffer(writer.serialize()),
    });

    // Exact evil targets ARE blocked
    expect(localEngine.evaluatePhase1('https://evil-phish.pages.dev/login', baseCtx)?.verdict).toBe(
      'blocked',
    );
    expect(
      localEngine.evaluatePhase1('https://sites.google.com/view/scam-promo', baseCtx)?.verdict,
    ).toBe('blocked');

    // Sibling / unrelated pages on the same shared hosting platform are NOT collateral-blocked
    expect(localEngine.evaluatePhase1('https://clean-docs.pages.dev/', baseCtx)?.verdict).toBe(
      'safe',
    );
    expect(
      localEngine.evaluatePhase1('https://sites.google.com/view/legit-class', baseCtx)?.verdict,
    ).toBe('safe');
  });

  it('generates DNR rulesets with tiered priorities so whitelist allow (priority 5) exempts trackers (2) and ads (1) but not malware (10)', () => {
    const malware = readJson<Array<{ priority: number }>>('public/rulesets/malware_miners.json');
    const trackers = readJson<Array<{ priority: number }>>('public/rulesets/trackers.json');
    const ads = readJson<Array<{ priority: number }>>('public/rulesets/ads.json');

    expect(malware.length).toBeGreaterThan(0);
    expect(trackers.length).toBeGreaterThan(0);
    expect(ads.length).toBeGreaterThan(0);

    expect(malware.every((r) => r.priority === 10)).toBe(true);
    expect(trackers.every((r) => r.priority === 2)).toBe(true);
    expect(ads.every((r) => r.priority === 1)).toBe(true);
  });
});
