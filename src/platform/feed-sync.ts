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
  sources?: string[];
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
  sources: string[];
}> {
  let bundledMeta: BundledFeedMeta = { version: 'bundled', entryCount: 0, sources: [] };
  try {
    const metaRes = await fetch(chrome.runtime.getURL('data/threat-feed-meta.json'));
    if (metaRes.ok) {
      bundledMeta = (await metaRes.json()) as BundledFeedMeta;
    }
  } catch {
    // Optional metadata
  }

  try {
    const synced = await readSyncedBloom();
    if (
      synced &&
      (synced.version > bundledMeta.version ||
        (synced.version === bundledMeta.version && synced.entryCount >= bundledMeta.entryCount))
    ) {
      const reader = BloomFilterReader.fromBuffer(synced.buffer);
      return {
        reader,
        version: synced.version,
        source: 'synced',
        entryCount: synced.entryCount,
        sources: synced.sources ?? [],
      };
    }
  } catch {
    // Fall through to bundled baseline
  }

  try {
    const binRes = await fetch(chrome.runtime.getURL('data/bloom-v1.bin'));
    const buf = await binRes.arrayBuffer();
    const reader = BloomFilterReader.fromBuffer(buf);

    return {
      reader,
      version: bundledMeta.version,
      source: 'bundled',
      entryCount: bundledMeta.entryCount,
      sources: bundledMeta.sources ?? [],
    };
  } catch {
    return {
      reader: null,
      version: 'unavailable',
      source: 'bundled',
      entryCount: 0,
      sources: [],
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
          sources: existing.sources ?? manifest.sources,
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
      throw new Error('SYNC_INTEGRITY_FAILED');
    }

    // Validate GNBF binary header & payload bounds before storing
    const reader = BloomFilterReader.fromBuffer(buffer);
    const syncedAt = Date.now();
    await writeSyncedBloom({
      version: manifest.version,
      sha256: actualSha,
      entryCount: manifest.entryCount,
      syncedAt,
      sources: manifest.sources,
      buffer,
    });

    const updated = await updateConfig((cfg) => {
      cfg.feedState = {
        activeVersion: manifest.version,
        source: 'synced',
        entryCount: manifest.entryCount,
        lastSyncedAt: syncedAt,
        lastError: null,
        sources: manifest.sources,
      };
      return cfg;
    });

    return { feedState: updated.feedState, newReader: reader };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    const friendlyCode = rawMsg.includes('HTTP 404')
      ? 'SYNC_NOT_PUBLISHED'
      : rawMsg.includes('SYNC_INTEGRITY_FAILED') || rawMsg.includes('SHA-256')
        ? 'SYNC_INTEGRITY_FAILED'
        : rawMsg.includes('Failed to fetch') || rawMsg.includes('NetworkError')
          ? 'SYNC_OFFLINE'
          : 'SYNC_FAILED';
    const updated = await updateConfig((cfg) => {
      cfg.feedState = {
        ...cfg.feedState,
        lastError: friendlyCode,
      };
      return cfg;
    });
    return { feedState: updated.feedState, newReader: null };
  }
}
