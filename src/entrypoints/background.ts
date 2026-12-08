import { registerDownloadMonitor } from '../background/download-monitor';
import { categories, getEngine } from '../background/engine-loader';
import {
  clearNavigationTabMemory,
  handleBeforeNavigate,
  handleCommittedNavigation,
  handleHistoryStateUpdated,
} from '../background/navigation-guard';
import { registerRpcHandlers } from '../background/rpc-handlers';
import { reconcileDnrRules } from '../platform/dnr-manager';
import { syncThreatFeed } from '../platform/feed-sync';
import {
  configureTrustedSessionStorage,
  deleteTabState,
  getConfig,
  getSessionBypasses,
  incrementScriptsBlocked,
} from '../platform/storage';
import { checkForAppUpdate } from '../platform/updater';

const ALARM_FEED_SYNC = 'guardnet-daily-feed-sync';
const ALARM_APP_UPDATE = 'guardnet-daily-app-update';
const ALARM_BYPASS_CLEANUP = 'guardnet-bypass-cleanup';

async function ensureAlarms(): Promise<void> {
  await chrome.alarms.create(ALARM_FEED_SYNC, { periodInMinutes: 60 * 24 });
  await chrome.alarms.create(ALARM_APP_UPDATE, { periodInMinutes: 60 * 24 });
  await chrome.alarms.create(ALARM_BYPASS_CLEANUP, { periodInMinutes: 1 });
}

export default defineBackground(() => {
  void configureTrustedSessionStorage();

  // Synchronous top-level MV3 listener registrations
  chrome.runtime.onInstalled.addListener((details) => {
    void (async () => {
      await configureTrustedSessionStorage();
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
      await configureTrustedSessionStorage();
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

  chrome.webNavigation.onBeforeNavigate.addListener((details) => {
    void handleBeforeNavigate(details);
  });

  chrome.webNavigation.onHistoryStateUpdated.addListener((details) => {
    void handleHistoryStateUpdated(details);
  });

  chrome.webNavigation.onCommitted.addListener((details) => {
    void handleCommittedNavigation(details);
  });

  chrome.tabs.onRemoved.addListener((tabId) => {
    clearNavigationTabMemory(tabId);
    void deleteTabState(tabId);
  });

  registerDownloadMonitor();

  if (chrome.declarativeNetRequest?.onRuleMatchedDebug) {
    chrome.declarativeNetRequest.onRuleMatchedDebug.addListener((info) => {
      const isStaticBlock =
        info.rule.rulesetId === 'malware_miners' ||
        info.rule.rulesetId === 'trackers' ||
        info.rule.rulesetId === 'ads' ||
        info.rule.rulesetId === 'exfil_sinks';
      const isDynamicBlock = info.rule.rulesetId === '_dynamic' && info.rule.ruleId >= 2000;
      if ((isStaticBlock || isDynamicBlock) && info.request.tabId >= 0) {
        void incrementScriptsBlocked(info.request.tabId, 1);
      }
    });
  }

  registerRpcHandlers();
});
