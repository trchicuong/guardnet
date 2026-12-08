import * as v from 'valibot';
import {
  generateRecoveryCode,
  hashSecret,
  isLockedOut,
  normalizeRecoveryCodeInput,
  recordPinFailure,
  resetPinFailures,
  verifySecret,
} from '../core/crypto/pin-auth';
import { extractEtldPlusOne, isDomainInList } from '../core/detectors/policy-gate';
import { buildRuntimeThreatSignal } from '../core/detectors/runtime-guard';
import { getProfilePolicy } from '../core/engine/scoring';
import type { AnalysisResult, PageSnapshot } from '../core/engine/types';
import { normalizeDomainInput, normalizeText } from '../core/text/normalizer';
import { updateTabBadge } from '../platform/badge-manager';
import { reconcileDnrRules } from '../platform/dnr-manager';
import { syncThreatFeed } from '../platform/feed-sync';
import { onMessage, sendMessage } from '../platform/messaging';
import { buildExportBundle, ExportBundleSchema } from '../platform/schemas';
import {
  addSessionBypass,
  appendActivityLog,
  assertPinAuthorized,
  assertPinAuthorizedAny,
  assertPinRequiredAlways,
  clearAllSessionBlockedUrls,
  clearSessionBlockedForHost,
  getConfig,
  getPinUnlockUntil,
  getSessionBypasses,
  getTabAnalysis,
  getTabBlockedCount,
  isPinSessionUnlocked,
  lockPinSession,
  PIN_UNLOCK_WINDOW_MS,
  SESSION_BYPASS_TTL_MS,
  setTabAnalysisIfFresher,
  unlockPinSession,
  updateConfig,
} from '../platform/storage';
import { checkForAppUpdate } from '../platform/updater';
import { categories, getEngine, redirectTracker } from './engine-loader';
import { cacheTabAnalysis, redirectTabToBlocked, resolveGoBackToSafety } from './navigation-guard';

const PROFILE_RANK = {
  balanced: 0,
  family: 1,
  strict: 2,
} as const;

let pinAuthQueue: Promise<unknown> = Promise.resolve();

function enqueuePinAuthOp<T>(fn: () => Promise<T>): Promise<T> {
  const next = pinAuthQueue.then(fn, fn);
  pinAuthQueue = next.catch(() => {});
  return next;
}

function assertExtensionRuntimeSender(sender: chrome.runtime.MessageSender): void {
  if (sender.id !== chrome.runtime.id) {
    throw new Error('UNAUTHORIZED_SENDER');
  }
}

function assertTrustedExtensionSender(sender: chrome.runtime.MessageSender): void {
  assertExtensionRuntimeSender(sender);
  const extOrigin = chrome.runtime.getURL('').replace(/\/$/, '');
  const senderUrl = sender.url ?? sender.origin ?? '';
  if (!senderUrl.startsWith(extOrigin)) {
    throw new Error('UNAUTHORIZED_SENDER');
  }
}

async function requestTabSnapshot(tabId: number, timeoutMs = 1500): Promise<PageSnapshot | null> {
  if (tabId < 0) return null;
  try {
    return await Promise.race([
      sendMessage('collectCurrentPageSnapshot', undefined, { tabId, frameId: 0 }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs)),
    ]);
  } catch {
    return null;
  }
}

