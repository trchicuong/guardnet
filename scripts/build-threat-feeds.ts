import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BloomFilterWriter, canonicalizeThreatKey } from '../src/core/detectors/bloom-format.js';
import {
  isAbusedHostingRoot,
  matchAbusedHostingPlatform,
} from '../src/core/detectors/hosting-guard.js';
import { THREAT_FEED_BLOOM_URL } from '../src/platform/release-config.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

interface BrandEntry {
  id: string;
  name: string;
  officialDomains: string[];
  cues: string[];
}

interface SupplyChainBlock {
  supplyChainCompromised: string[];
  cryptoMiners: string[];
  knownPhishingBaseline: string[];
}

interface NetworkBlocklists {
  trackers: string[];
  ads: string[];
}

interface DnrRule {
  id: number;
  priority: number;
  action: { type: 'block' };
  condition: {
    requestDomains?: string[];
    regexFilter?: string;
    resourceTypes: string[];
  };
}

const SUBRESOURCE_TYPES = ['script', 'xmlhttprequest', 'sub_frame', 'ping', 'image'];

function readJson<T>(relativePath: string): T {
  const fullPath = path.join(ROOT_DIR, relativePath);
  return JSON.parse(fs.readFileSync(fullPath, 'utf8')) as T;
}

function buildAllowlistSet(
  trustedDomains: string[],
  popularDomains: string[],
  brands: BrandEntry[],
  abusedHosting: string[],
): Set<string> {
  const allow = new Set<string>();
  for (const domain of trustedDomains) {
    const c = canonicalizeThreatKey(domain);
    if (c) allow.add(c);
  }
  for (const domain of popularDomains) {
    const c = canonicalizeThreatKey(domain);
    if (c && matchAbusedHostingPlatform(c, abusedHosting) === null) {
      allow.add(c);
    }
  }
  for (const brand of brands) {
    for (const domain of brand.officialDomains) {
      const c = canonicalizeThreatKey(domain);
      if (c) allow.add(c);
    }
  }
  return allow;
}

function isAllowlisted(key: string, allowSet: Set<string>): boolean {
  const host = key.split('/')[0] ?? key;
  for (const allowed of allowSet) {
    if (host === allowed || host.endsWith(`.${allowed}`)) {
      return true;
    }
  }
  return false;
}

async function fetchTextWithTimeout(url: string, timeoutMs = 8000): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function parseFeedLines(raw: string): string[] {
  const out: string[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('!') || trimmed.startsWith(';')) {
      continue;
    }
    // Handle hostfile entries ("0.0.0.0 bad.com" / "127.0.0.1 bad.com") as well as raw URLs/domains
    const hostMatch = /^(?:0\.0\.0\.0|127\.0\.0\.1)\s+(\S+)/.exec(trimmed);
    const candidate = hostMatch?.[1] ?? trimmed;
    if (candidate === 'localhost' || candidate === '0.0.0.0') continue;
    const key = canonicalizeThreatKey(candidate);
    if (key) out.push(key);
  }
  return out;
}

