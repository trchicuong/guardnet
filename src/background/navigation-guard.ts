import type { AnalysisResult } from '../core/engine/types';
import { updateTabBadge } from '../platform/badge-manager';
import { getSafeNewTabUrl } from '../platform/browser-env';
import {
  appendActivityLog,
  getConfig,
  getSessionBlockedUrl,
  getSessionBypasses,
  getTabBlockContext,
  getTabLastCommittedUrl,
  getTabLastSafeUrl,
  setSessionBlockedUrl,
  setTabAnalysis,
  setTabAnalysisIfFresher,
  setTabBlockContext,
  setTabLastCommittedUrl,
  setTabLastSafeUrl,
} from '../platform/storage';
import { getEngine, redirectTracker } from './engine-loader';

const lastCommittedUrlByTab = new Map<number, string>();

export function buildBlockedPageUrl(tabId: number, targetUrl: string): string {
  return `${chrome.runtime.getURL('blocked.html')}?tabId=${tabId}&target=${encodeURIComponent(targetUrl)}`;
}

export async function redirectTabToBlocked(
  tabId: number,
  targetUrl: string,
  blockPhase: 'pre_nav' | 'post_load',
  result: AnalysisResult,
): Promise<void> {
  if (tabId < 0) return;
  const safeReturnUrl = await getTabLastSafeUrl(tabId);
  const chain = redirectTracker.getChainContext(tabId, targetUrl);
  await setSessionBlockedUrl(targetUrl, result);
  await setTabBlockContext(tabId, {
    targetUrl,
    blockPhase,
    safeReturnUrl: safeReturnUrl && safeReturnUrl !== targetUrl ? safeReturnUrl : null,
    redirectHops: chain.redirectHops,
    blockedAt: Date.now(),
  });
  await chrome.tabs
    .update(tabId, {
      url: buildBlockedPageUrl(tabId, targetUrl),
    })
    .catch(() => {});
}

export function clearNavigationTabMemory(tabId: number): void {
  lastCommittedUrlByTab.delete(tabId);
  redirectTracker.clearTab(tabId);
}

export async function handleBeforeNavigate(details: {
  tabId: number;
  frameId: number;
  url: string;
}): Promise<void> {
  if (details.frameId !== 0 || details.tabId < 0) return;
  if (details.url.startsWith(chrome.runtime.getURL(''))) return;

  redirectTracker.recordNavigation(details.tabId, details.url, false);

  const [engine, cfg, bypasses, cachedBlock] = await Promise.all([
    getEngine(),
    getConfig(),
    getSessionBypasses(),
    getSessionBlockedUrl(details.url),
  ]);

  const result = engine.evaluatePhase1(details.url, {
    protection: cfg.settings.protection,
    accessControl: cfg.accessControl,
    sessionBypasses: bypasses,
    profile: cfg.settings.profile,
  });

  if (!result) return;

  const isBypassedOrAllowed =
    result.signals.some((s) => s.id === 'policy.whitelist' || s.id === 'policy.session_bypass') ||
    !cfg.settings.protection.phishingDetection;

  // Enforce cached Phase 2 block in Phase 1 if user hits browser Back into a previously blocked URL
  const effectiveResult =
    !isBypassedOrAllowed &&
    result.verdict !== 'blocked' &&
    cachedBlock &&
    (cachedBlock.verdict === 'blocked' ||
      (cachedBlock.verdict === 'danger' && cfg.settings.protection.autoBlockCritical))
      ? cachedBlock
      : result;

  const { active } = await setTabAnalysisIfFresher(details.tabId, effectiveResult, {
    allowPolicyOverride: true,
    protectionDisabled: !cfg.settings.protection.phishingDetection,
  });
  await updateTabBadge(details.tabId, active.verdict);

  const shouldRedirect =
    effectiveResult.verdict === 'blocked' ||
    (effectiveResult.verdict === 'danger' && cfg.settings.protection.autoBlockCritical);

  if (shouldRedirect) {
    if (effectiveResult !== cachedBlock) {
      await appendActivityLog({
        timestamp: effectiveResult.analyzedAt,
        etldPlusOne: effectiveResult.etldPlusOne,
        verdict: effectiveResult.verdict,
        riskScore: effectiveResult.riskScore,
        topSignalKey: effectiveResult.signals[0]?.i18nKey ?? 'signal.bloom.threatFeedHit',
      });
    }
    await redirectTabToBlocked(details.tabId, details.url, 'pre_nav', effectiveResult);
  }
}

