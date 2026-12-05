import type { ThreatSignal } from '../engine/types';

export type RuntimeThreatKind = 'telegram_exfil' | 'webhook_exfil' | 'clickfix_clipboard';

export interface ExfilSinkMatch {
  kind: 'telegram_exfil' | 'webhook_exfil';
  targetHost: string;
}

export const EXFIL_SINK_PATTERNS = {
  telegramBotApi: /^https?:\/\/api\.telegram\.org\/bot[^/\s'"]+\//i,
  discordWebhook: /^https?:\/\/(?:ptb\.|canary\.)?discord(?:app)?\.com\/api\/webhooks\/\d+/i,
  googleAppsScript: /^https?:\/\/script\.google\.com\/macros\/s\//i,
} as const;

const WEBHOOK_DROPBOX_DOMAINS = [
  'webhook.site',
  'pipedream.net',
  'requestbin.com',
  'hookbin.com',
  'formsubmit.co',
  'getform.io',
  'sheetdb.io',
];

const SOURCE_EXFIL_SCAN_PATTERNS: Array<{
  kind: 'telegram_exfil' | 'webhook_exfil';
  re: RegExp;
  host: string;
}> = [
  {
    kind: 'telegram_exfil',
    re: /https?:\/\/api\.telegram\.org\/bot[0-9]{5,}:[A-Za-z0-9_-]{10,}/i,
    host: 'api.telegram.org',
  },
  {
    kind: 'webhook_exfil',
    re: /https?:\/\/(?:ptb\.|canary\.)?discord(?:app)?\.com\/api\/webhooks\/[0-9]{10,}/i,
    host: 'discord.com',
  },
  {
    kind: 'webhook_exfil',
    re: /https?:\/\/(?:[a-z0-9-]+\.)?(?:webhook\.site|pipedream\.net|formsubmit\.co|getform\.io|sheetdb\.io|hookbin\.com|requestbin\.com)\/[a-z0-9_-]{4,}/i,
    host: 'webhook-dropbox',
  },
];

function hostMatches(hostname: string, domain: string): boolean {
  const h = hostname
    .trim()
    .toLowerCase()
    .replace(/^\.+|\.+$/g, '');
  const d = domain
    .trim()
    .toLowerCase()
    .replace(/^\.+|\.+$/g, '');
  if (!h || !d) return false;
  return h === d || h.endsWith(`.${d}`);
}

export function classifyExfiltrationSink(
  targetUrl: string,
  pageHostname: string,
): ExfilSinkMatch | null {
  let parsed: URL;
  try {
    parsed = new URL(targetUrl, `https://${pageHostname || 'localhost'}`);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }

  const targetHost = parsed.hostname.toLowerCase();
  const normalizedTarget = parsed.href;

  if (
    EXFIL_SINK_PATTERNS.telegramBotApi.test(normalizedTarget) ||
    (targetHost === 'api.telegram.org' && parsed.pathname.toLowerCase().startsWith('/bot'))
  ) {
    if (hostMatches(pageHostname, 'telegram.org')) return null;
    return { kind: 'telegram_exfil', targetHost };
  }

  if (EXFIL_SINK_PATTERNS.discordWebhook.test(normalizedTarget)) {
    if (hostMatches(pageHostname, 'discord.com') || hostMatches(pageHostname, 'discordapp.com')) {
      return null;
    }
    return { kind: 'webhook_exfil', targetHost };
  }

  if (EXFIL_SINK_PATTERNS.googleAppsScript.test(normalizedTarget)) {
    if (hostMatches(pageHostname, 'google.com')) return null;
    return { kind: 'webhook_exfil', targetHost };
  }

  for (const dropbox of WEBHOOK_DROPBOX_DOMAINS) {
    if (hostMatches(targetHost, dropbox)) {
      if (hostMatches(pageHostname, dropbox)) return null;
      return { kind: 'webhook_exfil', targetHost };
    }
  }

  return null;
}

export function detectExfilSinkInSource(
  sourceText: string,
  pageHostname: string,
): ExfilSinkMatch | null {
  if (!sourceText || sourceText.length < 16) return null;
  const bounded = sourceText.slice(0, 50_000);

  for (const rule of SOURCE_EXFIL_SCAN_PATTERNS) {
    const match = rule.re.exec(bounded);
    if (!match) continue;
    const classified = classifyExfiltrationSink(match[0], pageHostname);
    if (classified) return classified;
    if (!hostMatches(pageHostname, rule.host)) {
      return { kind: rule.kind, targetHost: rule.host };
    }
  }

  return null;
}

const CLICKFIX_COMMAND_RULES: Array<{ indicator: string; re: RegExp }> = [
  {
    indicator: 'powershell-encoded-or-remote',
    re: /\b(?:powershell|pwsh)(?:\.exe)?\b(?=[^\r\n]{0,220}(?:-e(?:nc(?:odedcommand)?)?\b|-w(?:indowstyle)?\s+hidden\b|\biex\b|invoke-expression|invoke-restmethod|\birm\b|downloadstring|https?:\/\/))/i,
  },
  {
    indicator: 'mshta-remote-script',
    re: /\bmshta(?:\.exe)?\b[^\r\n]{0,200}(?:https?:\/\/|vbscript:|javascript:)/i,
  },
  {
    indicator: 'cmd-stager',
    re: /\bcmd(?:\.exe)?\s+\/[ck]\b(?=[^\r\n]{0,220}(?:curl|bitsadmin|certutil|powershell|pwsh|mshta|https?:\/\/))/i,
  },
  {
    indicator: 'curl-pipe-shell',
    re: /\b(?:curl|wget)\b[^\r\n]{0,200}https?:\/\/[^\r\n]{0,160}\|\s*(?:ba|z|da)?sh\b/i,
  },
  {
    indicator: 'certutil-urlcache',
    re: /\bcertutil(?:\.exe)?\b[^\r\n]{0,140}-urlcache\b/i,
  },
  {
    indicator: 'bitsadmin-transfer',
    re: /\bbitsadmin(?:\.exe)?\b[^\r\n]{0,140}\/transfer\b/i,
  },
  {
    indicator: 'regsvr32-sct',
    re: /\bregsvr32(?:\.exe)?\b[^\r\n]{0,140}\/i:https?:\/\//i,
  },
];

export function detectClickFixCommand(clipboardText: string): {
  matched: boolean;
  indicator: string;
} {
  const trimmed = clipboardText.trim();
  if (trimmed.length < 12 || trimmed.length > 4096) {
    return { matched: false, indicator: '' };
  }
  for (const rule of CLICKFIX_COMMAND_RULES) {
    if (rule.re.test(trimmed)) {
      return { matched: true, indicator: rule.indicator };
    }
  }
  return { matched: false, indicator: '' };
}

export function detectClickFixPageLure(visibleText: string): boolean {
  if (!visibleText || visibleText.length < 20) return false;
  const normalized = visibleText
    .normalize('NFKC')
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');

  const hasRunShortcut =
    /\bwin(?:dows)?\s*\+\s*r\b|\bpress\s+windows\s+r\b|\bto\s+hop\s+phim\s+windows\b|\bmo\s+hop\s+thoai\s+run\b/.test(
      normalized,
    );
  const hasPasteShortcut =
    /\bctrl\s*\+\s*v\b|\bpaste\s+(?:the\s+)?(?:verification|command|code)\b|\bdan\s+lenh\b/.test(
      normalized,
    );
  const hasFakeVerifyContext =
    /\b(?:captcha|robot|human|verify|verification|cloudflare|fix|xac\s+minh|nguoi\s+may)\b/.test(
      normalized,
    );

  return hasRunShortcut && hasPasteShortcut && hasFakeVerifyContext;
}

export function buildRuntimeThreatSignal(kind: RuntimeThreatKind, evidence: string): ThreatSignal {
  if (kind === 'telegram_exfil') {
    return {
      id: 'runtime.telegram_exfiltration',
      layer: 'runtime',
      category: 'credential',
      severity: 'critical',
      weight: 90,
      evidence,
      i18nKey: 'signal.runtime.telegramExfil',
      i18nParams: { target: evidence },
    };
  }
  if (kind === 'webhook_exfil') {
    return {
      id: 'runtime.webhook_exfiltration',
      layer: 'runtime',
      category: 'credential',
      severity: 'critical',
      weight: 85,
      evidence,
      i18nKey: 'signal.runtime.webhookExfil',
      i18nParams: { target: evidence },
    };
  }
  return {
    id: 'runtime.clickfix_clipboard',
    layer: 'runtime',
    category: 'malware',
    severity: 'critical',
    weight: 90,
    evidence,
    i18nKey: 'signal.runtime.clickfixClipboard',
    i18nParams: { indicator: evidence },
  };
}