async function collectOnlineFeedEntries(): Promise<{ keys: string[]; sources: string[] }> {
  const keys: string[] = [];
  const sources: string[] = [];

  const feedSpecs: Array<{ name: string; urls: string[]; timeoutMs?: number }> = [
    {
      name: 'openphish',
      urls: [
        'https://raw.githubusercontent.com/openphish/public_feed/refs/heads/main/feed.txt',
        'https://openphish.com/feed.txt',
      ],
    },
    {
      name: 'urlhaus',
      urls: [
        ...(process.env.URLHAUS_AUTH_KEY
          ? [
              `https://urlhaus-api.abuse.ch/v2/files/exports/${encodeURIComponent(process.env.URLHAUS_AUTH_KEY)}/hostfile.txt`,
            ]
          : []),
        'https://malware-filter.gitlab.io/malware-filter/urlhaus-filter-domains-online.txt',
      ],
    },
    {
      name: 'phishing-filter',
      urls: ['https://malware-filter.gitlab.io/malware-filter/phishing-filter-domains.txt'],
    },
    {
      name: 'phishing-army',
      urls: ['https://phishing.army/download/phishing_army_blocklist_extended.txt'],
      timeoutMs: 12000,
    },
    {
      name: 'hagezi-tif-mini',
      urls: [
        'https://raw.githubusercontent.com/hagezi/dns-blocklists/main/wildcard/tif.mini-onlydomains.txt',
      ],
      timeoutMs: 12000,
    },
  ];

  for (const spec of feedSpecs) {
    let text: string | null = null;
    for (const url of spec.urls) {
      text = await fetchTextWithTimeout(url, spec.timeoutMs ?? 10000);
      if (text) break;
    }
    if (!text) {
      console.warn(`[GuardNet Feeds] Warning: failed to fetch online feed "${spec.name}"`);
      continue;
    }
    const parsed = parseFeedLines(text);
    sources.push(spec.name);
    for (const k of parsed) keys.push(k);
    console.log(`[GuardNet Feeds] Fetched ${parsed.length} entries from "${spec.name}"`);
  }

  return { keys, sources };
}

function loadTrancoCsv(csvPath: string): string[] {
  if (!fs.existsSync(csvPath)) return [];
  const raw = fs.readFileSync(csvPath, 'utf8');
  const domains: string[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const parts = trimmed.split(',');
    const candidate = (parts[1] ?? parts[0] ?? '').trim().toLowerCase();
    if (candidate?.includes('.')) {
      domains.push(candidate);
    }
  }
  return domains;
}

function createDomainRuleset(domains: string[], startId = 1, priority = 10): DnrRule[] {
  const unique = Array.from(new Set(domains.map((d) => d.trim().toLowerCase()).filter(Boolean)));
  return unique.map((domain, index) => ({
    id: startId + index,
    priority,
    action: { type: 'block' },
    condition: {
      requestDomains: [domain],
      resourceTypes: SUBRESOURCE_TYPES,
    },
  }));
}

