import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  formatFeedSummaryMarkdown,
  verifyReleaseBundle,
  verifyThreatFeedArtifacts,
} from '../../scripts/verify-release-artifacts';
import { BloomFilterWriter } from '../../src/core/detectors/bloom-format';
import { THREAT_FEED_BLOOM_URL } from '../../src/platform/release-config';

const ROOT_DIR = path.resolve(__dirname, '../..');

describe('Release Artifacts & Threat Feed Verification Gate', () => {
  it('validates the compiled threat feed in public/data and formats release summary markdown', () => {
    const res = verifyThreatFeedArtifacts({
      feedDir: path.join(ROOT_DIR, 'public', 'data'),
    });

    expect(res.manifest.entryCount).toBeGreaterThanOrEqual(100_000);
    expect(res.manifest.regionCounts?.vn ?? 0).toBeGreaterThanOrEqual(1_000);
    expect(res.onlineSourceCount).toBeGreaterThanOrEqual(4);
    expect(res.bloomBytes).toBeGreaterThan(100_000);

    const md = formatFeedSummaryMarkdown(res);
    expect(md).toContain(res.manifest.version);
    expect(md).toContain('Total entries:');
    expect(md).toContain('Vietnam entries:');
    expect(md).toContain(res.manifest.sha256);
  });

  it('rejects degraded threat feeds, SHA-256 mismatches, and safe-domain leaks', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'guardnet-feed-gate-'));
    try {
      const writer = new BloomFilterWriter(1000, 0.0001);
      writer.add('safe.trchicuong.id.vn');
      writer.add('evil-phish.example');
      const bin = writer.serialize();
      const sha256 = crypto.createHash('sha256').update(bin).digest('hex');
      const stats = writer.getStats();

      fs.writeFileSync(path.join(tmpDir, 'bloom-v1.bin'), bin);
      fs.writeFileSync(
        path.join(tmpDir, 'threat-feed.json'),
        JSON.stringify({
          version: '2026.12.08',
          generatedAt: new Date().toISOString(),
          entryCount: stats.itemCount,
          bitSize: stats.bitSize,
          hashCount: stats.hashCount,
          bloomUrl: THREAT_FEED_BLOOM_URL,
          sha256,
          sources: ['supply-chain', 'openphish', 'chongluadao-vn', 'urlhaus', 'cert-pl'],
          regionCounts: { vn: 1, global: 1 },
        }),
      );

      // Fails minimum entry floor first
      expect(() => verifyThreatFeedArtifacts({ feedDir: tmpDir })).toThrow(/entryCount/i);

      // With lowered floors, catches safe-domain leak
      expect(() =>
        verifyThreatFeedArtifacts({
          feedDir: tmpDir,
          minEntries: 1,
          minVnEntries: 1,
          minOnlineSources: 1,
        }),
      ).toThrow(/safe\.trchicuong\.id\.vn/);

      // Corrupted SHA-256 rejects immediately
      const meta = JSON.parse(
        fs.readFileSync(path.join(tmpDir, 'threat-feed.json'), 'utf8'),
      ) as Record<string, unknown>;
      meta.sha256 = '0'.repeat(64);
      fs.writeFileSync(path.join(tmpDir, 'threat-feed.json'), JSON.stringify(meta));
      expect(() => verifyThreatFeedArtifacts({ feedDir: tmpDir })).toThrow(/SHA-256 mismatch/i);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('validates the packed v2.3.0 release bundle and rejects tag or checksum mismatches', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8')) as {
      version: string;
    };
    const releasesDir = path.join(ROOT_DIR, 'releases');
    if (!fs.existsSync(path.join(releasesDir, `GuardNet-v${pkg.version}.zip`))) {
      return;
    }

    const res = verifyReleaseBundle({
      rootDir: ROOT_DIR,
      releasesDir,
      expectedTag: `v${pkg.version}`,
    });
    expect(res.version).toBe(pkg.version);
    expect(res.zipName).toBe(`GuardNet-v${pkg.version}.zip`);
    expect(res.firefoxZipName).toBe(`GuardNet-firefox-v${pkg.version}.zip`);
    expect(res.firefoxZipBytes).toBeGreaterThan(0);
    expect(res.firefoxZipSha256).toMatch(/^[a-f0-9]{64}$/);

    expect(() =>
      verifyReleaseBundle({
        rootDir: ROOT_DIR,
        releasesDir,
        expectedTag: 'v0.0.1',
      }),
    ).toThrow(/does not match package\.json/);

    expect(() =>
      verifyReleaseBundle({
        rootDir: ROOT_DIR,
        releasesDir,
        expectedTag: `v${pkg.version}-rc1`,
      }),
    ).toThrow(/must match vX\.Y\.Z/);
  });
});
