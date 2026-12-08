import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BloomFilterReader,
  BloomFilterWriter,
  canonicalizeThreatKey,
} from '../src/core/detectors/bloom-format.js';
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

interface DetectorLists {
  dnrDropboxDomains: string[];
}

interface FeedSourceSpec {
  id: string;
  name: string;
  region: 'vn' | 'global';
  category: string;
  urls: string[];
  timeoutMs?: number;
  enabled: boolean;
}

interface ExistingFeedMeta {
  version?: string;
  entryCount?: number;
  sha256?: string;
  sources?: string[];
}

interface DnrRule {
  id: number;
  priority: number;
  action: { type: 'block' };
  condition: {
    requestDomains?: string[];
    urlFilter?: string;
    regexFilter?: string;
    excludedInitiatorDomains?: string[];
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
  if (!host) return false;
  if (allowSet.has(host)) return true;
  let dotIdx = host.indexOf('.');
  while (dotIdx !== -1) {
    const suffix = host.slice(dotIdx + 1);
    if (suffix && allowSet.has(suffix)) {
      return true;
    }
    dotIdx = host.indexOf('.', dotIdx + 1);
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
    if (
      !trimmed ||
      trimmed.startsWith('#') ||
      trimmed.startsWith('!') ||
      trimmed.startsWith(';') ||
      trimmed.startsWith('[') ||
      trimmed.startsWith('@@')
    ) {
      continue;
    }
    // Handle hostfile entries ("0.0.0.0 bad.com" / "127.0.0.1 bad.com")
    const hostMatch = /^(?:0\.0\.0\.0|127\.0\.0\.1)\s+(\S+)/.exec(trimmed);
    let candidate = hostMatch?.[1] ?? trimmed;
    // Handle AdBlock Plus domain rules ("||bad.example^$document")
    if (candidate.startsWith('||')) {
      candidate = candidate.slice(2).split(/[/$^]/)[0] ?? '';
    }
    // Strip wildcard prefix ("*.bad.example")
    if (candidate.startsWith('*.')) {
      candidate = candidate.slice(2);
    }
    if (
      !candidate ||
      candidate === 'localhost' ||
      candidate === '0.0.0.0' ||
      candidate === '127.0.0.1'
    ) {
      continue;
    }
    if (!candidate.includes('.') || /\s/.test(candidate)) continue;
    const key = canonicalizeThreatKey(candidate);
    if (key?.includes('.')) out.push(key);
  }
  return out;
}

async function collectOnlineFeedEntries(): Promise<{
  vnKeys: Set<string>;
  globalKeys: Set<string>;
  sources: string[];
}> {
  const specs = readJson<FeedSourceSpec[]>('data/rulesets/threat-feed-sources.json').filter(
    (s) => s.enabled,
  );
  const vnKeys = new Set<string>();
  const globalKeys = new Set<string>();
  const sources: string[] = [];
  const concurrency = 4;
  let cursor = 0;

  async function worker() {
    while (cursor < specs.length) {
      const idx = cursor++;
      const spec = specs[idx];
      if (!spec) continue;

      const candidateUrls =
        spec.id === 'urlhaus' && process.env.URLHAUS_AUTH_KEY
          ? [
              `https://urlhaus-api.abuse.ch/v2/files/exports/${encodeURIComponent(process.env.URLHAUS_AUTH_KEY)}/hostfile.txt`,
              ...spec.urls,
            ]
          : spec.urls;

      let text: string | null = null;
      for (const url of candidateUrls) {
        text = await fetchTextWithTimeout(url, spec.timeoutMs ?? 12000);
        if (text) break;
      }
      if (!text) {
        console.warn(`[GuardNet Feeds] Warning: failed to fetch online feed "${spec.id}"`);
        continue;
      }
      const parsed = parseFeedLines(text);
      sources.push(spec.id);
      const targetSet = spec.region === 'vn' ? vnKeys : globalKeys;
      for (const k of parsed) targetSet.add(k);
      console.log(
        `[GuardNet Feeds] Fetched ${parsed.length} entries from "${spec.id}" (${spec.region})`,
      );
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, specs.length) }, () => worker()));
  return { vnKeys, globalKeys, sources };
}

