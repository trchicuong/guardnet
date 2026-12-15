import * as v from 'valibot';
import { type BrowserTarget, buildReleaseArchiveName, getBrowserTarget } from './browser-env';
import { sha256Hex } from './feed-sync';
import {
  GITHUB_RELEASES_API_LATEST,
  GITHUB_RELEASES_DOWNLOAD_BASE,
  isAllowedReleaseDownloadUrl,
} from './release-config';
import {
  GitHubReleaseSchema,
  type StoredConfig,
  type UpdateManifest,
  UpdateManifestSchema,
} from './schemas';
import { getConfig, updateConfig } from './storage';

export const MANUAL_UPDATE_COOLDOWN_MS = 60_000;

export function compareSemver(a: string, b: string): number {
  const cleanA = a.replace(/^v/i, '').split('-')[0] ?? '0.0.0';
  const cleanB = b.replace(/^v/i, '').split('-')[0] ?? '0.0.0';
  const pa = cleanA.split('.').map((n) => Number.parseInt(n, 10) || 0);
  const pb = cleanB.split('.').map((n) => Number.parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const na = pa[i] ?? 0;
    const nb = pb[i] ?? 0;
    if (na > nb) return 1;
    if (na < nb) return -1;
  }
  return 0;
}

export function parseSha256Sums(content: string, filename: string): string | null {
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const match = /^([a-f0-9]{64})\s+\*?(.+)$/i.exec(line);
    if (!match) continue;
    const [, digest, target] = match;
    if (target?.trim().split('/').pop() === filename) {
      return digest ?? null;
    }
  }
  return null;
}

