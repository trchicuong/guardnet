import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { analyzeBrandMismatch } from '../../src/core/detectors/brand-mismatch';
import { ContentScanner } from '../../src/core/detectors/content-scanner';
import { analyzeFormsAndDom } from '../../src/core/detectors/form-guard';
import { analyzeHomograph, decodeHostnameIdn } from '../../src/core/detectors/homograph';
import {
  evaluatePolicyGate,
  extractEtldPlusOne,
  matchesDomain,
} from '../../src/core/detectors/policy-gate';
import { analyzeTyposquatting } from '../../src/core/detectors/typosquatting';
import { analyzeUrlStructure } from '../../src/core/detectors/url-analyzer';
import type { BrandRule, CategoryRule, PageSnapshot } from '../../src/core/engine/types';

const root = path.resolve(__dirname, '../..');
const brands = JSON.parse(
  fs.readFileSync(path.join(root, 'data/rulesets/brands.json'), 'utf8'),
) as BrandRule[];
const categories = JSON.parse(
  fs.readFileSync(path.join(root, 'data/rulesets/categories.json'), 'utf8'),
) as CategoryRule[];
const trustedDomains = new Set<string>(
  JSON.parse(
    fs.readFileSync(path.join(root, 'data/rulesets/trusted-domains.json'), 'utf8'),
  ) as string[],
);
const tldRisk = JSON.parse(
  fs.readFileSync(path.join(root, 'data/rulesets/tld-risk.json'), 'utf8'),
) as Record<string, number>;
const patternsJson = JSON.parse(
  fs.readFileSync(path.join(root, 'data/rulesets/threat-patterns.json'), 'utf8'),
) as Record<string, Array<{ pattern: string; weight: number }>>;

describe('Core Security Detectors & Bypass Regression Suite', () => {
  it('blocks all substring and prefix whitelist bypass attacks', () => {
    const attackDomains = [
      'https://paypal.com.evil.tk/login',
      'https://google.com-login.xyz/auth',
      'https://google.phishing.tk/',
      'https://facebook.com.attacker.net/verify',
      'https://notgoogle.com/',
    ];

    for (const url of attackDomains) {
      const gate = evaluatePolicyGate(
        url,
        {
          whitelist: ['paypal.com', 'google.com', 'facebook.com'],
          blacklist: [],
          blockedKeywords: [],
          blockedCategories: [],
        },
        {},
        categories,
        trustedDomains,
      );
      expect(gate.action).toBe('evaluate');
    }

    // Legitimate subdomains ARE allowed
    expect(matchesDomain('accounts.google.com', 'google.com')).toBe(true);
    expect(matchesDomain('vcbdigibank.vietcombank.com.vn', 'vietcombank.com.vn')).toBe(true);
    expect(extractEtldPlusOne('https://vcbdigibank.vietcombank.com.vn/').etldPlusOne).toBe(
      'vietcombank.com.vn',
    );
  });

  it('detects Cyrillic/Punycode homograph attacks (аpple.com / xn--pple-43d.com)', () => {
    expect(decodeHostnameIdn('xn--pple-43d.com')).toBe('аpple.com');
    const signals = analyzeHomograph('xn--pple-43d.com');
    expect(
      signals.some((s) => s.id === 'url.homograph.confusable_script' && s.severity === 'critical'),
    ).toBe(true);
  });

  it('detects typosquatting for Global and Vietnamese brands without false positives on official domains', () => {
    expect(analyzeTyposquatting('paypa1.com', brands).length).toBeGreaterThan(0);
    expect(analyzeTyposquatting('vietc0mbank-login.xyz', brands).length).toBeGreaterThan(0);
    expect(analyzeTyposquatting('g00gle-verify.tk', brands).length).toBeGreaterThan(0);

    // Official domains must never trigger typosquatting
    expect(analyzeTyposquatting('paypal.com', brands)).toEqual([]);
    expect(analyzeTyposquatting('vcbdigibank.vietcombank.com.vn', brands)).toEqual([]);
  });

  it('detects Brand-Domain Mismatch for Vietcombank and PayPal on unofficial domains', () => {
    const vcbPhish: PageSnapshot = {
      url: 'https://unknown-login.site/vcb',
      hostname: 'unknown-login.site',
      protocol: 'https:',
      title: 'Vietcombank VCB Digibank - Xac nhan tai khoan',
      visibleText: 'Nhap mat khau ngan hang va ma OTP de dong bo tai khoan',
      forms: [
        {
          actionUrl: 'https://steal-data.xyz/collect',
          hasPasswordInput: true,
          hasHiddenCredentialInput: false,
          sensitiveFieldCount: 1,
          inputCount: 3,
        },
      ],
      hiddenExternalIframeCount: 0,
      externalLinkRatio: 0.5,
      mixedContentCount: 0,
      brandCues: ['Vietcombank Digibank'],
      metaRefreshDelaySec: null,
    };

    const mismatch = analyzeBrandMismatch('unknown-login.site', vcbPhish, brands);
    expect(mismatch).toHaveLength(1);
    expect(mismatch[0]!.severity).toBe('critical');
    expect(mismatch[0]!.weight).toBe(70);

    // Official domain must not trigger brand mismatch
    expect(analyzeBrandMismatch('vcbdigibank.vietcombank.com.vn', vcbPhish, brands)).toEqual([]);
  });

  it('detects cross-origin HTTP password forms and risky URLs', () => {
    const snapshot: PageSnapshot = {
      url: 'http://192.168.1.50/login',
      hostname: '192.168.1.50',
      protocol: 'http:',
      title: 'Login',
      visibleText: 'Sign in',
      forms: [
        {
          actionUrl: 'https://evil-collector.tk/post',
          hasPasswordInput: true,
          hasHiddenCredentialInput: true,
          sensitiveFieldCount: 3,
          inputCount: 4,
        },
      ],
      hiddenExternalIframeCount: 1,
      externalLinkRatio: 0.8,
      mixedContentCount: 0,
      brandCues: [],
      metaRefreshDelaySec: 0,
    };

    const urlSignals = analyzeUrlStructure(snapshot.url, tldRisk, true);
    expect(urlSignals.some((s) => s.id === 'url.ip_host')).toBe(true);
    expect(urlSignals.some((s) => s.id === 'url.insecure_http' && s.weight === 30)).toBe(true);

    const domSignals = analyzeFormsAndDom('192.168.1.50', snapshot);
    expect(domSignals.some((s) => s.id === 'dom.cross_origin_form')).toBe(true);
    expect(domSignals.some((s) => s.id === 'dom.hidden_credential_form')).toBe(true);
    expect(domSignals.some((s) => s.id === 'dom.hidden_external_iframe')).toBe(true);
    expect(domSignals.some((s) => s.id === 'dom.instant_meta_refresh')).toBe(true);
  });

  it('scans obfuscated Vietnamese and English threat patterns cleanly', () => {
    const entries = Object.entries(patternsJson).flatMap(([tag, items]) =>
      items.map((item) => ({ pattern: item.pattern, tag, weight: item.weight })),
    );
    const scanner = new ContentScanner(entries);
    const res = scanner.scan(
      'T@i kh0@n bi t@m kh0@ trong 24 gio. Nhap ma OTP de xac minh ngay!',
      'Thong bao khan',
    );
    expect(res.signals.length).toBeGreaterThan(0);
    expect(res.matchedPatterns).toContain('nhap ma otp');
    expect(res.matchedPatterns).toContain('xac minh ngay');
  });
});