function canPreserveExistingOnlineBloom(
  outDataDir: string,
  baselineCount: number,
): { bytes: number; entryCount: number } | null {
  const binPath = path.join(outDataDir, 'bloom-v1.bin');
  const metaPath = path.join(outDataDir, 'threat-feed-meta.json');
  if (!fs.existsSync(binPath) || !fs.existsSync(metaPath)) return null;
  try {
    const existingBuf = fs.readFileSync(binPath);
    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as ExistingFeedMeta;
    BloomFilterReader.fromBuffer(existingBuf);
    const actualSha = crypto.createHash('sha256').update(existingBuf).digest('hex');
    if (
      typeof meta.sha256 === 'string' &&
      meta.sha256.toLowerCase() === actualSha.toLowerCase() &&
      typeof meta.entryCount === 'number' &&
      meta.entryCount > baselineCount * 2
    ) {
      return { bytes: existingBuf.byteLength, entryCount: meta.entryCount };
    }
    return null;
  } catch {
    return null;
  }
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
  const forceOffline = process.argv.includes('--force-offline');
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
  const detectorLists = readJson<DetectorLists>('data/rulesets/detector-lists.json');

  const allowSet = buildAllowlistSet(trustedDomains, popularDomains, brands, abusedHosting);
  const candidateKeys = new Set<string>();
  const activeSources = ['supply-chain', 'baseline-phishing'];
  let vnCount = 0;
  let globalCount = 0;

  for (const domain of [
    ...supplyChain.supplyChainCompromised,
    ...supplyChain.cryptoMiners,
    ...supplyChain.knownPhishingBaseline,
  ]) {
    const k = canonicalizeThreatKey(domain);
    if (k && !isAllowlisted(k, allowSet) && !isAbusedHostingRoot(k, abusedHosting)) {
      if (!candidateKeys.has(k)) {
        candidateKeys.add(k);
        globalCount++;
      }
    }
  }

  const outDataDir = path.join(ROOT_DIR, 'public', 'data');
  const outRulesetsDir = path.join(ROOT_DIR, 'public', 'rulesets');
  fs.mkdirSync(outDataDir, { recursive: true });
  fs.mkdirSync(outRulesetsDir, { recursive: true });

  const preserved =
    !onlineMode && !forceOffline
      ? canPreserveExistingOnlineBloom(outDataDir, candidateKeys.size)
      : null;

  let bloomSummary = '';
  if (preserved) {
    bloomSummary = `Preserved existing online bloom-v1.bin (${preserved.bytes} bytes, ${preserved.entryCount} entries)`;
  } else {
    if (onlineMode) {
      const online = await collectOnlineFeedEntries();
      for (const s of online.sources) activeSources.push(s);
      for (const k of online.vnKeys) {
        if (!isAllowlisted(k, allowSet) && !isAbusedHostingRoot(k, abusedHosting)) {
          if (!candidateKeys.has(k)) {
            candidateKeys.add(k);
            vnCount++;
          }
        }
      }
      for (const k of online.globalKeys) {
        if (!isAllowlisted(k, allowSet) && !isAbusedHostingRoot(k, abusedHosting)) {
          if (!candidateKeys.has(k)) {
            candidateKeys.add(k);
            globalCount++;
          }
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
          regionCounts: {
            vn: vnCount,
            global: globalCount,
          },
        },
        null,
        2,
      ),
    );
    bloomSummary = `Built bloom-v1.bin (${serialized.byteLength} bytes, ${stats.itemCount} entries, vn=${vnCount}, global=${globalCount}, sha256=${sha256.slice(0, 12)}...)`;
  }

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

  const exfilSinkRules: DnrRule[] = [
    {
      id: 1,
      priority: 10,
      action: { type: 'block' },
      condition: {
        urlFilter: '||api.telegram.org/bot',
        excludedInitiatorDomains: ['telegram.org'],
        resourceTypes: ['xmlhttprequest', 'ping', 'sub_frame', 'other'],
      },
    },
    {
      id: 2,
      priority: 10,
      action: { type: 'block' },
      condition: {
        urlFilter: '||discord.com/api/webhooks/',
        excludedInitiatorDomains: ['discord.com', 'discordapp.com'],
        resourceTypes: ['xmlhttprequest', 'ping', 'sub_frame', 'other'],
      },
    },
    {
      id: 3,
      priority: 10,
      action: { type: 'block' },
      condition: {
        urlFilter: '||discordapp.com/api/webhooks/',
        excludedInitiatorDomains: ['discord.com', 'discordapp.com'],
        resourceTypes: ['xmlhttprequest', 'ping', 'sub_frame', 'other'],
      },
    },
  ];
  detectorLists.dnrDropboxDomains.forEach((domain, idx) => {
    const clean = domain.trim().toLowerCase();
    if (!clean) return;
    exfilSinkRules.push({
      id: 4 + idx,
      priority: 4,
      action: { type: 'block' },
      condition: {
        requestDomains: [clean],
        excludedInitiatorDomains: [clean, 'localhost', '127.0.0.1'],
        resourceTypes: ['xmlhttprequest', 'ping', 'other'],
      },
    });
  });

  fs.writeFileSync(
    path.join(outRulesetsDir, 'malware_miners.json'),
    JSON.stringify(malwareMinerRules, null, 2),
  );
  fs.writeFileSync(
    path.join(outRulesetsDir, 'trackers.json'),
    JSON.stringify(trackerRules, null, 2),
  );
  fs.writeFileSync(path.join(outRulesetsDir, 'ads.json'), JSON.stringify(adRules, null, 2));
  fs.writeFileSync(
    path.join(outRulesetsDir, 'exfil_sinks.json'),
    JSON.stringify(exfilSinkRules, null, 2),
  );

  console.log(
    `[GuardNet Feeds] ${bloomSummary} and DNR rulesets (malware=${malwareMinerRules.length}, trackers=${trackerRules.length}, ads=${adRules.length}, exfil=${exfilSinkRules.length}).`,
  );
}

main().catch((err) => {
  console.error('[GuardNet Feeds] Build failed:', err);
  process.exit(1);
});