async function resolveUpdateManifestFromGitHubRelease(
  target: BrowserTarget = getBrowserTarget(),
): Promise<UpdateManifest> {
  const res = await fetch(GITHUB_RELEASES_API_LATEST, {
    cache: 'no-cache',
    headers: { Accept: 'application/vnd.github+json' },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const rawJson: unknown = await res.json();
  const parsed = v.safeParse(GitHubReleaseSchema, rawJson);
  if (!parsed.success) {
    throw new Error('Invalid GitHub release payload');
  }

  const release = parsed.output;

  // Prefer signed/structured update.json asset if present
  const manifestAsset = release.assets.find((a) => a.name === 'update.json');
  if (manifestAsset && isAllowedReleaseDownloadUrl(manifestAsset.browser_download_url)) {
    const mRes = await fetch(manifestAsset.browser_download_url, { cache: 'no-cache' });
    if (mRes.ok) {
      const mJson: unknown = await mRes.json();
      const mParsed = v.safeParse(UpdateManifestSchema, mJson);
      if (mParsed.success) {
        if (target === 'firefox') {
          const ff = mParsed.output.platforms?.firefox;
          if (ff) {
            return {
              ...mParsed.output,
              downloadUrl: ff.downloadUrl,
              sha256: ff.sha256,
            };
          }
          // Fall through to GitHub release asset scan so Chrome zip is never served to Firefox
        } else {
          const ch = mParsed.output.platforms?.chrome;
          return ch
            ? {
                ...mParsed.output,
                downloadUrl: ch.downloadUrl,
                sha256: ch.sha256,
              }
            : mParsed.output;
        }
      }
    }
  }

  // Fallback: locate platform-specific GuardNet archive + SHA256SUMS.txt asset directly
  const assetPattern =
    target === 'firefox' ? /^GuardNet-firefox-v.+\.zip$/i : /^GuardNet-v.+\.zip$/i;
  const zipAsset = release.assets.find(
    (a) => assetPattern.test(a.name) && isAllowedReleaseDownloadUrl(a.browser_download_url),
  );
  const checksumAsset = release.assets.find(
    (a) => a.name === 'SHA256SUMS.txt' && isAllowedReleaseDownloadUrl(a.browser_download_url),
  );
  if (!zipAsset || !checksumAsset) {
    throw new Error('Release is missing GuardNet archive or SHA256SUMS.txt');
  }

  const sumRes = await fetch(checksumAsset.browser_download_url, { cache: 'no-cache' });
  if (!sumRes.ok) {
    throw new Error(`Checksum fetch HTTP ${sumRes.status}`);
  }
  const sha256 = parseSha256Sums(await sumRes.text(), zipAsset.name);
  if (!sha256) {
    throw new Error(`Missing SHA-256 entry for ${zipAsset.name}`);
  }

  return v.parse(UpdateManifestSchema, {
    latestVersion: release.tag_name.replace(/^v/i, ''),
    downloadUrl: zipAsset.browser_download_url,
    sha256,
    releaseNotes: release.body ?? undefined,
    publishedAt: release.published_at ?? undefined,
  });
}

function toFriendlyUpdateErrorCode(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.startsWith('RATE_LIMITED:')) {
    return raw;
  }
  if (
    raw === 'UPDATE_NOT_PUBLISHED' ||
    raw === 'UPDATE_INTEGRITY_FAILED' ||
    raw === 'UPDATE_OFFLINE' ||
    raw === 'UPDATE_FAILED'
  ) {
    return raw;
  }
  if (raw.includes('HTTP 404') || raw.includes('missing GuardNet archive')) {
    return 'UPDATE_NOT_PUBLISHED';
  }
  if (
    raw.includes('SHA-256') ||
    raw.includes('Rejected downloadUrl') ||
    raw.includes('Blocked download URL')
  ) {
    return 'UPDATE_INTEGRITY_FAILED';
  }
  if (raw.includes('Failed to fetch') || raw.includes('NetworkError')) {
    return 'UPDATE_OFFLINE';
  }
  return 'UPDATE_FAILED';
}

export async function checkForAppUpdate(manual: boolean): Promise<StoredConfig['updateState']> {
  const cfg = await getConfig();
  const now = Date.now();

  if (manual && now - cfg.updateState.lastManualCheckAt < MANUAL_UPDATE_COOLDOWN_MS) {
    const waitSec = Math.ceil(
      (MANUAL_UPDATE_COOLDOWN_MS - (now - cfg.updateState.lastManualCheckAt)) / 1000,
    );
    throw new Error(`RATE_LIMITED:${waitSec}`);
  }

  try {
    const manifest = await resolveUpdateManifestFromGitHubRelease();
    if (!isAllowedReleaseDownloadUrl(manifest.downloadUrl)) {
      throw new Error(`Rejected downloadUrl outside ${GITHUB_RELEASES_DOWNLOAD_BASE}`);
    }

    const currentVersion = chrome.runtime.getManifest().version ?? cfg.updateState.currentVersion;
    const hasUpdate = compareSemver(manifest.latestVersion, currentVersion) > 0;

    const updated = await updateConfig((c) => {
      c.updateState = {
        currentVersion,
        latestVersion: manifest.latestVersion,
        downloadUrl: manifest.downloadUrl,
        sha256: manifest.sha256,
        releaseNotes: manifest.releaseNotes ?? null,
        lastCheckedAt: now,
        lastManualCheckAt: manual ? now : c.updateState.lastManualCheckAt,
        hasUpdate,
      };
      return c;
    });

    if (hasUpdate) {
      try {
        const isVi = cfg.settings.language === 'vi';
        await chrome.notifications.create('guardnet-update', {
          type: 'basic',
          iconUrl: chrome.runtime.getURL('icons/icon128.png'),
          title: isVi ? 'Đã có bản cập nhật GuardNet' : 'GuardNet Update Available',
          message: isVi
            ? `Phiên bản ${manifest.latestVersion} đã sẵn sàng. Hãy vào Cài đặt GuardNet để tải về an toàn.`
            : `Version ${manifest.latestVersion} is ready. Open GuardNet Settings to download it safely.`,
          priority: 1,
        });
      } catch {
        // Notifications may be disabled
      }
    }

    return updated.updateState;
  } catch (err) {
    await updateConfig((c) => {
      c.updateState = {
        ...c.updateState,
        lastCheckedAt: now,
        lastManualCheckAt: manual ? now : c.updateState.lastManualCheckAt,
      };
      return c;
    });
    throw new Error(toFriendlyUpdateErrorCode(err));
  }
}

/**
 * Executed in the Options UI page (where URL.createObjectURL is available).
 * Downloads the zip into memory from GitHub Releases, verifies SHA-256 strictly via Web Crypto,
 * and saves the verified Blob via chrome.downloads.download().
 */
export async function downloadAndVerifyUpdateZip(
  downloadUrl: string,
  expectedSha256: string,
  versionLabel: string,
): Promise<{ sha256: string; downloadId: number }> {
  try {
    if (!isAllowedReleaseDownloadUrl(downloadUrl)) {
      throw new Error(`Blocked download URL outside ${GITHUB_RELEASES_DOWNLOAD_BASE}`);
    }
    if (!/^[a-f0-9]{64}$/i.test(expectedSha256)) {
      throw new Error('Missing or invalid expected SHA-256 checksum');
    }

    const res = await fetch(downloadUrl, { cache: 'no-cache' });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const buffer = await res.arrayBuffer();
    const actualSha = await sha256Hex(buffer);

    if (actualSha.toLowerCase() !== expectedSha256.toLowerCase()) {
      throw new Error('SHA-256 checksum mismatch: downloaded archive aborted');
    }

    const blob = new Blob([buffer], { type: 'application/zip' });
    const blobUrl = URL.createObjectURL(blob);
    const filename = buildReleaseArchiveName(
      versionLabel.replace(/[^a-zA-Z0-9._-]/g, ''),
      getBrowserTarget(),
    );

    try {
      const downloadId = await chrome.downloads.download({
        url: blobUrl,
        filename,
        saveAs: true,
      });
      return { sha256: actualSha, downloadId };
    } finally {
      setTimeout(() => URL.revokeObjectURL(blobUrl), 30_000);
    }
  } catch (err) {
    throw new Error(toFriendlyUpdateErrorCode(err));
  }
}