async function main() {
  const onlineMode = process.argv.includes('--online') || process.env.GUARDNET_ONLINE_FEEDS === '1';
  const trancoArg = process.argv.find((a) => a.startsWith('--tranco='));
  const trancoPath = trancoArg
    ? trancoArg.slice('--tranco='.length)
    : process.env.GUARDNET_TRANCO_CSV;

  const trustedDomains = readJson<string[]>('data/rulesets/trusted-domains.json');
  const popularDomains = [
    ...readJson<string[]>('data/rulesets/popular-domains.json'),
    ...(trancoPath ? loadTrancoCsv(trancoPath) : []),
  ];
  const abusedHosting = readJson<string[]>('data/rulesets/abused-hosting.json');
  const brands = readJson<BrandEntry[]>('data/rulesets/brands.json');
  const supplyChain = readJson<SupplyChainBlock>('data/rulesets/supply-chain-block.json');
  const networkBlocklists = readJson<NetworkBlocklists>('data/rulesets/network-blocklists.json');

  const allowSet = buildAllowlistSet(trustedDomains, popularDomains, brands, abusedHosting);
  const candidateKeys = new Set<string>();
  const activeSources = ['supply-chain', 'baseline-phishing'];

  for (const domain of [
    ...supplyChain.supplyChainCompromised,
    ...supplyChain.cryptoMiners,
    ...supplyChain.knownPhishingBaseline,
  ]) {
    const k = canonicalizeThreatKey(domain);
    if (k && !isAllowlisted(k, allowSet) && !isAbusedHostingRoot(k, abusedHosting)) {
      candidateKeys.add(k);
    }
  }

  if (onlineMode) {
    const online = await collectOnlineFeedEntries();
    for (const s of online.sources) activeSources.push(s);
    for (const k of online.keys) {
      if (!isAllowlisted(k, allowSet) && !isAbusedHostingRoot(k, abusedHosting)) {
        candidateKeys.add(k);
      }
    }
  }

  // Size Bloom filter for capacity (at least 10,000 entries to keep offline & synced structure healthy)
  const capacity = Math.max(10_000, candidateKeys.size);
  const writer = new BloomFilterWriter(capacity, 0.0001);
  for (const key of candidateKeys) {
    writer.add(key);
  }

  const serialized = writer.serialize();
  const sha256 = crypto.createHash('sha256').update(serialized).digest('hex');
  const stats = writer.getStats();
  const todayVersion = new Date().toISOString().slice(0, 10).replace(/-/g, '.');

  const outDataDir = path.join(ROOT_DIR, 'public', 'data');
  const outRulesetsDir = path.join(ROOT_DIR, 'public', 'rulesets');
  fs.mkdirSync(outDataDir, { recursive: true });
  fs.mkdirSync(outRulesetsDir, { recursive: true });

  fs.writeFileSync(path.join(outDataDir, 'bloom-v1.bin'), serialized);
  fs.writeFileSync(
    path.join(outDataDir, 'threat-feed-meta.json'),
    JSON.stringify(
      {
        version: todayVersion,
        generatedAt: new Date().toISOString(),
        entryCount: stats.itemCount,
        bitSize: stats.bitSize,
        hashCount: stats.hashCount,
        bloomUrl: THREAT_FEED_BLOOM_URL,
        sha256,
        sources: activeSources,
      },
      null,
      2,
    ),
  );

  // Build local popularity reputation Bloom filter (excluding shared/abused hosting platforms)
  const cleanPopular = Array.from(
    new Set(
      popularDomains
        .map((d) => canonicalizeThreatKey(d))
        .filter(
          (d): d is string => d !== null && matchAbusedHostingPlatform(d, abusedHosting) === null,
        ),
    ),
  );
  const repWriter = new BloomFilterWriter(Math.max(2_000, cleanPopular.length), 0.0001);
  for (const domain of cleanPopular) {
    repWriter.add(domain);
  }
  const repSerialized = repWriter.serialize();
  fs.writeFileSync(path.join(outDataDir, 'reputation-v1.bin'), repSerialized);

  // Build static DNR rulesets with priority tiers:
  // malware_miners = 10 (> whitelist allow priority 5), trackers = 2, ads = 1
  const malwareMinerDomains = [...supplyChain.supplyChainCompromised, ...supplyChain.cryptoMiners];
  const malwareMinerRules = createDomainRuleset(malwareMinerDomains, 1, 10);
  malwareMinerRules.push({
    id: malwareMinerRules.length + 1,
    priority: 10,
    action: { type: 'block' },
    condition: {
      regexFilter: '^https?://\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}/.*\\.js(\\?.*)?$',
      resourceTypes: ['script'],
    },
  });

  const trackerRules = createDomainRuleset(networkBlocklists.trackers, 1, 2);
  const adRules = createDomainRuleset(networkBlocklists.ads, 1, 1);

  fs.writeFileSync(
    path.join(outRulesetsDir, 'malware_miners.json'),
    JSON.stringify(malwareMinerRules, null, 2),
  );
  fs.writeFileSync(
    path.join(outRulesetsDir, 'trackers.json'),
    JSON.stringify(trackerRules, null, 2),
  );
  fs.writeFileSync(path.join(outRulesetsDir, 'ads.json'), JSON.stringify(adRules, null, 2));

  console.log(
    `[GuardNet Feeds] Built bloom-v1.bin (${serialized.byteLength} bytes, ${stats.itemCount} entries, sha256=${sha256.slice(0, 12)}...) and DNR rulesets (malware=${malwareMinerRules.length}, trackers=${trackerRules.length}, ads=${adRules.length}).`,
  );
}

main().catch((err) => {
  console.error('[GuardNet Feeds] Build failed:', err);
  process.exit(1);
});
