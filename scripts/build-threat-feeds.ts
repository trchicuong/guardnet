import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BloomFilterWriter, canonicalizeThreatKey } from '../src/core/detectors/bloom-format.js';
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

function buildAllowlistSet(trustedDomains: string[], brands: BrandEntry[]): Set<string> {
  const allow = new Set<string>();
  for (const domain of trustedDomains) {
    const c = canonicalizeThreatKey(domain);
    if (c) allow.add(c);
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

async function collectOnlineFeedEntries(): Promise<{ keys: string[]; sources: string[] }> {
  const keys: string[] = [];
  const sources: string[] = [];

  // 1. OpenPhish community feed
  const openPhish = await fetchTextWithTimeout('https://openphish.com/feed.txt');
  if (openPhish) {
    sources.push('openphish');
    for (const line of openPhish.split(/\r?\n/)) {
      const k = canonicalizeThreatKey(line);
      if (k) keys.push(k);
    }
  }

  // 2. URLHaus active URLs (text feed)
  const urlhaus = await fetchTextWithTimeout('https://urlhaus.abuse.ch/downloads/text_online/');
  if (urlhaus) {
    sources.push('urlhaus');
    for (const line of urlhaus.split(/\r?\n/)) {
      if (!line || line.startsWith('#')) continue;
      const k = canonicalizeThreatKey(line);
      if (k) keys.push(k);
    }
  }

  // 3. ChongLuaDao public blocklist JSON (domains)
  const cld = await fetchTextWithTimeout('https://api.chongluadao.vn/v2/blacklist');
  if (cld) {
    try {
      const parsed = JSON.parse(cld) as Array<{ url?: string; domain?: string } | string>;
      if (Array.isArray(parsed)) {
        sources.push('chongluadao');
        for (const item of parsed) {
          const raw = typeof item === 'string' ? item : item.url || item.domain || '';
          const k = canonicalizeThreatKey(raw);
          if (k) keys.push(k);
        }
      }
    } catch {
      // Ignore malformed feed response
    }
  }

  return { keys, sources };
}

function createDomainRuleset(domains: string[], startId = 1): DnrRule[] {
  const unique = Array.from(new Set(domains.map((d) => d.trim().toLowerCase()).filter(Boolean)));
  return unique.map((domain, index) => ({
    id: startId + index,
    priority: 10,
    action: { type: 'block' },
    condition: {
      requestDomains: [domain],
      resourceTypes: SUBRESOURCE_TYPES,
    },
  }));
}

async function main() {
  const onlineMode = process.argv.includes('--online') || process.env.GUARDNET_ONLINE_FEEDS === '1';

  const trustedDomains = readJson<string[]>('data/rulesets/trusted-domains.json');
  const brands = readJson<BrandEntry[]>('data/rulesets/brands.json');
  const supplyChain = readJson<SupplyChainBlock>('data/rulesets/supply-chain-block.json');
  const networkBlocklists = readJson<NetworkBlocklists>('data/rulesets/network-blocklists.json');

  const allowSet = buildAllowlistSet(trustedDomains, brands);
  const candidateKeys = new Set<string>();
  const activeSources = ['supply-chain', 'baseline-phishing'];

  for (const domain of [
    ...supplyChain.supplyChainCompromised,
    ...supplyChain.cryptoMiners,
    ...supplyChain.knownPhishingBaseline,
  ]) {
    const k = canonicalizeThreatKey(domain);
    if (k && !isAllowlisted(k, allowSet)) {
      candidateKeys.add(k);
    }
  }

  if (onlineMode) {
    const online = await collectOnlineFeedEntries();
    for (const s of online.sources) activeSources.push(s);
    for (const k of online.keys) {
      if (!isAllowlisted(k, allowSet)) {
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

  // Build static DNR rulesets
  const malwareMinerDomains = [...supplyChain.supplyChainCompromised, ...supplyChain.cryptoMiners];
  const malwareMinerRules = createDomainRuleset(malwareMinerDomains, 1);
  malwareMinerRules.push({
    id: malwareMinerRules.length + 1,
    priority: 10,
    action: { type: 'block' },
    condition: {
      regexFilter: '^https?://\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}/.*\\.js(\\?.*)?$',
      resourceTypes: ['script'],
    },
  });

  const trackerRules = createDomainRuleset(networkBlocklists.trackers, 1);
  const adRules = createDomainRuleset(networkBlocklists.ads, 1);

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
