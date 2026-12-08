import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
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

const allCatIds = readJson<CategoryRule[]>('data/rulesets/categories.json').map((c) => c.id);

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

describe('GuardNet v2.0 vs Legacy v1.0.8 Detection Intelligence Benchmark', () => {
  it('catches whitelist substring bypasses & brand impersonation that v1.0.8 trusted blindly', () => {
    // Legacy v1.0.8 used raw url.includes(whitelistedDomain), so "paypal.com.evil-login.tk" bypassed checks
    const ctxWithWhitelist: EvalContext = {
      ...baseCtx,
      accessControl: {
        ...baseCtx.accessControl,
        whitelist: ['paypal.com', 'google.com', 'vietcombank.com.vn'],
      },
    };

    const paypalSpoof = engine.evaluatePhase2(
      makeSnap({
        url: 'https://paypal.com.evil-login.tk/signin',
        title: 'PayPal Resolution Center - Confirm Your Identity',
        visibleText: 'Account suspended. Verify immediately within 24 hours.',
        forms: [
          {
            actionUrl: 'https://collect.evil-login.tk/steal',
            hasPasswordInput: true,
            hasHiddenCredentialInput: false,
            sensitiveFieldCount: 3,
            inputCount: 4,
          },
        ],
        brandCues: ['PayPal Resolution Center'],
        externalLinkRatio: 0.85,
      }),
      ctxWithWhitelist,
    );
    expect(['danger', 'blocked']).toContain(paypalSpoof.verdict);
    expect(paypalSpoof.riskScore).toBeGreaterThanOrEqual(70);

    const googleSpoof = engine.evaluatePhase2(
      makeSnap({
        url: 'https://google.com-verify.xyz/auth',
        title: 'Sign in with Google - Security Alert',
        visibleText: 'Unauthorized login attempt. Enter your password now.',
        forms: [
          {
            actionUrl: 'https://google.com-verify.xyz/post',
            hasPasswordInput: true,
            hasHiddenCredentialInput: false,
            sensitiveFieldCount: 2,
            inputCount: 2,
          },
        ],
        brandCues: ['Google Workspace', 'Sign in with Google'],
      }),
      ctxWithWhitelist,
    );
    expect(['danger', 'blocked']).toContain(googleSpoof.verdict);

    // Real whitelisted domain still gets instant safe fast-path
    const realPaypal = engine.evaluatePhase1('https://www.paypal.com/signin', ctxWithWhitelist);
    expect(realPaypal?.verdict).toBe('safe');
    expect(realPaypal?.safetyScore).toBe(100);
  });

  it('catches IDN Cyrillic homographs, open-redirects, APK lures, scareware & VN scams', () => {
    // 1. Cyrillic IDN Homograph for apple.com (а -> Cyrillic U+0430)
    const homograph = engine.evaluatePhase1('https://xn--pple-43d.com/login', baseCtx);
    expect(homograph?.signals.some((s) => s.id.includes('homograph'))).toBe(true);
    expect(homograph?.verdict).not.toBe('safe');

    // 2. Open-redirect trap + insecure HTTP login
    const openRedirect = engine.evaluatePhase2(
      makeSnap({
        url: 'http://login-portal-check.top/auth?redirect=https://steal-creds.tk/collect',
        title: 'Account Update',
        visibleText: 'Account disabled. Confirm your identity immediately.',
        forms: [
          {
            actionUrl: 'https://steal-creds.tk/post',
            hasPasswordInput: true,
            hasHiddenCredentialInput: false,
            sensitiveFieldCount: 2,
            inputCount: 2,
          },
        ],
      }),
      baseCtx,
    );
    expect(openRedirect.signals.some((s) => s.id === 'url.open_redirect_trap')).toBe(true);
    expect(['danger', 'blocked']).toContain(openRedirect.verdict);

    // 3. Direct APK lure on risky TLD + Vietnamese VNeID impersonation
    const vneidApkScam = engine.evaluatePhase2(
      makeSnap({
        url: 'https://dinhdanh-vneid-online.top/tai-app-vneid.apk',
        title: 'Cap nhat VNeID Muc 2 - Bo Cong An',
        visibleText: 'Tai app VNeID APK va nhap so CCCD de hoan tat dinh danh muc 2 trong 24 gio.',
        forms: [
          {
            actionUrl: 'https://dinhdanh-vneid-online.top/submit',
            hasPasswordInput: true,
            hasHiddenCredentialInput: false,
            sensitiveFieldCount: 2,
            inputCount: 3,
          },
        ],
        brandCues: ['VNeID', 'Bo Cong An'],
      }),
      baseCtx,
    );
    expect(vneidApkScam.signals.some((s) => s.id === 'url.dangerous_download_path')).toBe(true);
    expect(vneidApkScam.signals.some((s) => s.id.startsWith('dom.brand_mismatch'))).toBe(true);
    expect(['danger', 'blocked']).toContain(vneidApkScam.verdict);

    // 4. Fullscreen credential overlay + Microsoft brand mismatch + scareware
    const scarewareOverlay = engine.evaluatePhase2(
      makeSnap({
        url: 'https://security-alert-node-88.xyz/defender',
        title: 'Windows Defender Alert - Microsoft Security',
        visibleText:
          'Your computer is infected. System infected with trojan. Call Microsoft support immediately.',
        forms: [
          {
            actionUrl: 'https://security-alert-node-88.xyz/capture',
            hasPasswordInput: true,
            hasHiddenCredentialInput: false,
            sensitiveFieldCount: 1,
            inputCount: 2,
          },
        ],
        brandCues: ['Microsoft'],
        hasFullscreenCredentialOverlay: true,
      }),
      baseCtx,
    );
    expect(scarewareOverlay.signals.some((s) => s.id === 'dom.fullscreen_credential_overlay')).toBe(
      true,
    );
    expect(['danger', 'blocked']).toContain(scarewareOverlay.verdict);
  });

  it('beats v1.0.8 on Category blocking (obfuscated text, mirror sites, searches) with zero news/edu false positives', () => {
    const catCtx: EvalContext = {
      ...baseCtx,
      accessControl: {
        ...baseCtx.accessControl,
        blockedCategories: allCatIds,
      },
    };

    // Obfuscated keywords via dots/spaces/zero-width chars on unknown domains
    const spacedCasino = engine.evaluatePhase2(
      makeSnap({
        url: 'https://landing-unknown-123.example/promo',
        title: 'C.A.S.I.N.O VIP Bonus',
        visibleText: 'Choi c.a.s.i.n.o va l.ô đ.ề online uy tin.',
      }),
      catCtx,
    );
    expect(spacedCasino.verdict).toBe('blocked');

    const zeroWidthAdult = engine.evaluatePhase2(
      makeSnap({
        url: 'https://random-mirror-clip.example/watch',
        title: 'Video s\u200Be\u200Bx hot',
        visibleText: 'Xem p.o.r.n mien phi.',
      }),
      catCtx,
    );
    expect(zeroWidthAdult.verdict).toBe('blocked');

    // Mirror gambling & adult domains in Phase 1
    expect(engine.evaluatePhase1('https://kubet88.com/', catCtx)?.verdict).toBe('blocked');
    expect(engine.evaluatePhase1('https://phimsexviet.tv/', catCtx)?.verdict).toBe('blocked');
    expect(engine.evaluatePhase1('https://vlxx.bz/video/1', catCtx)?.verdict).toBe('blocked');

    // Search engine queries
    expect(
      engine.evaluatePhase1('https://www.google.com/search?q=choi+tai+xiu+online', catCtx)?.verdict,
    ).toBe('blocked');

    // Legitimate editorial/educational pages discussing the same topics must NOT be false-blocked
    const vnexpressCrimeNews = engine.evaluatePhase2(
      makeSnap({
        url: 'https://vnexpress.net/triet-pha-duong-day-co-bac-12345.html',
        title: 'Triet pha duong day co bac va ca do tai xiu 100 ty dong',
        visibleText: 'Cong an triet pha nhom doi tuong to chuc danh bac va lo de tren mang.',
      }),
      catCtx,
    );
    expect(vnexpressCrimeNews.verdict).toBe('safe');

    const essexEdu = engine.evaluatePhase2(
      makeSnap({
        url: 'https://www.essex.ac.uk/departments/computer-science',
        title: 'University of Essex - Computer Science',
        visibleText: 'Research in cybersecurity, privacy, and artificial intelligence.',
      }),
      catCtx,
    );
    expect(essexEdu.verdict).toBe('safe');
  });

  it('maintains < 5ms average evaluation latency across 30 mixed pages', () => {
    const samples: PageSnapshot[] = [
      makeSnap({ url: 'https://github.com/trchicuong/guardnet', title: 'GuardNet Repository' }),
      makeSnap({
        url: 'https://small-personal-blog.org/posts/security',
        title: 'How HTTPS Works',
        visibleText: 'TLS certificates verify website identity using public key cryptography.',
      }),
      makeSnap({
        url: 'https://xacnhan-taikhoan-nganhang.xyz/login',
        title: 'Vietcombank VCB Digibank - Xac minh ngay',
        visibleText: 'Tai khoan bi tam khoa. Nhap ma otp de dong bo tai khoan.',
        forms: [
          {
            actionUrl: 'https://collect-otp.xyz/submit',
            hasPasswordInput: true,
            hasHiddenCredentialInput: false,
            sensitiveFieldCount: 2,
            inputCount: 3,
          },
        ],
        brandCues: ['Vietcombank VCB Digibank'],
      }),
    ];

    for (const sample of samples) {
      engine.evaluatePhase2(sample, baseCtx);
    }

    const start = performance.now();
    for (let i = 0; i < 30; i++) {
      engine.evaluatePhase2(samples[i % samples.length]!, baseCtx);
    }
    const avgMs = (performance.now() - start) / 30;
    expect(avgMs).toBeLessThan(5);
  });
});
