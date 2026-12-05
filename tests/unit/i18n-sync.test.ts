import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { en, getDictionary, vi } from '../../src/ui/i18n/dictionaries';
import {
  formatActivitySignal,
  SIGNAL_MESSAGES_EN,
  SIGNAL_MESSAGES_VI,
} from '../../src/ui/i18n/signal-messages';

function collectLeafEntries(
  obj: unknown,
  prefix = '',
): Array<{ path: string; value: string | readonly string[] }> {
  if (typeof obj === 'string') {
    return [{ path: prefix, value: obj }];
  }
  if (Array.isArray(obj)) {
    return [{ path: prefix, value: obj as string[] }];
  }
  if (obj && typeof obj === 'object') {
    const out: Array<{ path: string; value: string | readonly string[] }> = [];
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
      } else {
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
});
