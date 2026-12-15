import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import {
  buildReleaseArchiveName,
  getSafeNewTabUrl,
  isExtensionProtocol,
  isInternalBrowserUrl,
} from '../../src/platform/browser-env';
import { isThreatFeedUpToDate } from '../../src/platform/feed-sync';
import {
  buildExportBundle,
  createDefaultConfig,
  ExportBundleSchema,
  GitHubReleaseSchema,
  isAllowedRemoteUrl,
  StoredConfigSchema,
  ThreatFeedManifestSchema,
  UpdateManifestSchema,
} from '../../src/platform/schemas';
import { compareSemver, parseSha256Sums } from '../../src/platform/updater';

describe('Platform Schemas, Export Safety & GitHub Releases Pinning', () => {
  it('strips pinAuth and internal runtime state from exported config bundles', () => {
    const cfg = createDefaultConfig('2.0.0');
    cfg.pinAuth.enabled = true;
    cfg.pinAuth.hash = 'secret-hash';
    cfg.pinAuth.salt = 'secret-salt';
    cfg.accessControl.whitelist = ['example.com'];

    const bundle = buildExportBundle(cfg);
    expect('pinAuth' in bundle).toBe(false);
    expect('stats' in bundle).toBe(false);
    expect(bundle.accessControl.whitelist).toEqual(['example.com']);

    const parsed = v.safeParse(ExportBundleSchema, bundle);
    expect(parsed.success).toBe(true);
  });

  it('rejects malformed import bundles', () => {
    const bad = v.safeParse(ExportBundleSchema, { schemaVersion: 1, settings: {} });
    expect(bad.success).toBe(false);
  });

  it('pins update and threat feed URLs strictly to trchicuong/guardnet GitHub Releases', () => {
    expect(
      isAllowedRemoteUrl(
        'https://github.com/trchicuong/guardnet/releases/download/v2.0.1/GuardNet-v2.0.1.zip',
      ),
    ).toBe(true);
    expect(
      isAllowedRemoteUrl(
        'https://github.com/trchicuong/guardnet/releases/download/threat-feed-latest/bloom-v1.bin',
      ),
    ).toBe(true);
    expect(
      isAllowedRemoteUrl(
        'https://objects.githubusercontent.com/github-production-release-asset-123/asset',
      ),
    ).toBe(true);
    expect(
      isAllowedRemoteUrl(
        'http://github.com/trchicuong/guardnet/releases/download/v2.0.1/GuardNet-v2.0.1.zip',
      ),
    ).toBe(false);
    expect(
      isAllowedRemoteUrl(
        'https://github.com/attacker/guardnet/releases/download/v2.0.1/GuardNet-v2.0.1.zip',
      ),
    ).toBe(false);
    expect(
      isAllowedRemoteUrl('https://github.com.evil.com/trchicuong/guardnet/releases/download/x.zip'),
    ).toBe(false);

    const validUpdate = v.safeParse(UpdateManifestSchema, {
      latestVersion: '2.0.1',
      downloadUrl:
        'https://github.com/trchicuong/guardnet/releases/download/v2.0.1/GuardNet-v2.0.1.zip',
      sha256: 'a'.repeat(64),
    });
    expect(validUpdate.success).toBe(true);

    const badOriginUpdate = v.safeParse(UpdateManifestSchema, {
      latestVersion: '2.0.1',
      downloadUrl: 'https://attacker.tk/GuardNet-v2.0.1.zip',
      sha256: 'a'.repeat(64),
    });
    expect(badOriginUpdate.success).toBe(false);

    const badShaFeed = v.safeParse(ThreatFeedManifestSchema, {
      version: '2026.12.05',
      generatedAt: '2026-12-05T00:00:00Z',
      entryCount: 100,
      bitSize: 1000,
      hashCount: 7,
      bloomUrl:
        'https://github.com/trchicuong/guardnet/releases/download/threat-feed-latest/bloom-v1.bin',
      sha256: 'not-hex',
      sources: ['urlhaus'],
    });
    expect(badShaFeed.success).toBe(false);

    const validRelease = v.safeParse(GitHubReleaseSchema, {
      tag_name: 'v2.0.1',
      body: 'Release notes',
      assets: [
        {
          name: 'GuardNet-v2.0.1.zip',
          browser_download_url:
            'https://github.com/trchicuong/guardnet/releases/download/v2.0.1/GuardNet-v2.0.1.zip',
          size: 360000,
        },
      ],
    });
    expect(validRelease.success).toBe(true);
  });

  it('compares semantic versions and parses SHA256SUMS.txt accurately', () => {
    expect(compareSemver('2.0.1', '2.0.0')).toBe(1);
    expect(compareSemver('2.0.0', '2.0.0')).toBe(0);
    expect(compareSemver('1.9.9', '2.0.0')).toBe(-1);
    expect(compareSemver('v2.1.0', '2.0.9')).toBe(1);

    const digest = 'f'.repeat(64);
    expect(parseSha256Sums(`${digest}  GuardNet-v2.0.1.zip\n`, 'GuardNet-v2.0.1.zip')).toBe(digest);
    expect(parseSha256Sums('invalid', 'GuardNet-v2.0.1.zip')).toBeNull();
  });

  it('requires both version and sha256 match to treat cached threat feed as up to date', () => {
    const manifest = { version: '2026.12.05', sha256: 'a'.repeat(64) };

    expect(isThreatFeedUpToDate(null, manifest)).toBe(false);
    expect(isThreatFeedUpToDate({ version: '2026.12.05', sha256: 'A'.repeat(64) }, manifest)).toBe(
      true,
    );
    expect(isThreatFeedUpToDate({ version: '2026.12.05', sha256: 'b'.repeat(64) }, manifest)).toBe(
      false,
    );
    expect(isThreatFeedUpToDate({ version: '2026.12.04', sha256: 'a'.repeat(64) }, manifest)).toBe(
      false,
    );
  });

  it('migrates v2.2.0 StoredConfig without settings.profile cleanly to balanced default', () => {
    const legacy = createDefaultConfig('2.2.0');
    const withoutProfile = structuredClone(legacy) as unknown as Record<string, unknown>;
    delete (withoutProfile.settings as Record<string, unknown>).profile;
    delete (withoutProfile.settings as Record<string, unknown>).applyFamilyCategories;
    delete (withoutProfile.feedState as Record<string, unknown>).sources;

    const parsed = v.safeParse(StoredConfigSchema, withoutProfile);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.output.settings.profile).toBe('balanced');
      expect(parsed.output.settings.applyFamilyCategories).toBe(true);
      expect(parsed.output.feedState.sources).toEqual([]);
    }
  });

  it('validates multi-platform update manifests and cross-browser helpers', () => {
    const validMultiPlatform = v.safeParse(UpdateManifestSchema, {
      latestVersion: '2.3.0',
      downloadUrl:
        'https://github.com/trchicuong/guardnet/releases/download/v2.3.0/GuardNet-v2.3.0.zip',
      sha256: 'a'.repeat(64),
      platforms: {
        chrome: {
          downloadUrl:
            'https://github.com/trchicuong/guardnet/releases/download/v2.3.0/GuardNet-v2.3.0.zip',
          sha256: 'a'.repeat(64),
        },
        firefox: {
          downloadUrl:
            'https://github.com/trchicuong/guardnet/releases/download/v2.3.0/GuardNet-firefox-v2.3.0.zip',
          sha256: 'b'.repeat(64),
        },
      },
    });
    expect(validMultiPlatform.success).toBe(true);

    const untrustedFirefoxUrl = v.safeParse(UpdateManifestSchema, {
      latestVersion: '2.3.0',
      downloadUrl:
        'https://github.com/trchicuong/guardnet/releases/download/v2.3.0/GuardNet-v2.3.0.zip',
      sha256: 'a'.repeat(64),
      platforms: {
        firefox: {
          downloadUrl: 'https://evil.example/GuardNet-firefox-v2.3.0.zip',
          sha256: 'b'.repeat(64),
        },
      },
    });
    expect(untrustedFirefoxUrl.success).toBe(false);

    const chromeSum = 'a'.repeat(64);
    const firefoxSum = 'b'.repeat(64);
    const sums = `${chromeSum}  GuardNet-v2.3.0.zip\n${firefoxSum}  GuardNet-firefox-v2.3.0.zip\n`;
    expect(parseSha256Sums(sums, 'GuardNet-v2.3.0.zip')).toBe(chromeSum);
    expect(parseSha256Sums(sums, 'GuardNet-firefox-v2.3.0.zip')).toBe(firefoxSum);

    expect(buildReleaseArchiveName('2.3.0', 'chrome')).toBe('GuardNet-v2.3.0.zip');
    expect(buildReleaseArchiveName('v2.3.0', 'firefox')).toBe('GuardNet-firefox-v2.3.0.zip');
    expect(getSafeNewTabUrl('chrome')).toBe('chrome://newtab');
    expect(getSafeNewTabUrl('firefox')).toBe('about:blank');
    expect(isExtensionProtocol('chrome-extension:')).toBe(true);
    expect(isExtensionProtocol('moz-extension:')).toBe(true);
    expect(isExtensionProtocol('https:')).toBe(false);
    expect(isInternalBrowserUrl('moz-extension://uuid/popup.html')).toBe(true);
    expect(isInternalBrowserUrl('about:addons')).toBe(true);
    expect(isInternalBrowserUrl('https://example.com')).toBe(false);
  });
});
