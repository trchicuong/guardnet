import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { BloomFilterReader } from '../../src/core/detectors/bloom-format';
import { analyzeBrandMismatch } from '../../src/core/detectors/brand-mismatch';
import type { GBDTModel } from '../../src/core/detectors/ml-classifier';
import { analyzeTyposquatting } from '../../src/core/detectors/typosquatting';
import { analyzeUrlStructure } from '../../src/core/detectors/url-analyzer';
import { type EvalContext, GuardNetEngine } from '../../src/core/engine/pipeline';
import type { BrandRule, CategoryRule, PageSnapshot } from '../../src/core/engine/types';
import { mergeActivityLogEntry } from '../../src/platform/storage';

const root = path.resolve(__dirname, '../..');
const readJson = <T>(rel: string) => JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8')) as T;

const brands = readJson<BrandRule[]>('data/rulesets/brands.json');
const categories = readJson<CategoryRule[]>('data/rulesets/categories.json');
const trustedDomains = readJson<string[]>('data/rulesets/trusted-domains.json');
const tldRisk = readJson<Record<string, number>>('data/rulesets/tld-risk.json');
const patternsJson = readJson<Record<string, Array<{ pattern: string; weight: number }>>>(
  'data/rulesets/threat-patterns.json',
);
const threatPatterns = Object.entries(patternsJson).flatMap(([tag, items]) =>
  items.map((i) => ({ pattern: i.pattern, tag, weight: i.weight })),
);

const engine = new GuardNetEngine({
  brands,
  categories,
  trustedDomains,
  tldRisk,
  threatPatterns,
  gbdtModel: readJson<GBDTModel>('data/models/phishing-gbdt-v1.json'),
  bloomFilter: BloomFilterReader.fromBuffer(
    fs.readFileSync(path.join(root, 'public/data/bloom-v1.bin')),
  ),
  reputationFilter: BloomFilterReader.fromBuffer(
    fs.readFileSync(path.join(root, 'public/data/reputation-v1.bin')),
  ),
});

const engineNoReputation = new GuardNetEngine({
  brands,
  categories,
  trustedDomains,
  tldRisk,
  threatPatterns,
  gbdtModel: readJson<GBDTModel>('data/models/phishing-gbdt-v1.json'),
  bloomFilter: BloomFilterReader.fromBuffer(
    fs.readFileSync(path.join(root, 'public/data/bloom-v1.bin')),
  ),
  reputationFilter: null,
});

const allCatIds = categories.map((c) => c.id);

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
  profile: 'balanced',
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

