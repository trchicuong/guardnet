export const GITHUB_OWNER = 'trchicuong';
export const GITHUB_REPO = 'guardnet';

export const GITHUB_REPO_URL = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}`;
export const GITHUB_RELEASES_PAGE_URL = `${GITHUB_REPO_URL}/releases/latest`;
export const GITHUB_RELEASES_API_LATEST = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;
export const GITHUB_RELEASES_DOWNLOAD_BASE = `${GITHUB_REPO_URL}/releases/download/`;

export const THREAT_FEED_RELEASE_TAG = 'threat-feed-latest';
export const THREAT_FEED_MANIFEST_URL = `${GITHUB_RELEASES_DOWNLOAD_BASE}${THREAT_FEED_RELEASE_TAG}/threat-feed.json`;
export const THREAT_FEED_BLOOM_URL = `${GITHUB_RELEASES_DOWNLOAD_BASE}${THREAT_FEED_RELEASE_TAG}/bloom-v1.bin`;

export function buildReleaseDownloadUrl(versionTag: string, assetName: string): string {
  const cleanTag = versionTag.startsWith('v') ? versionTag : `v${versionTag}`;
  return `${GITHUB_RELEASES_DOWNLOAD_BASE}${cleanTag}/${assetName}`;
}

/**
 * Strictly pins remote release & threat-feed downloads to this repository's GitHub Releases
 * (and GitHub's official release asset CDN hosts after HTTP redirect).
 */
export function isAllowedReleaseDownloadUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;

    if (parsed.origin === 'https://github.com') {
      return parsed.pathname.startsWith(`/${GITHUB_OWNER}/${GITHUB_REPO}/releases/download/`);
    }

    if (
      parsed.origin === 'https://objects.githubusercontent.com' ||
      parsed.origin === 'https://release-assets.githubusercontent.com'
    ) {
      return true;
    }

    return false;
  } catch {
    return false;
  }
}
