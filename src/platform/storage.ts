import * as v from 'valibot';
import scoringPolicy from '../../data/rulesets/scoring-policy.json';
import type { AnalysisResult } from '../core/engine/types';
import {
  type ActivityEntry,
  createDefaultConfig,
  type ProtectedActionKey,
  type StoredConfig,
  StoredConfigSchema,
} from './schemas';
import { APP_VERSION } from './version';

const LOCAL_CONFIG_KEY = 'guardnet_config_v2';
const SESSION_TAB_ANALYSIS_KEY = 'guardnet_tab_analysis';
const SESSION_TAB_BLOCKED_KEY = 'guardnet_tab_blocked';
const SESSION_TAB_SAFE_URL_KEY = 'guardnet_tab_safe_url';
const SESSION_TAB_COMMITTED_KEY = 'guardnet_tab_last_committed';
const SESSION_TAB_BLOCK_CTX_KEY = 'guardnet_tab_block_ctx';
const SESSION_BLOCKED_URLS_KEY = 'guardnet_session_blocked_urls';
const SESSION_BYPASSES_KEY = 'guardnet_session_bypasses';
const SESSION_PIN_UNLOCK_KEY = 'guardnet_pin_unlocked_until';

export const PIN_UNLOCK_WINDOW_MS = 5 * 60 * 1000; // 5 minutes sliding
export const SESSION_BYPASS_TTL_MS = 15 * 60 * 1000; // 15 minutes
export const SESSION_BLOCK_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
export const MAX_ACTIVITY_LOG_ENTRIES = 200;

export interface TabBlockContext {
  targetUrl: string;
  blockPhase: 'pre_nav' | 'post_load';
  safeReturnUrl: string | null;
  redirectHops: number;
  blockedAt: number;
}

interface CachedBlockedEntry {
  result: AnalysisResult;
  expiresAt: number;
}

// Serialized promise-chain mutexes to prevent concurrent read-modify-write races
let configQueue: Promise<unknown> = Promise.resolve();
let sessionTabQueue: Promise<unknown> = Promise.resolve();

let pendingScriptsBlockedDelta = 0;
let flushScriptsTimer: ReturnType<typeof setTimeout> | null = null;

function enqueueConfigOp<T>(fn: () => Promise<T>): Promise<T> {
  const next = configQueue.then(fn, fn);
  configQueue = next.catch(() => {});
  return next;
}

function enqueueSessionTabOp<T>(fn: () => Promise<T>): Promise<T> {
  const next = sessionTabQueue.then(fn, fn);
  sessionTabQueue = next.catch(() => {});
  return next;
}

function getExtensionVersion(): string {
  try {
    return chrome.runtime.getManifest().version ?? APP_VERSION;
  } catch {
    return APP_VERSION;
  }
}

export async function configureTrustedSessionStorage(): Promise<void> {
  try {
    await chrome.storage?.session?.setAccessLevel?.({ accessLevel: 'TRUSTED_CONTEXTS' });
  } catch {
    // Ignore on browsers/mocks where setAccessLevel is unavailable
  }
}

export async function getConfig(): Promise<StoredConfig> {
  const raw = await chrome.storage.local.get(LOCAL_CONFIG_KEY);
  const candidate = raw[LOCAL_CONFIG_KEY];
  const parsed = v.safeParse(StoredConfigSchema, candidate);
  if (parsed.success) {
    const version = getExtensionVersion();
    if (parsed.output.updateState.currentVersion !== version) {
      parsed.output.updateState.currentVersion = version;
    }
    return parsed.output;
  }
  const fresh = createDefaultConfig(getExtensionVersion());
  await chrome.storage.local.set({ [LOCAL_CONFIG_KEY]: fresh });
  return fresh;
}

export async function saveConfig(config: StoredConfig): Promise<void> {
  await enqueueConfigOp(async () => {
    await chrome.storage.local.set({ [LOCAL_CONFIG_KEY]: config });
  });
}

export async function updateConfig(
  mutator: (current: StoredConfig) => StoredConfig,
): Promise<StoredConfig> {
  return enqueueConfigOp(async () => {
    const current = await getConfig();
    const next = mutator(structuredClone(current));
    await chrome.storage.local.set({ [LOCAL_CONFIG_KEY]: next });
    return next;
  });
}

