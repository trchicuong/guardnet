import type { CategoryRule } from '../core/engine/types';
import type { StoredConfig } from './schemas';

const DYNAMIC_BLACKLIST_START = 2000;
const DYNAMIC_BLACKLIST_MAX = 4999;
const DYNAMIC_CATEGORY_START = 5000;
const DYNAMIC_CATEGORY_MAX = 29999;
const WHITELIST_EXEMPT_START = 1;
const WHITELIST_EXEMPT_MAX = 999;
const SESSION_BYPASS_START = 1000;
const SESSION_BYPASS_MAX = 1999;

const SUBRESOURCE_TYPES = [
  'script',
  'xmlhttprequest',
  'sub_frame',
  'ping',
  'image',
] as chrome.declarativeNetRequest.ResourceType[];

/**
 * Reconciles MV3 static DNR rulesets, dynamic subresource rules, and session bypass rules.
 * IMPORTANT:
 * - Static `malware_miners` has priority 10.
 * - Whitelist exemption uses `allow` at priority 5 on SUBRESOURCE_TYPES,
 *   exempting `trackers` (priority 2) and `ads` (priority 1) while NEVER disabling `malware_miners`.
 */
export async function reconcileDnrRules(
  config: StoredConfig,
  categories: readonly CategoryRule[],
  sessionBypasses: Record<string, number>,
): Promise<void> {
  const { protection } = config.settings;

  const enableRulesetIds: string[] = [];
  const disableRulesetIds: string[] = [];

  const wantMalware = protection.scriptBlocking && protection.blockMalwareMiners;
  const wantTrackers = protection.scriptBlocking && protection.blockTrackers;
  const wantAds = protection.scriptBlocking && protection.blockAds;
  const wantExfil = protection.phishingDetection;

  (wantMalware ? enableRulesetIds : disableRulesetIds).push('malware_miners');
  (wantTrackers ? enableRulesetIds : disableRulesetIds).push('trackers');
  (wantAds ? enableRulesetIds : disableRulesetIds).push('ads');
  (wantExfil ? enableRulesetIds : disableRulesetIds).push('exfil_sinks');

  await chrome.declarativeNetRequest.updateEnabledRulesets({
    enableRulesetIds,
    disableRulesetIds,
  });

  // Dynamic rules
  const existingDynamic = await chrome.declarativeNetRequest.getDynamicRules();
  const removeRuleIds = existingDynamic.map((r) => r.id);
  const addRules: chrome.declarativeNetRequest.Rule[] = [];

  // 1..999: Whitelist exemption for trackers & ads only (priority 5 < malware_miners priority 10)
  const whitelist = config.accessControl.whitelist.slice(
    0,
    WHITELIST_EXEMPT_MAX - WHITELIST_EXEMPT_START + 1,
  );
  if (whitelist.length > 0) {
    addRules.push({
      id: WHITELIST_EXEMPT_START,
      priority: 5,
      action: { type: 'allow' },
      condition: {
        initiatorDomains: whitelist,
        resourceTypes: SUBRESOURCE_TYPES,
      },
    });
  }

  // 2000..4999: Blacklist subresource blocks (main-frame handled by webNavigation -> blocked.html)
  const blacklist = config.accessControl.blacklist.slice(
    0,
    DYNAMIC_BLACKLIST_MAX - DYNAMIC_BLACKLIST_START + 1,
  );
  blacklist.forEach((domain, idx) => {
    addRules.push({
      id: DYNAMIC_BLACKLIST_START + idx,
      priority: 50,
      action: { type: 'block' },
      condition: {
        requestDomains: [domain],
        resourceTypes: SUBRESOURCE_TYPES,
      },
    });
  });

  // 5000..29999: Enabled Category subresource blocks
  const enabledCats = new Set(config.accessControl.blockedCategories);
  let catId = DYNAMIC_CATEGORY_START;
  for (const cat of categories) {
    if (!enabledCats.has(cat.id)) continue;
    for (const domain of cat.domains) {
      if (catId > DYNAMIC_CATEGORY_MAX) break;
      addRules.push({
        id: catId++,
        priority: 40,
        action: { type: 'block' },
        condition: {
          requestDomains: [domain],
          resourceTypes: SUBRESOURCE_TYPES,
        },
      });
    }
  }

  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds,
    addRules,
  });

  // Session bypass rules (1000..1999) for trackers/ads/category subresources (never malware_miners)
  const existingSession = await chrome.declarativeNetRequest.getSessionRules();
  const removeSessionIds = existingSession.map((r) => r.id);
  const activeHosts = Object.entries(sessionBypasses)
    .filter(([, exp]) => exp > Date.now())
    .map(([host]) => host)
    .slice(0, SESSION_BYPASS_MAX - SESSION_BYPASS_START + 1);

  const addSessionRules: chrome.declarativeNetRequest.Rule[] = activeHosts.map((host, idx) => ({
    id: SESSION_BYPASS_START + idx,
    priority: 45,
    action: { type: 'allow' },
    condition: {
      requestDomains: [host],
      resourceTypes: SUBRESOURCE_TYPES,
    },
  }));

  await chrome.declarativeNetRequest.updateSessionRules({
    removeRuleIds: removeSessionIds,
    addRules: addSessionRules,
  });
}