export function registerRpcHandlers(): void {
  onMessage('analyzePageSnapshot', async ({ data: snapshot, sender }) => {
    assertExtensionRuntimeSender(sender);
    const tabId = sender.tab?.id ?? -1;
    const [engine, cfg, bypasses] = await Promise.all([
      getEngine(),
      getConfig(),
      getSessionBypasses(),
    ]);

    const chain = tabId >= 0 ? redirectTracker.getChainContext(tabId, snapshot.url) : null;
    const enrichedSnapshot: PageSnapshot = chain
      ? {
          ...snapshot,
          redirectHops: snapshot.redirectHops ?? chain.redirectHops,
          cameFromShortener: snapshot.cameFromShortener ?? chain.cameFromShortener,
        }
      : snapshot;

    const result = engine.evaluatePhase2(enrichedSnapshot, {
      protection: cfg.settings.protection,
      accessControl: cfg.accessControl,
      sessionBypasses: bypasses,
      profile: cfg.settings.profile,
    });

    if (tabId >= 0) {
      await cacheTabAnalysis(tabId, result);
      await updateTabBadge(tabId, result.verdict);
    }

    if (result.verdict !== 'safe') {
      await appendActivityLog({
        timestamp: result.analyzedAt,
        etldPlusOne: result.etldPlusOne,
        verdict: result.verdict,
        riskScore: result.riskScore,
        topSignalKey: result.signals[0]?.i18nKey ?? 'signal.ml.phishingProbability',
      });
    }

    const shouldRedirect =
      tabId >= 0 &&
      (result.verdict === 'blocked' ||
        (result.verdict === 'danger' && cfg.settings.protection.autoBlockCritical));

    if (shouldRedirect) {
      await redirectTabToBlocked(tabId, snapshot.url, 'post_load', result);
    }

    return result;
  });

  onMessage('reportRuntimeThreat', async ({ data, sender }) => {
    assertExtensionRuntimeSender(sender);
    const tabId = sender.tab?.id ?? -1;
    const [cfg, bypasses] = await Promise.all([getConfig(), getSessionBypasses()]);
    if (!cfg.settings.protection.phishingDetection) return null;

    const info = extractEtldPlusOne(data.url);
    if (!info.hostname) return null;
    if (isDomainInList(info.hostname, cfg.accessControl.whitelist)) return null;
    const bypassExp = bypasses[info.hostname];
    if (typeof bypassExp === 'number' && bypassExp > Date.now()) return null;

    const runtimeSignal = buildRuntimeThreatSignal(data.kind, data.evidence);
    const existing = tabId >= 0 ? await getTabAnalysis(tabId) : null;
    const baseSignals =
      existing && existing.url === data.url
        ? existing.signals.filter((s) => s.id !== runtimeSignal.id)
        : [];
    const signals = [runtimeSignal, ...baseSignals];
    const riskScore = Math.max(
      existing?.url === data.url ? existing.riskScore : 0,
      runtimeSignal.weight,
    );
    const result: AnalysisResult = {
      url: data.url,
      etldPlusOne: info.etldPlusOne,
      hostname: info.hostname,
      verdict: 'danger',
      scanPhase: 'full_dom',
      riskScore,
      safetyScore: Math.max(0, 100 - riskScore),
      mlProbability: existing?.url === data.url ? existing.mlProbability : null,
      signals,
      analyzedAt: Date.now(),
    };

    if (tabId >= 0) {
      await cacheTabAnalysis(tabId, result);
      await updateTabBadge(tabId, result.verdict);
    }

    await appendActivityLog({
      timestamp: result.analyzedAt,
      etldPlusOne: result.etldPlusOne,
      verdict: result.verdict,
      riskScore: result.riskScore,
      topSignalKey: runtimeSignal.i18nKey,
    });

    if (tabId >= 0 && cfg.settings.protection.autoBlockCritical) {
      await redirectTabToBlocked(tabId, data.url, 'post_load', result);
    }

    return result;
  });

  onMessage('getContentUiPrefs', async ({ sender }) => {
    assertExtensionRuntimeSender(sender);
    const cfg = await getConfig();
    return {
      language: cfg.settings.language,
      theme: cfg.settings.theme,
    };
  });

  onMessage('getPinLockoutStatus', async ({ sender }) => {
    assertTrustedExtensionSender(sender);
    const cfg = await getConfig();
    const lock = isLockedOut(
      { failedAttempts: cfg.pinAuth.failedAttempts, lockedUntil: cfg.pinAuth.lockedUntil },
      Date.now(),
    );
    return {
      locked: lock.locked,
      remainingMs: lock.remainingMs,
      failedAttempts: cfg.pinAuth.failedAttempts,
    };
  });

  onMessage('getTabStatus', async ({ data, sender }) => {
    assertTrustedExtensionSender(sender);
    let tabId = data.tabId;
    let activeTabUrl: string | undefined;
    if (tabId === undefined) {
      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
      tabId = activeTab?.id ?? -1;
      activeTabUrl = activeTab?.url;
    } else if (tabId >= 0) {
      const tab = await chrome.tabs.get(tabId).catch(() => null);
      activeTabUrl = tab?.url;
    }

    const [existingAnalysis, tabBlockedCount, config, pinUnlockedUntil] = await Promise.all([
      tabId >= 0 ? getTabAnalysis(tabId) : Promise.resolve(null),
      tabId >= 0 ? getTabBlockedCount(tabId) : Promise.resolve(0),
      getConfig(),
      getPinUnlockUntil(),
    ]);
    const pinUnlocked = pinUnlockedUntil !== null;

    const isSameUrl =
      existingAnalysis !== null && (!activeTabUrl || existingAnalysis.url === activeTabUrl);
    let analysis = isSameUrl ? existingAnalysis : null;

    if (
      !analysis &&
      tabId >= 0 &&
      activeTabUrl &&
      (activeTabUrl.startsWith('http://') || activeTabUrl.startsWith('https://'))
    ) {
      const [engine, bypasses] = await Promise.all([getEngine(), getSessionBypasses()]);
      const evalCtx = {
        protection: config.settings.protection,
        accessControl: config.accessControl,
        sessionBypasses: bypasses,
        profile: config.settings.profile,
      };
      const snapshot = await requestTabSnapshot(tabId, 800);
      if (snapshot && snapshot.url === activeTabUrl) {
        analysis = engine.evaluatePhase2(snapshot, evalCtx);
      } else {
        analysis = engine.evaluatePhase1(activeTabUrl, evalCtx);
      }
      if (analysis) {
        await cacheTabAnalysis(tabId, analysis);
        await updateTabBadge(tabId, analysis.verdict);
      }
    }

    return { tabId, analysis, tabBlockedCount, config, pinUnlocked, pinUnlockedUntil };
  });

  onMessage('rescanActiveTab', async ({ data, sender }) => {
    assertTrustedExtensionSender(sender);
    let tabId = data.tabId;
    let activeTabUrl: string | undefined;
    if (tabId === undefined) {
      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
      tabId = activeTab?.id ?? -1;
      activeTabUrl = activeTab?.url;
    } else if (tabId >= 0) {
      const tab = await chrome.tabs.get(tabId).catch(() => null);
      activeTabUrl = tab?.url;
    }

    const [config, tabBlockedCount, pinUnlockedUntil, engine, bypasses] = await Promise.all([
      getConfig(),
      tabId >= 0 ? getTabBlockedCount(tabId) : Promise.resolve(0),
      getPinUnlockUntil(),
      getEngine(),
      getSessionBypasses(),
    ]);
    const pinUnlocked = pinUnlockedUntil !== null;

    let analysis = tabId >= 0 ? await getTabAnalysis(tabId) : null;
    if (
      tabId >= 0 &&
      activeTabUrl &&
      (activeTabUrl.startsWith('http://') || activeTabUrl.startsWith('https://'))
    ) {
      const evalCtx = {
        protection: config.settings.protection,
        accessControl: config.accessControl,
        sessionBypasses: bypasses,
        profile: config.settings.profile,
      };

      const snapshot = await requestTabSnapshot(tabId, 1500);
      if (snapshot) {
        const chain = redirectTracker.getChainContext(tabId, snapshot.url);
        analysis = engine.evaluatePhase2(
          {
            ...snapshot,
            redirectHops: snapshot.redirectHops ?? chain.redirectHops,
            cameFromShortener: snapshot.cameFromShortener ?? chain.cameFromShortener,
          },
          evalCtx,
        );
        await cacheTabAnalysis(tabId, analysis);
        await updateTabBadge(tabId, analysis.verdict);

        const shouldRedirect =
          analysis.verdict === 'blocked' ||
          (analysis.verdict === 'danger' && config.settings.protection.autoBlockCritical);
        if (shouldRedirect) {
          await redirectTabToBlocked(tabId, snapshot.url, 'post_load', analysis);
        }
      } else {
        const phase1 = engine.evaluatePhase1(activeTabUrl, evalCtx);
        if (phase1) {
          const res = await setTabAnalysisIfFresher(tabId, phase1, {
            allowPolicyOverride: true,
            protectionDisabled: !config.settings.protection.phishingDetection,
          });
          analysis = res.active;
          await updateTabBadge(tabId, analysis.verdict);

          const shouldRedirect =
            analysis.verdict === 'blocked' ||
            (analysis.verdict === 'danger' && config.settings.protection.autoBlockCritical);
          if (shouldRedirect) {
            await redirectTabToBlocked(tabId, activeTabUrl, 'post_load', analysis);
          }
        }
      }
    }

    return { tabId, analysis, tabBlockedCount, config, pinUnlocked, pinUnlockedUntil };
  });

  onMessage('getInterstitialData', async ({ data, sender }) => {
    assertTrustedExtensionSender(sender);
    const [analysis, config, pinUnlocked] = await Promise.all([
      getTabAnalysis(data.tabId),
      getConfig(),
      isPinSessionUnlocked(),
    ]);
    return {
      analysis,
      pinRequiredForBypass: config.pinAuth.enabled && config.pinAuth.protectedActions.bypassBlock,
      pinUnlocked,
      language: config.settings.language,
      theme: config.settings.theme,
    };
  });

  onMessage('goBackToSafety', async ({ data, sender }) => {
    assertTrustedExtensionSender(sender);
    const effectiveTabId = data.tabId >= 0 ? data.tabId : (sender.tab?.id ?? -1);
    return resolveGoBackToSafety(effectiveTabId, data.historyLength);
  });

  onMessage('updateProtectionSettings', async ({ data: partial, sender }) => {
    assertTrustedExtensionSender(sender);
    const current = await getConfig();
    const validKeys = new Set(Object.keys(current.settings.protection));
    const entries = Object.entries(partial);
    for (const [k, val] of entries) {
      if (!validKeys.has(k) || typeof val !== 'boolean') {
        throw new Error('INVALID_PROTECTION_SETTING');
      }
    }
    const isDisabling = entries.some(
      ([k, val]) =>
        val === false &&
        current.settings.protection[k as keyof typeof current.settings.protection] === true,
    );
    if (isDisabling) {
      await assertPinAuthorized('disableProtection');
    }
    const updated = await updateConfig((cfg) => {
      cfg.settings.protection = { ...cfg.settings.protection, ...partial };
      return cfg;
    });
    await clearAllSessionBlockedUrls();
    const bypasses = await getSessionBypasses();
    await reconcileDnrRules(updated, categories, bypasses);
    return updated;
  });

  onMessage('updateUiPreferences', async ({ data: partial, sender }) => {
    assertTrustedExtensionSender(sender);
    return updateConfig((cfg) => {
      if (partial.theme) cfg.settings.theme = partial.theme;
      if (partial.language) cfg.settings.language = partial.language;
      return cfg;
    });
  });

  onMessage('applyProtectionProfile', async ({ data, sender }) => {
    assertTrustedExtensionSender(sender);
    const current = await getConfig();
    const currentProfile = current.settings.profile ?? 'balanced';
    if (PROFILE_RANK[data.profile] < PROFILE_RANK[currentProfile]) {
      await assertPinAuthorized('disableProtection');
    }
    const shouldApplyCats =
      data.enableRecommendedCategories ?? current.settings.applyFamilyCategories ?? true;
    if (data.profile === 'family' && shouldApplyCats) {
      await assertPinAuthorized('editLists');
    }
    const policy = getProfilePolicy(data.profile);
    const updated = await updateConfig((cfg) => {
      cfg.settings.profile = data.profile;
      if (data.enableRecommendedCategories !== undefined) {
        cfg.settings.applyFamilyCategories = data.enableRecommendedCategories;
      }
      if (data.profile === 'family' && shouldApplyCats && policy.recommendedCategories.length > 0) {
        const set = new Set(cfg.accessControl.blockedCategories);
        for (const catId of policy.recommendedCategories) {
          set.add(catId);
        }
        cfg.accessControl.blockedCategories = Array.from(set);
      }
      return cfg;
    });
    await clearAllSessionBlockedUrls();
    await reconcileDnrRules(updated, categories, await getSessionBypasses());
    return updated;
  });

  onMessage('updateFamilyCategoriesPreset', async ({ data, sender }) => {
    assertTrustedExtensionSender(sender);
    const current = await getConfig();
    const currentProfile = current.settings.profile ?? 'balanced';
    const familyCats = getProfilePolicy('family').recommendedCategories;

    if (!data.enabled) {
      if (currentProfile === 'family') {
        await assertPinAuthorizedAny(['editLists', 'bypassBlock']);
      } else {
        await assertPinAuthorized('editLists');
      }
    } else if (currentProfile === 'family') {
      await assertPinAuthorized('editLists');
    }

    const updated = await updateConfig((cfg) => {
      cfg.settings.applyFamilyCategories = data.enabled;
      if ((cfg.settings.profile ?? 'balanced') === 'family') {
        const set = new Set(cfg.accessControl.blockedCategories);
        if (data.enabled) {
          for (const catId of familyCats) set.add(catId);
        } else {
          for (const catId of familyCats) set.delete(catId);
        }
        cfg.accessControl.blockedCategories = Array.from(set);
      }
      return cfg;
    });
    await clearAllSessionBlockedUrls();
    await reconcileDnrRules(updated, categories, await getSessionBypasses());
    return updated;
  });

  onMessage('addWhitelistDomain', async ({ data, sender }) => {
    assertTrustedExtensionSender(sender);
    await assertPinAuthorizedAny(['editLists', 'bypassBlock']);
    const normalized = normalizeDomainInput(data.domain);
    if (!normalized) throw new Error('INVALID_DOMAIN');

    const updated = await updateConfig((cfg) => {
      if (!cfg.accessControl.whitelist.includes(normalized)) {
        cfg.accessControl.whitelist.unshift(normalized);
      }
      cfg.accessControl.blacklist = cfg.accessControl.blacklist.filter((d) => d !== normalized);
      return cfg;
    });
    await clearSessionBlockedForHost(normalized);
    await reconcileDnrRules(updated, categories, await getSessionBypasses());
    return updated;
  });

  onMessage('removeWhitelistDomain', async ({ data, sender }) => {
    assertTrustedExtensionSender(sender);
    await assertPinAuthorized('editLists');
    const updated = await updateConfig((cfg) => {
      cfg.accessControl.whitelist = cfg.accessControl.whitelist.filter((d) => d !== data.domain);
      return cfg;
    });
    await reconcileDnrRules(updated, categories, await getSessionBypasses());
    return updated;
  });

  onMessage('addBlacklistDomain', async ({ data, sender }) => {
    assertTrustedExtensionSender(sender);
    await assertPinAuthorized('editLists');
    const normalized = normalizeDomainInput(data.domain);
    if (!normalized) throw new Error('INVALID_DOMAIN');

    const updated = await updateConfig((cfg) => {
      if (!cfg.accessControl.blacklist.includes(normalized)) {
        cfg.accessControl.blacklist.unshift(normalized);
      }
      cfg.accessControl.whitelist = cfg.accessControl.whitelist.filter((d) => d !== normalized);
      return cfg;
    });
    await reconcileDnrRules(updated, categories, await getSessionBypasses());
    return updated;
  });

  onMessage('removeBlacklistDomain', async ({ data, sender }) => {
    assertTrustedExtensionSender(sender);
    await assertPinAuthorizedAny(['editLists', 'bypassBlock']);
    const updated = await updateConfig((cfg) => {
      cfg.accessControl.blacklist = cfg.accessControl.blacklist.filter((d) => d !== data.domain);
      return cfg;
    });
    await clearSessionBlockedForHost(data.domain);
    await reconcileDnrRules(updated, categories, await getSessionBypasses());
    return updated;
  });

  onMessage('addBlockedKeyword', async ({ data, sender }) => {
    assertTrustedExtensionSender(sender);
    await assertPinAuthorized('editLists');
    const cleaned = normalizeText(data.keyword);
    if (cleaned.length < 3) throw new Error('INVALID_KEYWORD');

    return updateConfig((cfg) => {
      if (!cfg.accessControl.blockedKeywords.includes(cleaned)) {
        cfg.accessControl.blockedKeywords.unshift(cleaned);
      }
      return cfg;
    });
  });

  onMessage('removeBlockedKeyword', async ({ data, sender }) => {
    assertTrustedExtensionSender(sender);
    await assertPinAuthorizedAny(['editLists', 'bypassBlock']);
    const updated = await updateConfig((cfg) => {
      cfg.accessControl.blockedKeywords = cfg.accessControl.blockedKeywords.filter(
        (k) => k !== data.keyword,
      );
      return cfg;
    });
    await clearAllSessionBlockedUrls();
    return updated;
  });

  onMessage('toggleBlockedCategory', async ({ data, sender }) => {
    assertTrustedExtensionSender(sender);
    if (!data.enabled) {
      await assertPinAuthorizedAny(['editLists', 'bypassBlock']);
    } else {
      await assertPinAuthorized('editLists');
    }
    const updated = await updateConfig((cfg) => {
      const set = new Set(cfg.accessControl.blockedCategories);
      if (data.enabled) set.add(data.categoryId);
      else set.delete(data.categoryId);
      cfg.accessControl.blockedCategories = Array.from(set);
      return cfg;
    });
    await clearAllSessionBlockedUrls();
    await reconcileDnrRules(updated, categories, await getSessionBypasses());
    return updated;
  });

  onMessage('createSessionBypass', async ({ data, sender }) => {
    assertTrustedExtensionSender(sender);
    await assertPinAuthorized('bypassBlock');
    const expiresAt = await addSessionBypass(data.hostname, SESSION_BYPASS_TTL_MS);
    const cfg = await getConfig();
    await reconcileDnrRules(cfg, categories, await getSessionBypasses());
    return { expiresAt };
  });

  onMessage('clearActivityLog', async ({ sender }) => {
    assertTrustedExtensionSender(sender);
    await assertPinAuthorized('manageData');
    return updateConfig((cfg) => {
      cfg.activityLog = [];
      return cfg;
    });
  });

  onMessage('resetStats', async ({ sender }) => {
    assertTrustedExtensionSender(sender);
    await assertPinAuthorized('manageData');
    return updateConfig((cfg) => {
      cfg.stats = {
        scriptsBlockedTotal: 0,
        threatsBlockedTotal: 0,
        warningsShownTotal: 0,
        lastResetAt: Date.now(),
      };
      return cfg;
    });
  });

  onMessage('exportConfig', async ({ sender }) => {
    assertTrustedExtensionSender(sender);
    const cfg = await getConfig();
    return buildExportBundle(cfg);
  });

  onMessage('importConfig', async ({ data, sender }) => {
    assertTrustedExtensionSender(sender);
    await assertPinRequiredAlways();
    const raw: unknown = JSON.parse(data.bundleJson);
    const parsed = v.safeParse(ExportBundleSchema, raw);
    if (!parsed.success) {
      throw new Error('INVALID_IMPORT_SCHEMA');
    }
    const bundle = parsed.output;
    const updated = await updateConfig((cfg) => {
      cfg.settings = bundle.settings;
      cfg.accessControl = bundle.accessControl;
      return cfg;
    });
    await clearAllSessionBlockedUrls();
    await reconcileDnrRules(updated, categories, await getSessionBypasses());
    return updated;
  });

  onMessage('setupPin', async ({ data, sender }) => {
    assertTrustedExtensionSender(sender);
    const current = await getConfig();
    if (current.pinAuth.enabled) {
      await assertPinRequiredAlways();
    }
    if (!/^\d{4,6}$/.test(data.pin)) {
      throw new Error('INVALID_PIN_FORMAT');
    }
    const recoveryCode = generateRecoveryCode();
    const [pinRecord, recoveryRecord] = await Promise.all([
      hashSecret(data.pin),
      hashSecret(normalizeRecoveryCodeInput(recoveryCode)),
    ]);

    const updated = await updateConfig((cfg) => {
      cfg.pinAuth = {
        ...cfg.pinAuth,
        enabled: true,
        hash: pinRecord.hash,
        salt: pinRecord.salt,
        iterations: pinRecord.iterations,
        recoveryHash: recoveryRecord.hash,
        recoverySalt: recoveryRecord.salt,
        failedAttempts: 0,
        lockedUntil: null,
      };
      return cfg;
    });
    await unlockPinSession(PIN_UNLOCK_WINDOW_MS);
    return { recoveryCode, config: updated };
  });

  onMessage('changePin', ({ data, sender }) => {
    assertTrustedExtensionSender(sender);
    return enqueuePinAuthOp(async () => {
      const cfg = await getConfig();
      if (!cfg.pinAuth.enabled || !cfg.pinAuth.hash || !cfg.pinAuth.salt) {
        return { ok: false, errorCode: 'WRONG_PIN' as const };
      }

      const now = Date.now();
      const lock = isLockedOut(
        { failedAttempts: cfg.pinAuth.failedAttempts, lockedUntil: cfg.pinAuth.lockedUntil },
        now,
      );
      if (lock.locked) {
        return {
          ok: false,
          locked: true,
          remainingMs: lock.remainingMs,
          errorCode: 'LOCKED' as const,
        };
      }

      const validCurrent = await verifySecret(data.currentPin, {
        hash: cfg.pinAuth.hash,
        salt: cfg.pinAuth.salt,
        iterations: cfg.pinAuth.iterations,
      });
      if (!validCurrent) {
        const nextLock = recordPinFailure(
          { failedAttempts: cfg.pinAuth.failedAttempts, lockedUntil: cfg.pinAuth.lockedUntil },
          now,
        );
        await updateConfig((c) => {
          c.pinAuth.failedAttempts = nextLock.failedAttempts;
          c.pinAuth.lockedUntil = nextLock.lockedUntil;
          return c;
        });
        const status = isLockedOut(nextLock, now);
        return {
          ok: false,
          locked: status.locked,
          remainingMs: status.remainingMs,
          errorCode: status.locked ? ('LOCKED' as const) : ('WRONG_PIN' as const),
        };
      }

      if (!/^\d{4,6}$/.test(data.newPin)) {
        return { ok: false, errorCode: 'INVALID_FORMAT' as const };
      }

      const pinRecord = await hashSecret(data.newPin);
      const reset = resetPinFailures();
      const updated = await updateConfig((c) => {
        c.pinAuth.hash = pinRecord.hash;
        c.pinAuth.salt = pinRecord.salt;
        c.pinAuth.iterations = pinRecord.iterations;
        c.pinAuth.failedAttempts = reset.failedAttempts;
        c.pinAuth.lockedUntil = reset.lockedUntil;
        return c;
      });
      await unlockPinSession(PIN_UNLOCK_WINDOW_MS);
      return { ok: true, config: updated };
    });
  });

  onMessage('disablePin', async ({ sender }) => {
    assertTrustedExtensionSender(sender);
    await assertPinRequiredAlways();
    const updated = await updateConfig((cfg) => {
      cfg.pinAuth.enabled = false;
      cfg.pinAuth.hash = null;
      cfg.pinAuth.salt = null;
      cfg.pinAuth.recoveryHash = null;
      cfg.pinAuth.recoverySalt = null;
      cfg.pinAuth.failedAttempts = 0;
      cfg.pinAuth.lockedUntil = null;
      return cfg;
    });
    await lockPinSession();
    return updated;
  });

  onMessage('updateProtectedActions', async ({ data, sender }) => {
    assertTrustedExtensionSender(sender);
    await assertPinRequiredAlways();
    return updateConfig((cfg) => {
      cfg.pinAuth.protectedActions = {
        ...cfg.pinAuth.protectedActions,
        ...data,
      };
      return cfg;
    });
  });

  onMessage('verifyPin', ({ data, sender }) => {
    assertTrustedExtensionSender(sender);
    return enqueuePinAuthOp(async () => {
      const cfg = await getConfig();
      if (!cfg.pinAuth.enabled) {
        await unlockPinSession(PIN_UNLOCK_WINDOW_MS);
        return { ok: true, locked: false, remainingMs: 0, failedAttempts: 0 };
      }
      if (!cfg.pinAuth.hash || !cfg.pinAuth.salt) {
        return {
          ok: false,
          locked: false,
          remainingMs: 0,
          failedAttempts: cfg.pinAuth.failedAttempts,
        };
      }

      const now = Date.now();
      const lock = isLockedOut(
        { failedAttempts: cfg.pinAuth.failedAttempts, lockedUntil: cfg.pinAuth.lockedUntil },
        now,
      );
      if (lock.locked) {
        return {
          ok: false,
          locked: true,
          remainingMs: lock.remainingMs,
          failedAttempts: cfg.pinAuth.failedAttempts,
        };
      }

      const valid = await verifySecret(data.pin, {
        hash: cfg.pinAuth.hash,
        salt: cfg.pinAuth.salt,
        iterations: cfg.pinAuth.iterations,
      });

      if (valid) {
        const reset = resetPinFailures();
        await updateConfig((c) => {
          c.pinAuth.failedAttempts = reset.failedAttempts;
          c.pinAuth.lockedUntil = reset.lockedUntil;
          return c;
        });
        await unlockPinSession(PIN_UNLOCK_WINDOW_MS);
        return { ok: true, locked: false, remainingMs: 0, failedAttempts: 0 };
      }

      const nextLock = recordPinFailure(
        { failedAttempts: cfg.pinAuth.failedAttempts, lockedUntil: cfg.pinAuth.lockedUntil },
        now,
      );
      await updateConfig((c) => {
        c.pinAuth.failedAttempts = nextLock.failedAttempts;
        c.pinAuth.lockedUntil = nextLock.lockedUntil;
        return c;
      });

      const status = isLockedOut(nextLock, now);
      return {
        ok: false,
        locked: status.locked,
        remainingMs: status.remainingMs,
        failedAttempts: nextLock.failedAttempts,
      };
    });
  });

  onMessage('recoverPinWithCode', ({ data, sender }) => {
    assertTrustedExtensionSender(sender);
    return enqueuePinAuthOp(async () => {
      const cfg = await getConfig();
      if (!cfg.pinAuth.enabled || !cfg.pinAuth.recoveryHash || !cfg.pinAuth.recoverySalt) {
        return { ok: false, locked: false, remainingMs: 0 };
      }

      const now = Date.now();
      const lock = isLockedOut(
        { failedAttempts: cfg.pinAuth.failedAttempts, lockedUntil: cfg.pinAuth.lockedUntil },
        now,
      );
      if (lock.locked) {
        return { ok: false, locked: true, remainingMs: lock.remainingMs };
      }

      const normalized = normalizeRecoveryCodeInput(data.recoveryCode);
      const valid = await verifySecret(normalized, {
        hash: cfg.pinAuth.recoveryHash,
        salt: cfg.pinAuth.recoverySalt,
        iterations: cfg.pinAuth.iterations,
      });
      if (!valid) {
        const nextLock = recordPinFailure(
          { failedAttempts: cfg.pinAuth.failedAttempts, lockedUntil: cfg.pinAuth.lockedUntil },
          now,
        );
        await updateConfig((c) => {
          c.pinAuth.failedAttempts = nextLock.failedAttempts;
          c.pinAuth.lockedUntil = nextLock.lockedUntil;
          return c;
        });
        const status = isLockedOut(nextLock, now);
        return { ok: false, locked: status.locked, remainingMs: status.remainingMs };
      }

      const updated = await updateConfig((c) => {
        c.pinAuth.enabled = false;
        c.pinAuth.hash = null;
        c.pinAuth.salt = null;
        c.pinAuth.recoveryHash = null;
        c.pinAuth.recoverySalt = null;
        c.pinAuth.failedAttempts = 0;
        c.pinAuth.lockedUntil = null;
        return c;
      });
      await lockPinSession();
      return { ok: true, config: updated };
    });
  });

  onMessage('lockPinNow', async ({ sender }) => {
    assertTrustedExtensionSender(sender);
    await lockPinSession();
    return { ok: true };
  });

  onMessage('syncThreatFeedNow', async ({ sender }) => {
    assertTrustedExtensionSender(sender);
    const res = await syncThreatFeed();
    if (res.newReader) {
      const eng = await getEngine();
      eng.updateBloomFilter(res.newReader);
    }
    return res.feedState;
  });

  onMessage('checkAppUpdateNow', async ({ sender }) => {
    assertTrustedExtensionSender(sender);
    return checkForAppUpdate(true);
  });

  onMessage('openOptionsPage', async ({ data, sender }) => {
    assertTrustedExtensionSender(sender);
    const baseUrl = chrome.runtime.getURL('options.html');
    const section = data?.section;
    const targetUrl = section ? `${baseUrl}#${encodeURIComponent(section)}` : baseUrl;

    const existingTabs = await chrome.tabs.query({ url: `${baseUrl}*` });
    const existing = existingTabs[0];
    if (existing && existing.id !== undefined) {
      await chrome.tabs.update(existing.id, { url: targetUrl, active: true });
      if (existing.windowId !== undefined) {
        await chrome.windows.update(existing.windowId, { focused: true }).catch(() => {});
      }
    } else {
      await chrome.tabs.create({ url: targetUrl });
    }
    return { ok: true };
  });
}
