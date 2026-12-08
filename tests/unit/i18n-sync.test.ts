import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { ThreatSignal } from '../../src/core/engine/types';
import { en, getDictionary, vi } from '../../src/ui/i18n/dictionaries';
import {
  formatActivitySignal,
  formatSignalEvidence,
  formatSignalMessage,
  SIGNAL_MESSAGES_EN,
  SIGNAL_MESSAGES_VI,
} from '../../src/ui/i18n/signal-messages';

type LeafValue = string | readonly string[] | number | boolean;

function collectLeafEntries(obj: unknown, prefix = ''): Array<{ path: string; value: LeafValue }> {
  if (typeof obj === 'string' || typeof obj === 'number' || typeof obj === 'boolean') {
    return [{ path: prefix, value: obj }];
  }
  if (Array.isArray(obj)) {
    if (obj.every((item) => typeof item === 'string')) {
      return [{ path: prefix, value: obj as string[] }];
    }
    const out: Array<{ path: string; value: LeafValue }> = [];
    obj.forEach((item, idx) => {
      out.push(...collectLeafEntries(item, `${prefix}[${idx}]`));
    });
    return out;
  }
  if (obj && typeof obj === 'object') {
    const out: Array<{ path: string; value: LeafValue }> = [];
    for (const [k, v] of Object.entries(obj)) {
      const next = prefix ? `${prefix}.${k}` : k;
      out.push(...collectLeafEntries(v, next));
    }
    return out;
  }
  return [];
}

function extractPlaceholders(str: string): string[] {
  return Array.from(str.matchAll(/\{([a-zA-Z0-9_]+)\}/g))
    .map((m) => m[1]!)
    .sort();
}

const UNACCENTED_VIETNAMESE_TYPOS_RE =
  /\b(Nguy co|Canh bao|Bo qua|Tai khoan|Mat khau|Thong bao|Xac minh|Chinh sach|Bao ve)\b/;

function makeDummySignal(overrides: Partial<ThreatSignal>): ThreatSignal {
  return {
    id: 'test-signal',
    layer: 'policy',
    category: 'policy',
    severity: 'high',
    weight: 30,
    evidence: 'example.com',
    i18nKey: 'signal.policy.categoryBlocked',
    ...overrides,
  };
}