export async function handleHistoryStateUpdated(details: {
  tabId: number;
  frameId: number;
  url: string;
}): Promise<void> {
  if (details.frameId !== 0 || details.tabId < 0) return;
  if (details.url.startsWith(chrome.runtime.getURL(''))) return;

  const [engine, cfg, bypasses] = await Promise.all([
    getEngine(),
    getConfig(),
    getSessionBypasses(),
  ]);

  const result = engine.evaluatePhase1(details.url, {
    protection: cfg.settings.protection,
    accessControl: cfg.accessControl,
    sessionBypasses: bypasses,
    profile: cfg.settings.profile,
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
    await redirectTabToBlocked(details.tabId, details.url, 'post_load', result);
  }
}

export async function handleCommittedNavigation(details: {
  tabId: number;
  frameId: number;
  url: string;
  transitionQualifiers?: string[];
}): Promise<void> {
  if (details.frameId !== 0 || details.tabId < 0) return;
  if (details.url.startsWith(chrome.runtime.getURL(''))) return;

  const qualifiers = details.transitionQualifiers ?? [];
  const isRedirect =
    qualifiers.includes('server_redirect') || qualifiers.includes('client_redirect');
  redirectTracker.recordNavigation(details.tabId, details.url, isRedirect);

  if (details.url.startsWith('http://') || details.url.startsWith('https://')) {
    const prev =
      lastCommittedUrlByTab.get(details.tabId) ?? (await getTabLastCommittedUrl(details.tabId));
    if (prev && prev !== details.url && !isRedirect) {
      const prevBlocked = await getSessionBlockedUrl(prev);
      if (!prevBlocked) {
        await setTabLastSafeUrl(details.tabId, prev);
      }
    }
    lastCommittedUrlByTab.set(details.tabId, details.url);
    await setTabLastCommittedUrl(details.tabId, details.url);
  }
}

export async function markUrlSafeIfClean(tabId: number, result: AnalysisResult): Promise<void> {
  if (tabId < 0) return;
  if (
    (result.verdict === 'safe' || result.verdict === 'caution') &&
    (result.url.startsWith('http://') || result.url.startsWith('https://'))
  ) {
    await setTabLastSafeUrl(tabId, result.url);
  }
}

export async function resolveGoBackToSafety(
  tabId: number,
  historyLength: number,
): Promise<{ action: 'history_back' | 'history_go_2' | 'navigated'; url?: string }> {
  const blockCtx = tabId >= 0 ? await getTabBlockContext(tabId) : null;
  const fallbackSafeUrl = tabId >= 0 ? await getTabLastSafeUrl(tabId) : null;
  const safeUrl = blockCtx?.safeReturnUrl ?? fallbackSafeUrl ?? null;
  const fallbackNewTab = getSafeNewTabUrl();

  if (blockCtx?.blockPhase === 'pre_nav') {
    if (historyLength > 1) {
      return { action: 'history_back', url: safeUrl ?? undefined };
    }
    if (tabId >= 0 && safeUrl) {
      await chrome.tabs.update(tabId, { url: safeUrl }).catch(() => {});
      return { action: 'navigated', url: safeUrl };
    }
    if (tabId >= 0) {
      await chrome.tabs.update(tabId, { url: fallbackNewTab }).catch(() => {});
    }
    return { action: 'navigated', url: fallbackNewTab };
  }

  // Post-load block (Phase 2 DOM/Category/ML/Runtime): jump cleanly past the blocked URL in history
  if (tabId >= 0 && safeUrl) {
    await chrome.tabs.update(tabId, { url: safeUrl }).catch(() => {});
    return { action: 'navigated', url: safeUrl };
  }

  if (historyLength >= 3 && (blockCtx?.redirectHops ?? 0) === 0) {
    return { action: 'history_go_2' };
  }

  if (tabId >= 0) {
    await chrome.tabs.update(tabId, { url: fallbackNewTab }).catch(() => {});
  }
  return { action: 'navigated', url: fallbackNewTab };
}

export async function cacheTabAnalysis(tabId: number, result: AnalysisResult): Promise<void> {
  await setTabAnalysis(tabId, result);
  await markUrlSafeIfClean(tabId, result);
}