export function mergeActivityLogEntry(
  existingLog: readonly ActivityEntry[],
  entry: Omit<ActivityEntry, 'id'>,
  dedupWindowMs: number = scoringPolicy.activityLog.dedupWindowMs,
  maxEntries: number = MAX_ACTIVITY_LOG_ENTRIES,
): { log: ActivityEntry[]; deduplicated: boolean } {
  const idx = existingLog.findIndex(
    (item) =>
      item.etldPlusOne === entry.etldPlusOne &&
      item.verdict === entry.verdict &&
      item.topSignalKey === entry.topSignalKey &&
      Math.abs(entry.timestamp - item.timestamp) <= dedupWindowMs,
  );

  if (idx >= 0) {
    const prev = existingLog[idx]!;
    const updatedItem: ActivityEntry = {
      ...prev,
      timestamp: Math.max(prev.timestamp, entry.timestamp),
      riskScore: Math.max(prev.riskScore, entry.riskScore),
    };
    const rest = existingLog.filter((_, i) => i !== idx);
    return {
      log: [updatedItem, ...rest].slice(0, maxEntries),
      deduplicated: true,
    };
  }

  const item: ActivityEntry = {
    id: `${entry.timestamp}-${Math.random().toString(36).slice(2, 8)}`,
    ...entry,
  };
  return {
    log: [item, ...existingLog].slice(0, maxEntries),
    deduplicated: false,
  };
}

export async function appendActivityLog(entry: Omit<ActivityEntry, 'id'>): Promise<void> {
  await updateConfig((cfg) => {
    const merged = mergeActivityLogEntry(cfg.activityLog, entry);
    cfg.activityLog = merged.log;
    if (!merged.deduplicated) {
      if (entry.verdict === 'blocked' || entry.verdict === 'danger') {
        cfg.stats.threatsBlockedTotal++;
      } else if (entry.verdict === 'caution') {
        cfg.stats.warningsShownTotal++;
      }
    }
    return cfg;
  });
}

export async function incrementScriptsBlocked(tabId: number, delta = 1): Promise<void> {
  if (tabId >= 0) {
    await enqueueSessionTabOp(async () => {
      const raw = await chrome.storage.session.get(SESSION_TAB_BLOCKED_KEY);
      const map = (raw[SESSION_TAB_BLOCKED_KEY] as Record<string, number> | undefined) ?? {};
      map[String(tabId)] = (map[String(tabId)] ?? 0) + delta;
      await chrome.storage.session.set({ [SESSION_TAB_BLOCKED_KEY]: map });
    });
  }
  pendingScriptsBlockedDelta += delta;
  if (flushScriptsTimer) clearTimeout(flushScriptsTimer);
  flushScriptsTimer = setTimeout(() => {
    const toFlush = pendingScriptsBlockedDelta;
    pendingScriptsBlockedDelta = 0;
    flushScriptsTimer = null;
    if (toFlush <= 0) return;
    void updateConfig((cfg) => {
      cfg.stats.scriptsBlockedTotal += toFlush;
      return cfg;
    });
  }, 400);
}

export async function getTabBlockedCount(tabId: number): Promise<number> {
  const raw = await chrome.storage.session.get(SESSION_TAB_BLOCKED_KEY);
  const map = (raw[SESSION_TAB_BLOCKED_KEY] as Record<string, number> | undefined) ?? {};
  return map[String(tabId)] ?? 0;
}

export async function getTabAnalysis(tabId: number): Promise<AnalysisResult | null> {
  const raw = await chrome.storage.session.get(SESSION_TAB_ANALYSIS_KEY);
  const map = (raw[SESSION_TAB_ANALYSIS_KEY] as Record<string, AnalysisResult> | undefined) ?? {};
  return map[String(tabId)] ?? null;
}

export async function setTabAnalysis(tabId: number, result: AnalysisResult): Promise<void> {
  await enqueueSessionTabOp(async () => {
    const raw = await chrome.storage.session.get(SESSION_TAB_ANALYSIS_KEY);
    const map = (raw[SESSION_TAB_ANALYSIS_KEY] as Record<string, AnalysisResult> | undefined) ?? {};
    map[String(tabId)] = result;
    await chrome.storage.session.set({ [SESSION_TAB_ANALYSIS_KEY]: map });
  });
}

