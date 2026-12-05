import * as v from 'valibot';
import gbdtModelData from '../../data/models/phishing-gbdt-v1.json';
import brandsData from '../../data/rulesets/brands.json';
import categoriesData from '../../data/rulesets/categories.json';
import threatPatternsData from '../../data/rulesets/threat-patterns.json';
import tldRiskData from '../../data/rulesets/tld-risk.json';
import trustedDomainsData from '../../data/rulesets/trusted-domains.json';
import {
  generateRecoveryCode,
  hashSecret,
  isLockedOut,
  normalizeRecoveryCodeInput,
  recordPinFailure,
  resetPinFailures,
  verifySecret,
} from '../core/crypto/pin-auth';
import { evaluateDownloadRisk, isFreshActiveDownload } from '../core/detectors/download-guard';
import type { GBDTModel } from '../core/detectors/ml-classifier';
import { extractEtldPlusOne, isDomainInList } from '../core/detectors/policy-gate';
import { RedirectChainTracker } from '../core/detectors/redirect-tracker';
import { buildRuntimeThreatSignal } from '../core/detectors/runtime-guard';
import { GuardNetEngine } from '../core/engine/pipeline';
import type { AnalysisResult, BrandRule, CategoryRule, PageSnapshot } from '../core/engine/types';
import { normalizeDomainInput, normalizeText } from '../core/text/normalizer';
import { clearTabBadge, updateTabBadge } from '../platform/badge-manager';
import { reconcileDnrRules } from '../platform/dnr-manager';
import { loadActiveBloomFilter, loadReputationFilter, syncThreatFeed } from '../platform/feed-sync';
import { onMessage, sendMessage } from '../platform/messaging';
import { buildExportBundle, ExportBundleSchema } from '../platform/schemas';
import {
  addSessionBypass,
  appendActivityLog,
  assertPinAuthorized,
  deleteTabState,
  getConfig,
  getSessionBypasses,
  getTabAnalysis,
  getTabBlockedCount,
  incrementScriptsBlocked,
  isPinSessionUnlocked,
  lockPinSession,
  PIN_UNLOCK_WINDOW_MS,
  SESSION_BYPASS_TTL_MS,
  saveConfig,
  setTabAnalysis,
  setTabAnalysisIfFresher,
  unlockPinSession,
  updateConfig,
} from '../platform/storage';
import { checkForAppUpdate } from '../platform/updater';

const ALARM_FEED_SYNC = 'guardnet-daily-feed-sync';
const ALARM_APP_UPDATE = 'guardnet-daily-app-update';
const ALARM_BYPASS_CLEANUP = 'guardnet-bypass-cleanup';

const brands = brandsData as BrandRule[];
const categories = categoriesData as CategoryRule[];
const trustedDomains = trustedDomainsData as string[];
const tldRisk = tldRiskData as Record<string, number>;
const gbdtModel = gbdtModelData as GBDTModel;
const threatPatterns = Object.entries(
  threatPatternsData as Record<string, Array<{ pattern: string; weight: number }>>,
).flatMap(([tag, items]) =>
  items.map((item) => ({ pattern: item.pattern, tag, weight: item.weight })),
);

let enginePromise: Promise<GuardNetEngine> | null = null;
const redirectTracker = new RedirectChainTracker();

