export type BrowserTarget = 'chrome' | 'firefox';

const INTERNAL_BROWSER_URL_PREFIXES = [
  'chrome-extension://',
  'moz-extension://',
  'chrome://',
  'about:',
  'edge://',
  'brave://',
] as const;

export function isFirefoxBrowser(): boolean {
  const env = (import.meta as ImportMeta & { env?: { FIREFOX?: boolean; BROWSER?: string } }).env;
  if (env?.FIREFOX === true || env?.BROWSER === 'firefox') {
    return true;
  }
  try {
    return (
      typeof chrome !== 'undefined' &&
      typeof chrome.runtime?.getURL === 'function' &&
      chrome.runtime.getURL('').startsWith('moz-extension://')
    );
  } catch {
    return false;
  }
}

export function getBrowserTarget(): BrowserTarget {
  return isFirefoxBrowser() ? 'firefox' : 'chrome';
}

export function getSafeNewTabUrl(target: BrowserTarget = getBrowserTarget()): string {
  return target === 'firefox' ? 'about:blank' : 'chrome://newtab';
}

export function isExtensionProtocol(protocol: string): boolean {
  return protocol === 'chrome-extension:' || protocol === 'moz-extension:';
}

export function isInternalBrowserUrl(url: string): boolean {
  return INTERNAL_BROWSER_URL_PREFIXES.some((prefix) => url.startsWith(prefix));
}

export function buildReleaseArchiveName(version: string, target: BrowserTarget = 'chrome'): string {
  const clean = version.startsWith('v') ? version.slice(1) : version;
  return target === 'firefox' ? `GuardNet-firefox-v${clean}.zip` : `GuardNet-v${clean}.zip`;
}