export interface TabAnalysisOverwriteOptions {
  allowPolicyOverride?: boolean;
  protectionDisabled?: boolean;
}

export function shouldOverwriteTabAnalysis(
  existing: AnalysisResult | null,
  incoming: AnalysisResult,
  options: TabAnalysisOverwriteOptions = {},
): boolean {
  if (!existing) return true;
  if (existing.url !== incoming.url) return true;
  if (incoming.scanPhase === 'full_dom') return true;
  if (existing.scanPhase === 'url_only') return true;
  if (options.protectionDisabled) return true;

  if (options.allowPolicyOverride) {
    const isPolicyOrBypass =
      incoming.verdict === 'blocked' ||
      incoming.signals.some((s) => s.layer === 'policy') ||
      incoming.bypassedUntil !== undefined;
    if (isPolicyOrBypass) return true;
  }

  return false;
}

export async function setTabAnalysisIfFresher(
  tabId: number,
  result: AnalysisResult,
  options: TabAnalysisOverwriteOptions = {},
): Promise<{ saved: boolean; active: AnalysisResult }> {
  return enqueueSessionTabOp(async () => {
    const existing = await getTabAnalysis(tabId);
    if (!shouldOverwriteTabAnalysis(existing, result, options)) {
      return { saved: false, active: existing! };
    }
    const raw = await chrome.storage.session.get(SESSION_TAB_ANALYSIS_KEY);
    const map = (raw[SESSION_TAB_ANALYSIS_KEY] as Record<string, AnalysisResult> | undefined) ?? {};
    map[String(tabId)] = result;
    await chrome.storage.session.set({ [SESSION_TAB_ANALYSIS_KEY]: map });
    return { saved: true, active: result };
  });
}

export async function getTabLastSafeUrl(tabId: number): Promise<string | null> {
  const raw = await chrome.storage.session.get(SESSION_TAB_SAFE_URL_KEY);
  const map = (raw[SESSION_TAB_SAFE_URL_KEY] as Record<string, string> | undefined) ?? {};
  return map[String(tabId)] ?? null;
}

export async function setTabLastSafeUrl(tabId: number, url: string): Promise<void> {
  if (tabId < 0) return;
  await enqueueSessionTabOp(async () => {
    const raw = await chrome.storage.session.get(SESSION_TAB_SAFE_URL_KEY);
    const map = (raw[SESSION_TAB_SAFE_URL_KEY] as Record<string, string> | undefined) ?? {};
    map[String(tabId)] = url;
    await chrome.storage.session.set({ [SESSION_TAB_SAFE_URL_KEY]: map });
  });
}

export async function getTabLastCommittedUrl(tabId: number): Promise<string | null> {
  if (tabId < 0) return null;
  const raw = await chrome.storage.session.get(SESSION_TAB_COMMITTED_KEY);
  const map = (raw[SESSION_TAB_COMMITTED_KEY] as Record<string, string> | undefined) ?? {};
  return map[String(tabId)] ?? null;
}

export async function setTabLastCommittedUrl(tabId: number, url: string): Promise<void> {
  if (tabId < 0) return;
  await enqueueSessionTabOp(async () => {
    const raw = await chrome.storage.session.get(SESSION_TAB_COMMITTED_KEY);
    const map = (raw[SESSION_TAB_COMMITTED_KEY] as Record<string, string> | undefined) ?? {};
    map[String(tabId)] = url;
    await chrome.storage.session.set({ [SESSION_TAB_COMMITTED_KEY]: map });
  });
}

export async function getTabBlockContext(tabId: number): Promise<TabBlockContext | null> {
  const raw = await chrome.storage.session.get(SESSION_TAB_BLOCK_CTX_KEY);
  const map = (raw[SESSION_TAB_BLOCK_CTX_KEY] as Record<string, TabBlockContext> | undefined) ?? {};
  return map[String(tabId)] ?? null;
}

export async function setTabBlockContext(tabId: number, ctx: TabBlockContext): Promise<void> {
  if (tabId < 0) return;
  await enqueueSessionTabOp(async () => {
    const raw = await chrome.storage.session.get(SESSION_TAB_BLOCK_CTX_KEY);
    const map =
      (raw[SESSION_TAB_BLOCK_CTX_KEY] as Record<string, TabBlockContext> | undefined) ?? {};
    map[String(tabId)] = ctx;
    await chrome.storage.session.set({ [SESSION_TAB_BLOCK_CTX_KEY]: map });
  });
}

