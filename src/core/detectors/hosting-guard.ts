import abusedHostingData from '../../../data/rulesets/abused-hosting.json';
import type { ThreatSignal } from '../engine/types';
import { matchesDomain } from './policy-gate';

export const DEFAULT_ABUSED_HOSTING_PLATFORMS: readonly string[] = abusedHostingData as string[];

function cleanHost(hostname: string): string {
  return hostname
    .trim()
    .toLowerCase()
    .replace(/^\.+|\.+$/g, '');
}

/**
 * Returns the matched shared hosting / PaaS / dynamic DNS platform suffix if hostname resides on one.
 */
export function matchAbusedHostingPlatform(
  hostname: string,
  platforms: readonly string[] = DEFAULT_ABUSED_HOSTING_PLATFORMS,
): string | null {
  const host = cleanHost(hostname);
  if (!host) return null;
  for (const platform of platforms) {
    if (matchesDomain(host, platform)) {
      return platform;
    }
  }
  return null;
}

/**
 * True if hostname is the bare platform root (e.g., "github.io", "pages.dev", "sites.google.com").
 */
export function isAbusedHostingRoot(
  hostname: string,
  platforms: readonly string[] = DEFAULT_ABUSED_HOSTING_PLATFORMS,
): boolean {
  const host = cleanHost(hostname);
  if (!host) return false;
  return platforms.some((p) => p.toLowerCase() === host);
}

/**
 * Flags credential forms or brand impersonation hosted on commonly abused free hosting / tunnel platforms.
 * Benign static portfolios, blogs, and documentation on these platforms receive zero penalty.
 */
export function analyzeAbusedHosting(
  hostname: string,
  hasSensitiveInputs: boolean,
  hasBrandCue: boolean,
  platforms: readonly string[] = DEFAULT_ABUSED_HOSTING_PLATFORMS,
): ThreatSignal[] {
  const platform = matchAbusedHostingPlatform(hostname, platforms);
  if (!platform) return [];

  if (hasSensitiveInputs) {
    return [
      {
        id: 'url.abused_hosting_credential',
        layer: 'url',
        category: 'credential',
        severity: 'high',
        weight: 30,
        evidence: `${hostname} (${platform})`,
        i18nKey: 'signal.url.abusedHostingCredential',
        i18nParams: { platform },
      },
    ];
  }

  if (hasBrandCue) {
    return [
      {
        id: 'url.abused_hosting_brand',
        layer: 'url',
        category: 'phishing',
        severity: 'medium',
        weight: 18,
        evidence: `${hostname} (${platform})`,
        i18nKey: 'signal.url.abusedHostingBrand',
        i18nParams: { platform },
      },
    ];
  }

  return [];
}