describe('i18n Synchronization & Vietnamese Diacritics Integrity', () => {
  it('keeps EN and VI UI dictionaries structurally identical with non-empty strings', () => {
    const enLeaves = collectLeafEntries(en);
    const viLeaves = collectLeafEntries(vi);

    expect(viLeaves.map((x) => x.path)).toEqual(enLeaves.map((x) => x.path));

    const viMap = new Map(viLeaves.map((x) => [x.path, x.value]));
    for (const item of enLeaves) {
      const viVal = viMap.get(item.path);
      expect(viVal, `Missing VI key: ${item.path}`).toBeDefined();
      if (Array.isArray(item.value)) {
        expect(Array.isArray(viVal), `Expected array at ${item.path}`).toBe(true);
        expect((viVal as readonly string[]).length).toBe(item.value.length);
        for (const step of viVal as readonly string[]) {
          expect(step.trim().length).toBeGreaterThan(0);
        }
      } else if (typeof item.value === 'string') {
        expect(typeof viVal).toBe('string');
        expect((viVal as string).trim().length, `Empty VI string at ${item.path}`).toBeGreaterThan(
          0,
        );
        expect(extractPlaceholders(viVal as string)).toEqual(
          extractPlaceholders(item.value as string),
        );
      }
    }
  });

  it('keeps signal messages synchronized with matching placeholders and clean activity summaries', () => {
    const enKeys = Object.keys(SIGNAL_MESSAGES_EN).sort();
    const viKeys = Object.keys(SIGNAL_MESSAGES_VI).sort();
    expect(viKeys).toEqual(enKeys);

    for (const key of enKeys) {
      const enMsg = SIGNAL_MESSAGES_EN[key]!;
      const viMsg = SIGNAL_MESSAGES_VI[key]!;
      expect(extractPlaceholders(viMsg), `Placeholder mismatch on ${key}`).toEqual(
        extractPlaceholders(enMsg),
      );

      for (const lang of ['en', 'vi'] as const) {
        const summary = formatActivitySignal(key, lang, 'example.com');
        expect(
          summary.trim().length,
          `Empty activity summary for ${key} (${lang})`,
        ).toBeGreaterThan(0);
        expect(
          /\{[a-zA-Z0-9_]+\}/.test(summary),
          `Leftover placeholder in activity summary for ${key} (${lang}): "${summary}"`,
        ).toBe(false);
      }
    }
  });

  it('renders localized category names in signal messages and strips redundant prose evidence', () => {
    const catIds = Object.keys(en.options.blocking.categories) as Array<
      keyof typeof en.options.blocking.categories
    >;
    for (const catId of catIds) {
      const enText = formatSignalMessage('signal.policy.categoryBlocked', 'en', {
        domain: 'example.com',
        category: catId,
      });
      const viText = formatSignalMessage('signal.policy.categoryBlocked', 'vi', {
        domain: 'example.com',
        category: catId,
      });
      expect(enText).toContain(en.options.blocking.categories[catId].name);
      expect(viText).toContain(vi.options.blocking.categories[catId].name);
      expect(viText).not.toContain(`"${catId}"`);
    }

    expect(
      formatSignalEvidence(
        makeDummySignal({ i18nKey: 'signal.policy.categoryBlocked', evidence: 'gambling' }),
        'vi',
      ),
    ).toBeNull();
    expect(
      formatSignalEvidence(
        makeDummySignal({ i18nKey: 'signal.policy.categoryBlocked', evidence: 'k8bet.vip' }),
        'vi',
      ),
    ).toBe('k8bet.vip');
    expect(
      formatSignalEvidence(
        makeDummySignal({
          i18nKey: 'signal.content.scam',
          evidence: '3 scam cue(s)',
        }),
        'vi',
      ),
    ).toBeNull();
    expect(
      formatSignalEvidence(
        makeDummySignal({
          i18nKey: 'signal.dom.faviconBrandMismatch',
          evidence: 'Favicon from vietcombank.com.vn on fake.xyz',
          i18nParams: { brand: 'Vietcombank', domain: 'fake.xyz' },
        }),
        'vi',
      ),
    ).toBe('Vietcombank · fake.xyz');
  });

  it('uses properly accented Vietnamese in the warning banner and has zero unaccented typos in UI sources', () => {
    const viDict = getDictionary('vi');
    expect(viDict.banner.dangerTitle).toBe('GuardNet: Nguy cơ cao');
    expect(viDict.banner.cautionTitle).toBe('GuardNet: Cảnh báo thận trọng');
    expect(viDict.banner.dismiss).toBe('Bỏ qua');
    expect(viDict.verdict.riskScore).toBe('Rủi ro');

    const root = path.resolve(__dirname, '../..');
    const filesToCheck = [
      'src/entrypoints/content.ts',
      'src/ui/i18n/vi.ts',
      'src/ui/i18n/signal-messages.ts',
    ];

    for (const rel of filesToCheck) {
      const text = fs.readFileSync(path.join(root, rel), 'utf8');
      expect(
        UNACCENTED_VIETNAMESE_TYPOS_RE.test(text),
        `Found unaccented Vietnamese text in ${rel}`,
      ).toBe(false);
    }
  });

  it('keeps standalone landing EN and VI copy structurally identical when landing workspace is present', async () => {
    const root = path.resolve(__dirname, '../..');
    const landingI18nPath = path.join(root, 'landing', 'src', 'i18n.ts');
    if (!fs.existsSync(landingI18nPath)) {
      return;
    }

    const landingModule = (await import(
      /* @vite-ignore */ pathToFileURL(landingI18nPath).href
    )) as {
      COPY: { vi: unknown; en: unknown };
    };

    const viLeaves = collectLeafEntries(landingModule.COPY.vi);
    const enLeaves = collectLeafEntries(landingModule.COPY.en);

    expect(enLeaves.map((x) => x.path)).toEqual(viLeaves.map((x) => x.path));

    const enMap = new Map(enLeaves.map((x) => [x.path, x.value]));
    for (const item of viLeaves) {
      const enVal = enMap.get(item.path);
      expect(enVal, `Missing EN landing key: ${item.path}`).toBeDefined();
      if (Array.isArray(item.value)) {
        expect(Array.isArray(enVal), `Expected array at landing ${item.path}`).toBe(true);
        expect((enVal as readonly string[]).length).toBe(item.value.length);
        for (const step of enVal as readonly string[]) {
          expect(step.trim().length).toBeGreaterThan(0);
        }
      } else if (typeof item.value === 'string') {
        expect(typeof enVal).toBe('string');
        expect((item.value as string).trim().length).toBeGreaterThan(0);
        expect((enVal as string).trim().length).toBeGreaterThan(0);
        expect(extractPlaceholders(enVal as string)).toEqual(
          extractPlaceholders(item.value as string),
        );
      } else {
        expect(typeof enVal).toBe(typeof item.value);
      }
    }

    const landingText = fs.readFileSync(landingI18nPath, 'utf8');
    expect(UNACCENTED_VIETNAMESE_TYPOS_RE.test(landingText)).toBe(false);
  });
});
