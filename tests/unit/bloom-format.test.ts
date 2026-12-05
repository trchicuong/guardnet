import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  BloomFilterReader,
  BloomFilterWriter,
  canonicalizeThreatKey,
  GNBF_MAGIC,
} from '@/core/detectors/bloom-format';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');

describe('GNBF Bloom Filter Format & Threat Rulesets', () => {
  it('canonicalizes domains and URLs consistently', () => {
    expect(canonicalizeThreatKey('HTTPS://Evil-Site.TK/login/?id=1#top')).toBe(
      'evil-site.tk/login',
    );
    expect(canonicalizeThreatKey('https://evil-site.tk/')).toBe('evil-site.tk');
    expect(canonicalizeThreatKey('  SUB.EVIL.COM  ')).toBe('sub.evil.com');
    expect(canonicalizeThreatKey('')).toBeNull();
  });

  it('achieves 0% false negatives and <0.05% false positive rate on 10,000 clean domains', () => {
    const inserted: string[] = [];
    for (let i = 0; i < 2000; i++) {
      inserted.push(`phish-domain-${i}.tk`);
      inserted.push(`scam-host-${i}.xyz/verify`);
    }

    const writer = new BloomFilterWriter(inserted.length, 0.0001);
    for (const item of inserted) {
      writer.add(item);
    }

    const buffer = writer.serialize();
    expect(String.fromCharCode(...buffer.slice(0, 4))).toBe(GNBF_MAGIC);

    const reader = BloomFilterReader.fromBuffer(buffer);
    for (const item of inserted) {
      expect(reader.has(item)).toBe(true);
    }

    let falsePositives = 0;
    const cleanCount = 10_000;
    for (let i = 0; i < cleanCount; i++) {
      if (reader.has(`clean-legitimate-org-${i}.com`)) {
        falsePositives++;
      }
    }
    const fpr = falsePositives / cleanCount;
    expect(fpr).toBeLessThan(0.0005);
  });

  it('rejects malformed or truncated GNBF buffers', () => {
    expect(() => BloomFilterReader.fromBuffer(new Uint8Array(4))).toThrow(/too short/i);

    const badMagic = new Uint8Array(32);
    badMagic.set([0x42, 0x41, 0x44, 0x21], 0);
    expect(() => BloomFilterReader.fromBuffer(badMagic)).toThrow(/magic/i);

    const writer = new BloomFilterWriter(200, 0.001);
    writer.add('bad.tk');
    const valid = writer.serialize();
    const truncated = valid.slice(0, valid.length - 5);
    expect(() => BloomFilterReader.fromBuffer(truncated)).toThrow(/truncated/i);
  });

  it('blocks polyfill.io in compiled malware_miners DNR ruleset and preserves all 8 categories', () => {
    const malwareRulesPath = path.join(ROOT_DIR, 'public', 'rulesets', 'malware_miners.json');
    expect(fs.existsSync(malwareRulesPath)).toBe(true);
    const rules = JSON.parse(fs.readFileSync(malwareRulesPath, 'utf8')) as Array<{
      condition: { requestDomains?: string[] };
    }>;
    const allDomains = rules.flatMap((r) => r.condition.requestDomains ?? []);
    expect(allDomains).toContain('polyfill.io');
    expect(allDomains).toContain('cdn.polyfill.io');

    const categoriesPath = path.join(ROOT_DIR, 'data', 'rulesets', 'categories.json');
    const categories = JSON.parse(fs.readFileSync(categoriesPath, 'utf8')) as Array<{ id: string }>;
    expect(categories.map((c) => c.id)).toEqual([
      'adult',
      'gambling',
      'socialMedia',
      'gaming',
      'streaming',
      'shopping',
      'violence',
      'drugs',
    ]);
  });
});
