import type { Severity } from '../engine/types';

export const DANGEROUS_DOWNLOAD_EXTENSIONS = new Set([
  'apk',
  'exe',
  'msi',
  'scr',
  'bat',
  'cmd',
  'ps1',
  'vbs',
  'vbe',
  'hta',
  'lnk',
  'iso',
  'img',
  'jar',
  'com',
  'pif',
  'jse',
  'wsf',
]);

export const SCRIPT_OR_LURE_EXTENSIONS = new Set([
  'scr',
  'hta',
  'vbs',
  'vbe',
  'lnk',
  'pif',
  'jse',
  'wsf',
  'bat',
  'cmd',
  'ps1',
]);

export const BENIGN_DOC_EXTENSIONS = new Set([
  'pdf',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'ppt',
  'pptx',
  'txt',
  'jpg',
  'jpeg',
  'png',
  'webp',
  'mp4',
  'mp3',
  'zip',
  'rar',
  'csv',
]);

export interface DownloadRiskInput {
  url: string;
  filename?: string;
  isTrustedOrWhitelisted: boolean;
  isPopularDomain: boolean;
  isBloomHit: boolean;
  isAbusedHosting: boolean;
  tldRiskWeight: number;
  isIp: boolean;
  isLocalhost: boolean;
}

export interface DownloadRiskDecision {
  action: 'allow' | 'warn' | 'pause';
  severity: Severity;
  riskScore: number;
  filename: string;
  domain: string;
  i18nKey: string;
}

function extractFilenameFromUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const segment = parsed.pathname.split('/').pop() ?? '';
    return decodeURIComponent(segment).trim();
  } catch {
    return '';
  }
}

export function isFreshActiveDownload(
  item: {
    state?: string;
    startTime?: string;
    endTime?: string;
    byExtensionId?: string;
  },
  now = Date.now(),
  maxAgeMs = 60_000,
): boolean {
  if (item.state !== 'in_progress') return false;
  if (item.endTime) return false;
  if (item.byExtensionId) return false;
  if (item.startTime) {
    const startMs = Date.parse(item.startTime);
    if (!Number.isFinite(startMs)) return false;
    if (Math.abs(now - startMs) > maxAgeMs) return false;
  }
  return true;
}

export function extractDownloadExtension(filename: string): string {
  const clean = filename.trim().split(/[?#]/)[0] ?? '';
  const base = clean.split(/[/\\]/).pop() ?? '';
  const parts = base.toLowerCase().split('.').filter(Boolean);
  if (parts.length < 2) return '';
  return parts[parts.length - 1] ?? '';
}

export function hasDoubleExtensionMasquerade(filename: string): boolean {
  const clean = filename.trim().split(/[?#]/)[0] ?? '';
  const base = clean.split(/[/\\]/).pop() ?? '';
  const parts = base.toLowerCase().split('.').filter(Boolean);
  if (parts.length < 3) return false;
  const lastExt = parts[parts.length - 1] ?? '';
  const prevExt = parts[parts.length - 2] ?? '';
  return DANGEROUS_DOWNLOAD_EXTENSIONS.has(lastExt) && BENIGN_DOC_EXTENSIONS.has(prevExt);
}

export function evaluateDownloadRisk(input: DownloadRiskInput): DownloadRiskDecision {
  let protocol = '';
  let hostname = '';
  try {
    const parsed = new URL(input.url);
    protocol = parsed.protocol.toLowerCase();
    hostname = parsed.hostname.toLowerCase();
  } catch {
    return {
      action: 'allow',
      severity: 'info',
      riskScore: 0,
      filename: input.filename ?? '',
      domain: '',
      i18nKey: '',
    };
  }

  // Never interfere with local blob/data/extension downloads (e.g. verified GuardNet updates)
  if (protocol !== 'http:' && protocol !== 'https:') {
    return {
      action: 'allow',
      severity: 'info',
      riskScore: 0,
      filename: input.filename ?? '',
      domain: hostname,
      i18nKey: '',
    };
  }

  const resolvedName =
    (input.filename ? input.filename.split(/[/\\]/).pop() : '') ||
    extractFilenameFromUrl(input.url);
  const ext = extractDownloadExtension(resolvedName);
  const doubleExt = hasDoubleExtensionMasquerade(resolvedName);

  if (doubleExt && !input.isTrustedOrWhitelisted) {
    return {
      action: 'pause',
      severity: 'critical',
      riskScore: 95,
      filename: resolvedName,
      domain: hostname,
      i18nKey: 'signal.download.doubleExtension',
    };
  }

  if (!DANGEROUS_DOWNLOAD_EXTENSIONS.has(ext)) {
    return {
      action: 'allow',
      severity: 'info',
      riskScore: 0,
      filename: resolvedName,
      domain: hostname,
      i18nKey: '',
    };
  }

  if (input.isBloomHit || (input.isIp && !input.isLocalhost)) {
    return {
      action: 'pause',
      severity: 'critical',
      riskScore: 95,
      filename: resolvedName,
      domain: hostname,
      i18nKey: 'signal.download.riskyExecutable',
    };
  }

  if (input.isTrustedOrWhitelisted || input.isPopularDomain) {
    return {
      action: 'allow',
      severity: 'info',
      riskScore: 0,
      filename: resolvedName,
      domain: hostname,
      i18nKey: '',
    };
  }

  if (input.isAbusedHosting || input.tldRiskWeight >= 15 || protocol === 'http:') {
    return {
      action: 'pause',
      severity: 'high',
      riskScore: 80,
      filename: resolvedName,
      domain: hostname,
      i18nKey: 'signal.download.riskyExecutable',
    };
  }

  if (SCRIPT_OR_LURE_EXTENSIONS.has(ext)) {
    return {
      action: 'warn',
      severity: 'medium',
      riskScore: 50,
      filename: resolvedName,
      domain: hostname,
      i18nKey: 'signal.download.riskyExecutable',
    };
  }

  return {
    action: 'allow',
    severity: 'info',
    riskScore: 0,
    filename: resolvedName,
    domain: hostname,
    i18nKey: '',
  };
}