describe('False-Positive Regressions, Protection Profiles & Infrastructure Hardening', () => {
  it('never blocks safe.trchicuong.id.vn as Gambling or Adult even with ALL 8 categories enabled', () => {
    expect(trustedDomains).not.toContain('trchicuong.id.vn');
    expect(trustedDomains).not.toContain('safe.trchicuong.id.vn');

    const landingI18nPath = path.join(root, 'landing/src/i18n.ts');
    if (fs.existsSync(landingI18nPath)) {
      const landingCopy = fs.readFileSync(landingI18nPath, 'utf8');
      expect(landingCopy).toContain('c.a.s.i.n.o');
    }

    const landingSnapshot = makeSnap({
      url: 'https://safe.trchicuong.id.vn/',
      title: 'GuardNet — Lướt web an toàn và riêng tư mỗi ngày',
      primaryHeading: 'BẠN CÓ ĐANG LƯỚT MẠNG AN TOÀN?',
      metaDescription:
        'GuardNet tự động ngăn các trang giả mạo ngân hàng, bẫy đánh cắp mật khẩu, tệp tải xuống nguy hiểm và nội dung không phù hợp ngay trên trình duyệt — hoàn toàn miễn phí và riêng tư.',
      visibleText:
        'Lọc 8 nhóm nội dung gia đình & từ khóa riêng. Bộ lọc hiểu cả tiếng Việt có dấu, không dấu và kiểu viết tách chữ lách luật (như c.a.s.i.n.o). Nội dung người lớn (18+), Cờ bạc & Cá cược, Mạng xã hội, Trò chơi điện tử, Video & Xem phim, Mua sắm trực tuyến, Bạo lực cực đoan, Ma túy & Chất cấm. Tự động tránh chặn nhầm khi từ khóa xuất hiện trên các trang tin tức, học tập chính thống. Tiện ích mã nguồn mở miễn phí.',
      brandCues: ['GuardNet'],
      deadLinkRatio: 0,
    });

    const catCtx: EvalContext = {
      ...baseCtx,
      accessControl: {
        ...baseCtx.accessControl,
        blockedCategories: allCatIds,
      },
    };

    const res = engine.evaluatePhase2(landingSnapshot, catCtx);
    expect(res.verdict).toBe('safe');
    expect(res.signals.some((s) => s.id.startsWith('policy.category.'))).toBe(false);
  });

  it('does not flag behance.net as binance typosquatting even without reputation filter', () => {
    expect(analyzeTyposquatting('behance.net', brands)).toEqual([]);
    const res = engineNoReputation.evaluatePhase1('https://www.behance.net/', baseCtx);
    expect(res?.verdict).toBe('safe');
    expect(res?.riskScore).toBe(0);
  });

  it('does not flag multi-brand icon galleries (uxwing.com) or legitimate stores (memoryzone.com.vn, tncstore.vn) or forums (flarum.site)', () => {
    const uxwingSnap = makeSnap({
      url: 'https://uxwing.com/',
      title: 'UXWing - Free SVG Icons & PNG Icons for Commercial Use',
      primaryHeading: 'Free SVG & PNG Icons',
      visibleText:
        'Download free vector icons: Google icon, Facebook icon, PayPal icon, Apple icon, Microsoft icon.',
      forms: [
        {
          actionUrl: 'https://uxwing.com/login',
          hasPasswordInput: true,
          hasHiddenCredentialInput: false,
          sensitiveFieldCount: 1,
          inputCount: 2,
          isVisible: false,
        },
      ],
      brandCues: ['UXWing', 'Google icon', 'Facebook icon', 'PayPal icon', 'Apple icon'],
      formBrandCues: [],
    });
    expect(analyzeBrandMismatch('uxwing.com', uxwingSnap, brands)).toEqual([]);
    expect(engine.evaluatePhase2(uxwingSnap, baseCtx).verdict).toBe('safe');

    const memoryzoneSnap = makeSnap({
      url: 'https://memoryzone.com.vn/laptop-asus',
      title: 'MemoryZone - Laptop, PC Gaming, SSD chính hãng giá rẻ',
      primaryHeading: 'Laptop & Linh Kiện Chính Hãng',
      visibleText:
        'Thanh toán qua VNPAY, MoMo, ZaloPay. Theo dõi Facebook, TikTok. Thêm vào giỏ hàng, mua ngay trả góp 0%.',
      forms: [
        {
          actionUrl: 'https://memoryzone.com.vn/account/login',
          hasPasswordInput: true,
          hasHiddenCredentialInput: false,
          sensitiveFieldCount: 1,
          inputCount: 2,
          isVisible: false,
        },
      ],
      brandCues: ['MemoryZone', 'VNPAY', 'MoMo', 'Facebook', 'TikTok'],
      formBrandCues: ['Đăng nhập tài khoản'],
      hasFullscreenCredentialOverlay: false,
    });
    expect(engine.evaluatePhase2(memoryzoneSnap, baseCtx).verdict).toBe('safe');

    const tncstoreSnap = makeSnap({
      url: 'https://www.tncstore.vn/checkout',
      title: 'TNC Store - Hi-End PC & Gaming Gear',
      primaryHeading: 'Thông tin giao hàng',
      forms: [
        {
          actionUrl: 'https://www.tncstore.vn/account/login',
          hasPasswordInput: true,
          hasHiddenCredentialInput: false,
          sensitiveFieldCount: 1,
          inputCount: 2,
          isVisible: false,
        },
      ],
      brandCues: ['TNC Store'],
      formBrandCues: [],
    });
    expect(engine.evaluatePhase2(tncstoreSnap, baseCtx).verdict).toBe('safe');

    const flarumSnap = makeSnap({
      url: 'https://community.flarum.site/',
      title: 'Flarum Community Forum',
      primaryHeading: 'Welcome to Flarum',
      visibleText: 'Discussions, extensions, and community support.',
      forms: [
        {
          actionUrl: 'https://community.flarum.site/login',
          hasPasswordInput: true,
          hasHiddenCredentialInput: false,
          sensitiveFieldCount: 1,
          inputCount: 2,
          isVisible: true,
        },
      ],
      hasFullscreenCredentialOverlay: true,
      brandCues: ['Flarum Community'],
      formBrandCues: ['Sign In'],
    });
    expect(engine.evaluatePhase2(flarumSnap, baseCtx).verdict).toBe('safe');
  });

  it('does not block unrelated sites whose footer mentions socialMedia platforms', () => {
    const blogWithSocialFooter = makeSnap({
      url: 'https://viet-tech-notes.org/about',
      title: 'About Our Engineering Team',
      primaryHeading: 'Engineering Blog',
      visibleText: 'Follow us on Facebook, Instagram, TikTok, and Reddit for release updates.',
    });

    const res = engine.evaluatePhase2(blogWithSocialFooter, {
      ...baseCtx,
      accessControl: {
        ...baseCtx.accessControl,
        blockedCategories: ['socialMedia', 'shopping', 'streaming', 'gaming'],
      },
    });
    expect(res.verdict).toBe('safe');
  });

  it('still catches real phishing, typosquatting, and gambling across balanced/family/strict profiles', () => {
    expect(analyzeTyposquatting('paypa1.com', brands).length).toBeGreaterThan(0);
    expect(analyzeTyposquatting('binanec.com', brands).length).toBeGreaterThan(0);
    expect(analyzeTyposquatting('xn--pple-43d.com', brands).length).toBeGreaterThan(0);

    const realPhish = makeSnap({
      url: 'https://vcb-secure-verify.xyz/login',
      title: 'Vietcombank VCB Digibank - Xac nhan tai khoan',
      primaryHeading: 'Vietcombank Digibank',
      visibleText: 'Tai khoan bi tam khoa. Nhap mat khau ngan hang va ma OTP trong 24 gio.',
      forms: [
        {
          actionUrl: 'https://steal-otp.xyz/collect',
          hasPasswordInput: true,
          hasHiddenCredentialInput: false,
          sensitiveFieldCount: 2,
          inputCount: 3,
          isVisible: true,
        },
      ],
      brandCues: ['Vietcombank Digibank'],
      formBrandCues: ['Vietcombank Digibank'],
    });

    for (const profile of ['balanced', 'family', 'strict'] as const) {
      const res = engine.evaluatePhase2(realPhish, { ...baseCtx, profile });
      expect(res.verdict).toBe('danger');
      expect(res.riskScore).toBeGreaterThanOrEqual(70);
    }
  });

  it('builds exfil_sinks.json DNR ruleset without touching telegram/discord self-origins and deduplicates activity logs', () => {
    const exfilRules = readJson<
      Array<{
        priority: number;
        condition: {
          urlFilter?: string;
          requestDomains?: string[];
          excludedInitiatorDomains?: string[];
        };
      }>
    >('public/rulesets/exfil_sinks.json');
    expect(exfilRules.some((r) => r.condition.urlFilter === '||api.telegram.org/bot')).toBe(true);
    expect(
      exfilRules.some(
        (r) =>
          r.condition.urlFilter === '||discord.com/api/webhooks/' &&
          r.condition.excludedInitiatorDomains?.includes('discord.com'),
      ),
    ).toBe(true);

    const first = mergeActivityLogEntry([], {
      timestamp: 100_000,
      etldPlusOne: 'evil.xyz',
      verdict: 'danger',
      riskScore: 70,
      topSignalKey: 'signal.dom.brandMismatch',
    });
    expect(first.deduplicated).toBe(false);
    expect(first.log).toHaveLength(1);

    const second = mergeActivityLogEntry(first.log, {
      timestamp: 150_000,
      etldPlusOne: 'evil.xyz',
      verdict: 'danger',
      riskScore: 85,
      topSignalKey: 'signal.dom.brandMismatch',
    });
    expect(second.deduplicated).toBe(true);
    expect(second.log).toHaveLength(1);
    expect(second.log[0]?.riskScore).toBe(85);
    expect(second.log[0]?.timestamp).toBe(150_000);
  });

  it('suppresses false brand mismatch on commercial/editorial titles and OAuth callback redirects while keeping attack detection', () => {
    const storeArticleSnap = makeSnap({
      url: 'https://laptop-review-store.vn/macbook-pro',
      title: 'Đánh giá MacBook Pro Apple chính hãng giá rẻ 2026',
      primaryHeading: 'So sánh MacBook Pro Apple chính hãng',
      visibleText: 'Hướng dẫn chọn mua laptop chính hãng giá rẻ, trả góp 0%.',
      forms: [
        {
          actionUrl: 'https://laptop-review-store.vn/login',
          hasPasswordInput: true,
          hasHiddenCredentialInput: false,
          sensitiveFieldCount: 1,
          inputCount: 2,
          isVisible: true,
        },
      ],
      brandCues: ['Apple', 'Laptop Review Store'],
      formBrandCues: ['Đăng nhập thành viên'],
    });
    expect(analyzeBrandMismatch('laptop-review-store.vn', storeArticleSnap, brands)).toEqual([]);
    expect(engine.evaluatePhase2(storeArticleSnap, baseCtx).verdict).toBe('safe');

    // Legitimate OAuth callback redirect is spared, while external unknown redirect is flagged
    const oauthSignals = analyzeUrlStructure(
      'https://app.example.com/oauth2/callback?redirect=https%3A%2F%2Faccounts.google.com%2Fo%2Foauth2',
      tldRisk,
      false,
    );
    expect(oauthSignals.some((s) => s.id === 'url.open_redirect_trap')).toBe(false);

    const trapSignals = analyzeUrlStructure(
      'https://login.example.com/gate?next=https%3A%2F%2Fsteal-token.xyz%2Fcollect',
      tldRisk,
      false,
    );
    expect(trapSignals.some((s) => s.id === 'url.open_redirect_trap')).toBe(true);
  });

  it('compiles real Vietnamese + Global threat feeds into public/data/bloom-v1.bin without false-flagging safe.trchicuong.id.vn', () => {
    const sources = readJson<Array<{ id: string; region: string; enabled: boolean }>>(
      'data/rulesets/threat-feed-sources.json',
    );
    expect(sources.some((s) => s.enabled && s.region === 'vn')).toBe(true);
    expect(sources.some((s) => s.enabled && s.region === 'global')).toBe(true);

    const meta = readJson<{
      entryCount: number;
      sources: string[];
      regionCounts?: { vn: number; global: number };
    }>('public/data/threat-feed-meta.json');
    expect(meta.entryCount).toBeGreaterThan(10_000);
    expect((meta.regionCounts?.vn ?? 0) > 0).toBe(true);
    expect(engine.isKnownThreatUrl('https://safe.trchicuong.id.vn/')).toBe(false);
  });
});
