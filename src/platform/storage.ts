import * as v from 'valibot';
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
const SESSION_BYPASSES_KEY = 'guardnet_session_bypasses';
const SESSION_PIN_UNLOCK_KEY = 'guardnet_pin_unlocked_until';

export const PIN_UNLOCK_WINDOW_MS = 5 * 60 * 1000; // 5 minutes sliding
export const SESSION_BYPASS_TTL_MS = 15 * 60 * 1000; // 15 minutes
export const MAX_ACTIVITY_LOG_ENTRIES = 200;

function getExtensionVersion(): string {
  try {
    return chrome.runtime.getManifest().version ?? APP_VERSION;
  } catch {
    return APP_VERSION;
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
  await chrome.storage.local.set({ [LOCAL_CONFIG_KEY]: config });
}

export async function updateConfig(
  mutator: (current: StoredConfig) => StoredConfig,
): Promise<StoredConfig> {
  const current = await getConfig();
  const next = mutator(structuredClone(current));
  await saveConfig(next);
  return next;
}

export async function appendActivityLog(entry: Omit<ActivityEntry, 'id'>): Promise<void> {
  await updateConfig((cfg) => {
    const item: ActivityEntry = {
      id: `${entry.timestamp}-${Math.random().toString(36).slice(2, 8)}`,
      ...entry,
    };
    cfg.activityLog = [item, ...cfg.activityLog].slice(0, MAX_ACTIVITY_LOG_ENTRIES);
    if (entry.verdict === 'blocked' || entry.verdict === 'danger') {
      cfg.stats.threatsBlockedTotal++;
    } else if (entry.verdict === 'caution') {
      cfg.stats.warningsShownTotal++;
    }
    return cfg;
  });
}

export async function incrementScriptsBlocked(tabId: number, delta = 1): Promise<void> {
  if (tabId >= 0) {
    const raw = await chrome.storage.session.get(SESSION_TAB_BLOCKED_KEY);
    const map = (raw[SESSION_TAB_BLOCKED_KEY] as Record<string, number> | undefined) ?? {};
    map[String(tabId)] = (map[String(tabId)] ?? 0) + delta;
    await chrome.storage.session.set({ [SESSION_TAB_BLOCKED_KEY]: map });
  }
  await updateConfig((cfg) => {
    cfg.stats.scriptsBlockedTotal += delta;
    return cfg;
  });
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
  const raw = await chrome.storage.session.get(SESSION_TAB_ANALYSIS_KEY);
  const map = (raw[SESSION_TAB_ANALYSIS_KEY] as Record<string, AnalysisResult> | undefined) ?? {};
  map[String(tabId)] = result;
  await chrome.storage.session.set({ [SESSION_TAB_ANALYSIS_KEY]: map });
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
  const existing = await getTabAnalysis(tabId);
  if (!shouldOverwriteTabAnalysis(existing, result, options)) {
    return { saved: false, active: existing! };
  }
  await setTabAnalysis(tabId, result);
  return { saved: true, active: result };
}

export async function deleteTabState(tabId: number): Promise<void> {
  const raw = await chrome.storage.session.get([SESSION_TAB_ANALYSIS_KEY, SESSION_TAB_BLOCKED_KEY]);
  const analysisMap =
    (raw[SESSION_TAB_ANALYSIS_KEY] as Record<string, AnalysisResult> | undefined) ?? {};
  const blockedMap = (raw[SESSION_TAB_BLOCKED_KEY] as Record<string, number> | undefined) ?? {};
  delete analysisMap[String(tabId)];
  delete blockedMap[String(tabId)];
  await chrome.storage.session.set({
    [SESSION_TAB_ANALYSIS_KEY]: analysisMap,
    [SESSION_TAB_BLOCKED_KEY]: blockedMap,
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
  return expiresAt;
}

export async function isPinSessionUnlocked(now: number = Date.now()): Promise<boolean> {
  const raw = await chrome.storage.session.get(SESSION_PIN_UNLOCK_KEY);
  const until = raw[SESSION_PIN_UNLOCK_KEY];
  return typeof until === 'number' && until > now;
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
 * Service-Worker authoritative PIN authorization guard for privileged RPC mutations.
 */
export async function assertPinAuthorized(action: ProtectedActionKey): Promise<void> {
  const cfg = await getConfig();
  if (!cfg.pinAuth.enabled) return;
  if (!cfg.pinAuth.protectedActions[action]) return;

  const unlocked = await isPinSessionUnlocked();
  if (!unlocked) {
    throw new Error('PIN_REQUIRED');
  }
  // Slide active unlock window on valid authorized call
  await unlockPinSession(PIN_UNLOCK_WINDOW_MS);
}