export async function setSessionBlockedUrl(
  url: string,
  result: AnalysisResult,
  ttlMs: number = SESSION_BLOCK_CACHE_TTL_MS,
): Promise<void> {
  await enqueueSessionTabOp(async () => {
    const raw = await chrome.storage.session.get(SESSION_BLOCKED_URLS_KEY);
    const map =
      (raw[SESSION_BLOCKED_URLS_KEY] as Record<string, CachedBlockedEntry> | undefined) ?? {};
    const now = Date.now();
    const cleaned: Record<string, CachedBlockedEntry> = {};
    for (const [k, entry] of Object.entries(map)) {
      if (entry && entry.expiresAt > now) cleaned[k] = entry;
    }
    cleaned[url] = { result, expiresAt: now + ttlMs };
    await chrome.storage.session.set({ [SESSION_BLOCKED_URLS_KEY]: cleaned });
  });
}

export async function getSessionBlockedUrl(
  url: string,
  now: number = Date.now(),
): Promise<AnalysisResult | null> {
  const raw = await chrome.storage.session.get(SESSION_BLOCKED_URLS_KEY);
  const map =
    (raw[SESSION_BLOCKED_URLS_KEY] as Record<string, CachedBlockedEntry> | undefined) ?? {};
  const entry = map[url];
  if (!entry || entry.expiresAt <= now) return null;
  return entry.result;
}

export async function clearSessionBlockedForHost(hostname: string): Promise<void> {
  const lower = hostname.trim().toLowerCase();
  if (!lower) return;
  await enqueueSessionTabOp(async () => {
    const raw = await chrome.storage.session.get(SESSION_BLOCKED_URLS_KEY);
    const map =
      (raw[SESSION_BLOCKED_URLS_KEY] as Record<string, CachedBlockedEntry> | undefined) ?? {};
    let changed = false;
    for (const [u, entry] of Object.entries(map)) {
      const entryHost = entry?.result?.hostname?.toLowerCase() ?? '';
      const entryEtld = entry?.result?.etldPlusOne?.toLowerCase() ?? '';
      if (
        entryHost === lower ||
        entryHost.endsWith(`.${lower}`) ||
        entryEtld === lower ||
        lower.endsWith(`.${entryEtld}`)
      ) {
        delete map[u];
        changed = true;
      }
    }
    if (changed) {
      await chrome.storage.session.set({ [SESSION_BLOCKED_URLS_KEY]: map });
    }
  });
}

export async function clearAllSessionBlockedUrls(): Promise<void> {
  await enqueueSessionTabOp(async () => {
    await chrome.storage.session.remove(SESSION_BLOCKED_URLS_KEY);
  });
}

export async function deleteTabState(tabId: number): Promise<void> {
  await enqueueSessionTabOp(async () => {
    const raw = await chrome.storage.session.get([
      SESSION_TAB_ANALYSIS_KEY,
      SESSION_TAB_BLOCKED_KEY,
      SESSION_TAB_SAFE_URL_KEY,
      SESSION_TAB_COMMITTED_KEY,
      SESSION_TAB_BLOCK_CTX_KEY,
    ]);
    const analysisMap =
      (raw[SESSION_TAB_ANALYSIS_KEY] as Record<string, AnalysisResult> | undefined) ?? {};
    const blockedMap = (raw[SESSION_TAB_BLOCKED_KEY] as Record<string, number> | undefined) ?? {};
    const safeUrlMap = (raw[SESSION_TAB_SAFE_URL_KEY] as Record<string, string> | undefined) ?? {};
    const committedUrlMap =
      (raw[SESSION_TAB_COMMITTED_KEY] as Record<string, string> | undefined) ?? {};
    const blockCtxMap =
      (raw[SESSION_TAB_BLOCK_CTX_KEY] as Record<string, TabBlockContext> | undefined) ?? {};

    delete analysisMap[String(tabId)];
    delete blockedMap[String(tabId)];
    delete safeUrlMap[String(tabId)];
    delete committedUrlMap[String(tabId)];
    delete blockCtxMap[String(tabId)];

    await chrome.storage.session.set({
      [SESSION_TAB_ANALYSIS_KEY]: analysisMap,
      [SESSION_TAB_BLOCKED_KEY]: blockedMap,
      [SESSION_TAB_SAFE_URL_KEY]: safeUrlMap,
      [SESSION_TAB_COMMITTED_KEY]: committedUrlMap,
      [SESSION_TAB_BLOCK_CTX_KEY]: blockCtxMap,
    });
  });
}