function getEngine(): Promise<GuardNetEngine> {
  if (!enginePromise) {
    enginePromise = (async () => {
      const [activeBloom, reputationFilter] = await Promise.all([
        loadActiveBloomFilter(),
        loadReputationFilter(),
      ]);
      await updateConfig((cfg) => {
        cfg.feedState.activeVersion = activeBloom.version;
        cfg.feedState.source = activeBloom.source;
        cfg.feedState.entryCount = activeBloom.entryCount;
        return cfg;
      });
      return new GuardNetEngine({
        brands,
        categories,
        trustedDomains,
        tldRisk,
        threatPatterns,
        gbdtModel,
        bloomFilter: activeBloom.reader,
        reputationFilter,
      });
    })();
  }
  return enginePromise;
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

function buildBlockedPageUrl(tabId: number, targetUrl: string): string {
  return `${chrome.runtime.getURL('blocked.html')}?tabId=${tabId}&target=${encodeURIComponent(targetUrl)}`;
}

async function ensureAlarms(): Promise<void> {
  await chrome.alarms.create(ALARM_FEED_SYNC, { periodInMinutes: 60 * 24 });
  await chrome.alarms.create(ALARM_APP_UPDATE, { periodInMinutes: 60 * 24 });
  await chrome.alarms.create(ALARM_BYPASS_CLEANUP, { periodInMinutes: 1 });
}

export default defineBackground(() => {
  // Synchronous top-level MV3 listener registrations
  chrome.runtime.onInstalled.addListener((details) => {
    void (async () => {
      const cfg = await getConfig();
      const bypasses = await getSessionBypasses();
      await reconcileDnrRules(cfg, categories, bypasses);
      await ensureAlarms();
      await getEngine();
      if (details.reason === 'install' && cfg.settings.protection.feedAutoSync) {
        const res = await syncThreatFeed();
        if (res.newReader) {
          const eng = await getEngine();
          eng.updateBloomFilter(res.newReader);
        }
      }
    })();
  });

  chrome.runtime.onStartup.addListener(() => {
    void (async () => {
      const cfg = await getConfig();
      const bypasses = await getSessionBypasses();
      await reconcileDnrRules(cfg, categories, bypasses);
      await ensureAlarms();
    })();
  });

  chrome.alarms.onAlarm.addListener((alarm) => {
    void (async () => {
      if (alarm.name === ALARM_BYPASS_CLEANUP) {
        const cfg = await getConfig();
        const bypasses = await getSessionBypasses();
        await reconcileDnrRules(cfg, categories, bypasses);
      } else if (alarm.name === ALARM_FEED_SYNC) {
        const cfg = await getConfig();
        if (!cfg.settings.protection.feedAutoSync) return;
        const res = await syncThreatFeed();
        if (res.newReader) {
          const eng = await getEngine();
          eng.updateBloomFilter(res.newReader);
        }
      } else if (alarm.name === ALARM_APP_UPDATE) {
        await checkForAppUpdate(false).catch(() => {});
      }
    })();
  });

  // Phase 1: Pre-navigation Main-Frame Protection
  chrome.webNavigation.onBeforeNavigate.addListener((details) => {
    if (details.frameId !== 0 || details.tabId < 0) return;
    if (details.url.startsWith(chrome.runtime.getURL(''))) return;
    redirectTracker.recordNavigation(details.tabId, details.url, false);

    void (async () => {
      const [engine, cfg, bypasses] = await Promise.all([
        getEngine(),
        getConfig(),
        getSessionBypasses(),
      ]);

      const result = engine.evaluatePhase1(details.url, {
        protection: cfg.settings.protection,
        accessControl: cfg.accessControl,
        sessionBypasses: bypasses,
      });

      if (!result) {
        await clearTabBadge(details.tabId);
        return;
      }

      const { active } = await setTabAnalysisIfFresher(details.tabId, result, {
        allowPolicyOverride: true,
        protectionDisabled: !cfg.settings.protection.phishingDetection,
      });
      await updateTabBadge(details.tabId, active.verdict);

      const shouldRedirect =
        result.verdict === 'blocked' ||
        (result.verdict === 'danger' && cfg.settings.protection.autoBlockCritical);

      if (shouldRedirect) {
        await appendActivityLog({
          timestamp: result.analyzedAt,
          etldPlusOne: result.etldPlusOne,
          verdict: result.verdict,
          riskScore: result.riskScore,
          topSignalKey: result.signals[0]?.i18nKey ?? 'signal.bloom.threatFeedHit',
        });
        await chrome.tabs.update(details.tabId, {
          url: buildBlockedPageUrl(details.tabId, details.url),
        });
      }
    })();
  });

  // SPA client-side route transitions (history.pushState / replaceState)
  chrome.webNavigation.onHistoryStateUpdated.addListener((details) => {
    if (details.frameId !== 0 || details.tabId < 0) return;
    if (details.url.startsWith(chrome.runtime.getURL(''))) return;

    void (async () => {
      const [engine, cfg, bypasses] = await Promise.all([
        getEngine(),
        getConfig(),
        getSessionBypasses(),
      ]);

      const result = engine.evaluatePhase1(details.url, {
        protection: cfg.settings.protection,
        accessControl: cfg.accessControl,
        sessionBypasses: bypasses,
      });

      if (!result) return;

      const { active } = await setTabAnalysisIfFresher(details.tabId, result, {
        allowPolicyOverride: true,
        protectionDisabled: !cfg.settings.protection.phishingDetection,
      });
      await updateTabBadge(details.tabId, active.verdict);

      const shouldRedirect =
        result.verdict === 'blocked' ||
        (result.verdict === 'danger' && cfg.settings.protection.autoBlockCritical);

      if (shouldRedirect) {
        await appendActivityLog({
          timestamp: result.analyzedAt,
          etldPlusOne: result.etldPlusOne,
          verdict: result.verdict,
          riskScore: result.riskScore,
          topSignalKey: result.signals[0]?.i18nKey ?? 'signal.bloom.threatFeedHit',
        });
        await chrome.tabs.update(details.tabId, {
          url: buildBlockedPageUrl(details.tabId, details.url),
        });
      }
    })();
  });

  chrome.webNavigation.onCommitted.addListener((details) => {
    if (details.frameId !== 0 || details.tabId < 0) return;
    if (details.url.startsWith(chrome.runtime.getURL(''))) return;
    const qualifiers = details.transitionQualifiers ?? [];
    const isRedirect =
      qualifiers.includes('server_redirect') || qualifiers.includes('client_redirect');
    redirectTracker.recordNavigation(details.tabId, details.url, isRedirect);
  });

  chrome.tabs.onRemoved.addListener((tabId) => {
    redirectTracker.clearTab(tabId);
    void deleteTabState(tabId);
  });

  if (chrome.downloads?.onCreated) {
    const processedDownloadIds = new Set<number>();

    chrome.downloads.onCreated.addListener((item) => {
      if (!isFreshActiveDownload(item) || processedDownloadIds.has(item.id)) {
        return;
      }
      processedDownloadIds.add(item.id);
      if (processedDownloadIds.size > 500) {
        const oldest = processedDownloadIds.values().next().value;
        if (oldest !== undefined) processedDownloadIds.delete(oldest);
      }

      const targetUrl = item.finalUrl || item.url;
      if (!targetUrl || (!targetUrl.startsWith('http://') && !targetUrl.startsWith('https://'))) {
        return;
      }
      void (async () => {
        const [engine, cfg, bypasses] = await Promise.all([
          getEngine(),
          getConfig(),
          getSessionBypasses(),
        ]);
        if (!cfg.settings.protection.phishingDetection) return;

        const info = extractEtldPlusOne(targetUrl);
        const isLocalhost =
          info.hostname === 'localhost' || info.hostname === '127.0.0.1' || info.hostname === '::1';
        const bypassExp = bypasses[info.hostname];
        const isBypassed = typeof bypassExp === 'number' && bypassExp > Date.now();
        const isTrustedOrWhitelisted =
          isBypassed ||
          engine.isPopularOrTrustedHost(
            info.hostname,
            info.etldPlusOne,
            cfg.accessControl.whitelist,
          );
        // Check strictly whitelist/trusted vs popular separately
        const isWhitelisted =
          isBypassed || isDomainInList(info.hostname, cfg.accessControl.whitelist);

        const decision = evaluateDownloadRisk({
          url: targetUrl,
          filename: item.filename,
          isTrustedOrWhitelisted: isWhitelisted || isDomainInList(info.hostname, trustedDomains),
          isPopularDomain: isTrustedOrWhitelisted,
          isBloomHit: engine.isKnownThreatUrl(targetUrl),
          isAbusedHosting: engine.isAbusedHostingHost(info.hostname),
          tldRiskWeight: engine.getTldRiskWeight(info.publicSuffix),
          isIp: info.isIp,
          isLocalhost,
        });

        if (decision.action === 'allow') return;

        if (decision.action === 'pause' && cfg.settings.protection.autoBlockCritical) {
          await chrome.downloads.pause(item.id).catch(() => {});
        }

        await appendActivityLog({
          timestamp: Date.now(),
          etldPlusOne: info.etldPlusOne || info.hostname,
          verdict: decision.action === 'pause' ? 'danger' : 'caution',
          riskScore: decision.riskScore,
          topSignalKey: decision.i18nKey,
        });

        try {
          const isVi = cfg.settings.language === 'vi';
          const title =
            decision.action === 'pause'
              ? isVi
                ? 'GuardNet đã tạm dừng tệp tải nguy hiểm'
                : 'GuardNet paused a dangerous download'
              : isVi
                ? 'GuardNet: Cảnh báo tệp thực thi tải xuống'
                : 'GuardNet: Executable download warning';
          const message = isVi
            ? `Tệp "${decision.filename}" từ ${decision.domain} có dấu hiệu rủi ro (${decision.riskScore}/100).`
            : `File "${decision.filename}" from ${decision.domain} was flagged (${decision.riskScore}/100).`;
          await chrome.notifications.create(`guardnet-dl-${item.id}`, {
            type: 'basic',
            iconUrl: chrome.runtime.getURL('icons/icon128.png'),
            title,
            message,
            priority: 2,
          });
        } catch {
          // Notifications permission may be unavailable
        }
      })();
    });
  }

  if (chrome.declarativeNetRequest?.onRuleMatchedDebug) {
    chrome.declarativeNetRequest.onRuleMatchedDebug.addListener((info) => {
      const isStaticBlock =
        info.rule.rulesetId === 'malware_miners' ||
        info.rule.rulesetId === 'trackers' ||
        info.rule.rulesetId === 'ads';
      const isDynamicBlock = info.rule.rulesetId === '_dynamic' && info.rule.ruleId >= 2000;
      if ((isStaticBlock || isDynamicBlock) && info.request.tabId >= 0) {
        void incrementScriptsBlocked(info.request.tabId, 1);
      }
    });
  }

  // Typed RPC Messaging Handlers
  onMessage('analyzePageSnapshot', async ({ data: snapshot, sender }) => {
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
    });

    if (tabId >= 0) {
      await setTabAnalysis(tabId, result);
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
      await chrome.tabs.update(tabId, {
        url: buildBlockedPageUrl(tabId, snapshot.url),
      });
    }

    return result;
  });

  onMessage('reportRuntimeThreat', async ({ data, sender }) => {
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
      await setTabAnalysis(tabId, result);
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
      await chrome.tabs.update(tabId, {
        url: buildBlockedPageUrl(tabId, data.url),
      });
    }

    return result;
  });

  onMessage('getTabStatus', async ({ data }) => {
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

    const [existingAnalysis, tabBlockedCount, config, pinUnlocked] = await Promise.all([
      tabId >= 0 ? getTabAnalysis(tabId) : Promise.resolve(null),
      tabId >= 0 ? getTabBlockedCount(tabId) : Promise.resolve(0),
      getConfig(),
      isPinSessionUnlocked(),
    ]);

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
      };
      const snapshot = await requestTabSnapshot(tabId, 800);
      if (snapshot && snapshot.url === activeTabUrl) {
        analysis = engine.evaluatePhase2(snapshot, evalCtx);
      } else {
        analysis = engine.evaluatePhase1(activeTabUrl, evalCtx);
      }
      if (analysis) {
        await setTabAnalysis(tabId, analysis);
        await updateTabBadge(tabId, analysis.verdict);
      }
    }

    return { tabId, analysis, tabBlockedCount, config, pinUnlocked };
  });

  onMessage('rescanActiveTab', async ({ data }) => {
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

    const [config, tabBlockedCount, pinUnlocked, engine, bypasses] = await Promise.all([
      getConfig(),
      tabId >= 0 ? getTabBlockedCount(tabId) : Promise.resolve(0),
      isPinSessionUnlocked(),
      getEngine(),
      getSessionBypasses(),
    ]);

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
        await setTabAnalysis(tabId, analysis);
        await updateTabBadge(tabId, analysis.verdict);

        const shouldRedirect =
          analysis.verdict === 'blocked' ||
          (analysis.verdict === 'danger' && config.settings.protection.autoBlockCritical);
        if (shouldRedirect) {
          await chrome.tabs.update(tabId, {
            url: buildBlockedPageUrl(tabId, snapshot.url),
          });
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
            await chrome.tabs.update(tabId, {
              url: buildBlockedPageUrl(tabId, activeTabUrl),
            });
          }
        }
      }
    }

    return { tabId, analysis, tabBlockedCount, config, pinUnlocked };
  });

  onMessage('getInterstitialData', async ({ data }) => {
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

  onMessage('updateProtectionSettings', async ({ data: partial }) => {
    const current = await getConfig();
    const isDisabling = Object.entries(partial).some(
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
    const bypasses = await getSessionBypasses();
    await reconcileDnrRules(updated, categories, bypasses);
    return updated;
  });

  onMessage('updateUiPreferences', async ({ data: partial }) => {
    return updateConfig((cfg) => {
      if (partial.theme) cfg.settings.theme = partial.theme;
      if (partial.language) cfg.settings.language = partial.language;
      return cfg;
    });
  });

  onMessage('addWhitelistDomain', async ({ data }) => {
    await assertPinAuthorized('editLists');
    const normalized = normalizeDomainInput(data.domain);
    if (!normalized) throw new Error('INVALID_DOMAIN');

    const updated = await updateConfig((cfg) => {
      if (!cfg.accessControl.whitelist.includes(normalized)) {
        cfg.accessControl.whitelist.unshift(normalized);
      }
      cfg.accessControl.blacklist = cfg.accessControl.blacklist.filter((d) => d !== normalized);
      return cfg;
    });
    await reconcileDnrRules(updated, categories, await getSessionBypasses());
    return updated;
  });

  onMessage('removeWhitelistDomain', async ({ data }) => {
    await assertPinAuthorized('editLists');
    const updated = await updateConfig((cfg) => {
      cfg.accessControl.whitelist = cfg.accessControl.whitelist.filter((d) => d !== data.domain);
      return cfg;
    });
    await reconcileDnrRules(updated, categories, await getSessionBypasses());
    return updated;
  });

  onMessage('addBlacklistDomain', async ({ data }) => {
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

  onMessage('removeBlacklistDomain', async ({ data }) => {
    await assertPinAuthorized('editLists');
    const updated = await updateConfig((cfg) => {
      cfg.accessControl.blacklist = cfg.accessControl.blacklist.filter((d) => d !== data.domain);
      return cfg;
    });
    await reconcileDnrRules(updated, categories, await getSessionBypasses());
    return updated;
  });

  onMessage('addBlockedKeyword', async ({ data }) => {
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

  onMessage('removeBlockedKeyword', async ({ data }) => {
    await assertPinAuthorized('editLists');
    return updateConfig((cfg) => {
      cfg.accessControl.blockedKeywords = cfg.accessControl.blockedKeywords.filter(
        (k) => k !== data.keyword,
      );
      return cfg;
    });
  });

  onMessage('toggleBlockedCategory', async ({ data }) => {
    await assertPinAuthorized('editLists');
    const updated = await updateConfig((cfg) => {
      const set = new Set(cfg.accessControl.blockedCategories);
      if (data.enabled) set.add(data.categoryId);
      else set.delete(data.categoryId);
      cfg.accessControl.blockedCategories = Array.from(set);
      return cfg;
    });
    await reconcileDnrRules(updated, categories, await getSessionBypasses());
    return updated;
  });

  onMessage('createSessionBypass', async ({ data }) => {
    await assertPinAuthorized('bypassBlock');
    const expiresAt = await addSessionBypass(data.hostname, SESSION_BYPASS_TTL_MS);
    const cfg = await getConfig();
    await reconcileDnrRules(cfg, categories, await getSessionBypasses());
    return { expiresAt };
  });

  onMessage('clearActivityLog', async () => {
    await assertPinAuthorized('manageData');
    return updateConfig((cfg) => {
      cfg.activityLog = [];
      return cfg;
    });
  });

  onMessage('resetStats', async () => {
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

  onMessage('exportConfig', async () => {
    const cfg = await getConfig();
    return buildExportBundle(cfg);
  });

  onMessage('importConfig', async ({ data }) => {
    await assertPinAuthorized('manageData');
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
    await reconcileDnrRules(updated, categories, await getSessionBypasses());
    return updated;
  });

  onMessage('setupPin', async ({ data }) => {
    const current = await getConfig();
    if (current.pinAuth.enabled) {
      await assertPinAuthorized('manageData');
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

  onMessage('changePin', async ({ data }) => {
    await assertPinAuthorized('manageData');
    if (!/^\d{4,6}$/.test(data.newPin)) {
      throw new Error('INVALID_PIN_FORMAT');
    }
    const pinRecord = await hashSecret(data.newPin);
    return updateConfig((cfg) => {
      cfg.pinAuth.hash = pinRecord.hash;
      cfg.pinAuth.salt = pinRecord.salt;
      cfg.pinAuth.iterations = pinRecord.iterations;
      cfg.pinAuth.failedAttempts = 0;
      cfg.pinAuth.lockedUntil = null;
      return cfg;
    });
  });

  onMessage('disablePin', async () => {
    await assertPinAuthorized('manageData');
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

  onMessage('updateProtectedActions', async ({ data }) => {
    await assertPinAuthorized('manageData');
    return updateConfig((cfg) => {
      cfg.pinAuth.protectedActions = {
        ...cfg.pinAuth.protectedActions,
        ...data,
      };
      return cfg;
    });
  });

  onMessage('verifyPin', async ({ data }) => {
    const cfg = await getConfig();
    if (!cfg.pinAuth.enabled || !cfg.pinAuth.hash || !cfg.pinAuth.salt) {
      await unlockPinSession(PIN_UNLOCK_WINDOW_MS);
      return { ok: true, locked: false, remainingMs: 0, failedAttempts: 0 };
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
      cfg.pinAuth.failedAttempts = reset.failedAttempts;
      cfg.pinAuth.lockedUntil = reset.lockedUntil;
      await saveConfig(cfg);
      await unlockPinSession(PIN_UNLOCK_WINDOW_MS);
      return { ok: true, locked: false, remainingMs: 0, failedAttempts: 0 };
    }

    const nextLock = recordPinFailure(
      { failedAttempts: cfg.pinAuth.failedAttempts, lockedUntil: cfg.pinAuth.lockedUntil },
      now,
    );
    cfg.pinAuth.failedAttempts = nextLock.failedAttempts;
    cfg.pinAuth.lockedUntil = nextLock.lockedUntil;
    await saveConfig(cfg);

    const status = isLockedOut(nextLock, now);
    return {
      ok: false,
      locked: status.locked,
      remainingMs: status.remainingMs,
      failedAttempts: nextLock.failedAttempts,
    };
  });

  onMessage('recoverPinWithCode', async ({ data }) => {
    const cfg = await getConfig();
    if (!cfg.pinAuth.enabled || !cfg.pinAuth.recoveryHash || !cfg.pinAuth.recoverySalt) {
      return { ok: false };
    }
    const normalized = normalizeRecoveryCodeInput(data.recoveryCode);
    const valid = await verifySecret(normalized, {
      hash: cfg.pinAuth.recoveryHash,
      salt: cfg.pinAuth.recoverySalt,
      iterations: cfg.pinAuth.iterations,
    });
    if (!valid) {
      return { ok: false };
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

  onMessage('lockPinNow', async () => {
    await lockPinSession();
    return { ok: true };
  });

  onMessage('syncThreatFeedNow', async () => {
    const res = await syncThreatFeed();
    if (res.newReader) {
      const eng = await getEngine();
      eng.updateBloomFilter(res.newReader);
    }
    return res.feedState;
  });

  onMessage('checkAppUpdateNow', async () => {
    return checkForAppUpdate(true);
  });

  onMessage('openOptionsPage', async ({ data }) => {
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
});
