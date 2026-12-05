import type { VerdictLevel } from '../core/engine/types';

const BADGE_STYLE: Record<VerdictLevel, { text: string; color: string }> = {
  safe: { text: 'OK', color: '#169B48' },
  caution: { text: '!', color: '#D97706' },
  danger: { text: '!', color: '#DC2626' },
  blocked: { text: 'X', color: '#DC2626' },
};

export async function updateTabBadge(tabId: number, verdict: VerdictLevel): Promise<void> {
  if (tabId < 0) return;
  const style = BADGE_STYLE[verdict];
  try {
    await chrome.action.setBadgeText({ tabId, text: style.text });
    await chrome.action.setBadgeBackgroundColor({ tabId, color: style.color });
  } catch {
    // Tab may have already closed
  }
}

export async function clearTabBadge(tabId: number): Promise<void> {
  if (tabId < 0) return;
  try {
    await chrome.action.setBadgeText({ tabId, text: '' });
  } catch {
    // Ignore closed tab errors
  }
}