export async function getSessionBypasses(
  now: number = Date.now(),
): Promise<Record<string, number>> {
  const raw = await chrome.storage.session.get(SESSION_BYPASSES_KEY);
  const map = (raw[SESSION_BYPASSES_KEY] as Record<string, number> | undefined) ?? {};
  const active: Record<string, number> = {};
  let changed = false;
  for (const [host, exp] of Object.entries(map)) {
    if (typeof exp === 'number' && exp > now) {
      active[host] = exp;
    } else {
      changed = true;
    }
  }
  if (changed) {
    await chrome.storage.session.set({ [SESSION_BYPASSES_KEY]: active });
  }
  return active;
}

export async function addSessionBypass(
  hostname: string,
  ttlMs: number = SESSION_BYPASS_TTL_MS,
): Promise<number> {
  const lower = hostname.trim().toLowerCase();
  const expiresAt = Date.now() + ttlMs;
  const active = await getSessionBypasses();
  active[lower] = expiresAt;
  await chrome.storage.session.set({ [SESSION_BYPASSES_KEY]: active });
  await clearSessionBlockedForHost(lower);
  return expiresAt;
}

export async function getPinUnlockUntil(now: number = Date.now()): Promise<number | null> {
  const raw = await chrome.storage.session.get(SESSION_PIN_UNLOCK_KEY);
  const until = raw[SESSION_PIN_UNLOCK_KEY];
  return typeof until === 'number' && until > now ? until : null;
}

export async function isPinSessionUnlocked(now: number = Date.now()): Promise<boolean> {
  return (await getPinUnlockUntil(now)) !== null;
}

export async function unlockPinSession(ttlMs: number = PIN_UNLOCK_WINDOW_MS): Promise<number> {
  const until = Date.now() + ttlMs;
  await chrome.storage.session.set({ [SESSION_PIN_UNLOCK_KEY]: until });
  return until;
}

export async function lockPinSession(): Promise<void> {
  await chrome.storage.session.remove(SESSION_PIN_UNLOCK_KEY);
}

/**
 * Unconditional Service-Worker PIN gate for admin operations (disable PIN, change PIN,
 * modify protected-action policies, import config). Fails closed if hash/salt is corrupt.
 */
export async function assertPinRequiredAlways(): Promise<void> {
  const cfg = await getConfig();
  if (!cfg.pinAuth.enabled) return;
  if (!cfg.pinAuth.hash || !cfg.pinAuth.salt) {
    throw new Error('PIN_REQUIRED');
  }
  const unlocked = await isPinSessionUnlocked();
  if (!unlocked) {
    throw new Error('PIN_REQUIRED');
  }
  await unlockPinSession(PIN_UNLOCK_WINDOW_MS);
}

/**
 * Authorizes if PIN is disabled OR none of the given protectedActions flags are enabled.
 * Otherwise requires an active unlocked PIN session (fail-closed on missing hash/salt).
 */
export async function assertPinAuthorizedAny(
  actions: readonly ProtectedActionKey[],
): Promise<void> {
  const cfg = await getConfig();
  if (!cfg.pinAuth.enabled) return;
  if (!actions.some((a) => cfg.pinAuth.protectedActions[a])) return;
  if (!cfg.pinAuth.hash || !cfg.pinAuth.salt) {
    throw new Error('PIN_REQUIRED');
  }

  const unlocked = await isPinSessionUnlocked();
  if (!unlocked) {
    throw new Error('PIN_REQUIRED');
  }
  // Slide active unlock window on valid authorized call
  await unlockPinSession(PIN_UNLOCK_WINDOW_MS);
}

/**
 * Service-Worker authoritative PIN authorization guard for privileged RPC mutations.
 */
export async function assertPinAuthorized(action: ProtectedActionKey): Promise<void> {
  await assertPinAuthorizedAny([action]);
}
