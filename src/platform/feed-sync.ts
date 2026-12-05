import * as v from 'valibot';
import { BloomFilterReader } from '../core/detectors/bloom-format';
import { readSyncedBloom, writeSyncedBloom } from './idb';
import {
  GITHUB_RELEASES_DOWNLOAD_BASE,
  isAllowedReleaseDownloadUrl,
  THREAT_FEED_MANIFEST_URL,
} from './release-config';
import { type StoredConfig, ThreatFeedManifestSchema } from './schemas';
import { updateConfig } from './storage';

interface BundledFeedMeta {
  version: string;
  entryCount: number;
}

export async function sha256Hex(buffer: ArrayBuffer | Uint8Array): Promise<string> {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  const out = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < out.length; i++) {
    hex += (out[i] ?? 0).toString(16).padStart(2, '0');
  }
  return hex;
}

export async function loadActiveBloomFilter(): Promise<{
  reader: BloomFilterReader | null;
  version: string;
  source: 'bundled' | 'synced';
  entryCount: number;
}> {
  try {
    const synced = await readSyncedBloom();
    if (synced) {
      const reader = BloomFilterReader.fromBuffer(synced.buffer);
      return {
        reader,
        version: synced.version,
        source: 'synced',
        entryCount: synced.entryCount,
      };
    }
  } catch {
    // Fall through to bundled baseline
  }

  try {
    const binRes = await fetch(chrome.runtime.getURL('data/bloom-v1.bin'));
    const buf = await binRes.arrayBuffer();
    const reader = BloomFilterReader.fromBuffer(buf);

    let meta: BundledFeedMeta = { version: 'bundled', entryCount: 0 };
    try {
      const metaRes = await fetch(chrome.runtime.getURL('data/threat-feed-meta.json'));
      if (metaRes.ok) {
        meta = (await metaRes.json()) as BundledFeedMeta;
      }
    } catch {
      // Optional metadata
    }

    return {
      reader,
      version: meta.version,
      source: 'bundled',
      entryCount: meta.entryCount,
    };
  } catch {
    return {
      reader: null,
      version: 'unavailable',
      source: 'bundled',
      entryCount: 0,
    };
  }
}

export async function loadReputationFilter(): Promise<BloomFilterReader | null> {
  try {
    const res = await fetch(chrome.runtime.getURL('data/reputation-v1.bin'));
    if (!res.ok) return null;
    const buf = await res.arrayBuffer();
    return BloomFilterReader.fromBuffer(buf);
  } catch {
    return null;
  }
}

export function isThreatFeedUpToDate(
  existing: { version: string; sha256: string } | null,
  manifest: { version: string; sha256: string },
): boolean {
  return (
    existing !== null &&
    existing.version === manifest.version &&
    existing.sha256.toLowerCase() === manifest.sha256.toLowerCase()
  );
}

export async function syncThreatFeed(): Promise<{
  feedState: StoredConfig['feedState'];
  newReader: BloomFilterReader | null;
}> {
  try {
    const res = await fetch(THREAT_FEED_MANIFEST_URL, { cache: 'no-cache' });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const rawJson: unknown = await res.json();
    const parsed = v.safeParse(ThreatFeedManifestSchema, rawJson);
    if (!parsed.success) {
      throw new Error('Invalid threat feed manifest schema');
    }
    const manifest = parsed.output;
    if (!isAllowedReleaseDownloadUrl(manifest.bloomUrl)) {
      throw new Error(`Rejected bloomUrl outside ${GITHUB_RELEASES_DOWNLOAD_BASE}`);
    }

    const existing = await readSyncedBloom().catch(() => null);
    if (existing && isThreatFeedUpToDate(existing, manifest)) {
      const updated = await updateConfig((cfg) => {
        cfg.feedState = {
          activeVersion: existing.version,
          source: 'synced',
          entryCount: existing.entryCount,
          lastSyncedAt: Date.now(),
          lastError: null,
        };
        return cfg;
      });
      return { feedState: updated.feedState, newReader: null };
    }

    const binRes = await fetch(manifest.bloomUrl, { cache: 'no-cache' });
    if (!binRes.ok) {
      throw new Error(`Bloom download HTTP ${binRes.status}`);
    }
    const buffer = await binRes.arrayBuffer();
    const actualSha = await sha256Hex(buffer);
    if (actualSha.toLowerCase() !== manifest.sha256.toLowerCase()) {
      throw new Error('Bloom filter SHA-256 verification failed');
    }

    // Validate GNBF binary header & payload bounds before storing
    const reader = BloomFilterReader.fromBuffer(buffer);
    const syncedAt = Date.now();
    await writeSyncedBloom({
      version: manifest.version,
      sha256: actualSha,
      entryCount: manifest.entryCount,
      syncedAt,
      buffer,
    });

    const updated = await updateConfig((cfg) => {
      cfg.feedState = {
        activeVersion: manifest.version,
        source: 'synced',
        entryCount: manifest.entryCount,
        lastSyncedAt: syncedAt,
        lastError: null,
      };
      return cfg;
    });

    return { feedState: updated.feedState, newReader: reader };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const updated = await updateConfig((cfg) => {
      cfg.feedState = {
        ...cfg.feedState,
        lastError: message,
      };
      return cfg;
    });
    return { feedState: updated.feedState, newReader: null };
  }
}
