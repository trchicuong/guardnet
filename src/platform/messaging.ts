import { defineExtensionMessaging } from '@webext-core/messaging';
import type { RuntimeThreatKind } from '../core/detectors/runtime-guard';
import type { AnalysisResult, PageSnapshot, ProtectionProfileId } from '../core/engine/types';
import type { ExportBundle, ProtectedActionKey, StoredConfig } from './schemas';

export interface TabStatusPayload {
  tabId: number;
  analysis: AnalysisResult | null;
  tabBlockedCount: number;
  config: StoredConfig;
  pinUnlocked: boolean;
  pinUnlockedUntil: number | null;
}

export interface PinVerifyResponse {
  ok: boolean;
  locked: boolean;
  remainingMs: number;
  failedAttempts: number;
}

export interface ChangePinResponse {
  ok: boolean;
  config?: StoredConfig;
  locked?: boolean;
  remainingMs?: number;
  errorCode?: 'WRONG_PIN' | 'LOCKED' | 'INVALID_FORMAT';
}

export interface ProtocolMap {
  analyzePageSnapshot(snapshot: PageSnapshot): AnalysisResult;
  collectCurrentPageSnapshot(): PageSnapshot;
  reportRuntimeThreat(data: {
    url: string;
    kind: RuntimeThreatKind;
    evidence: string;
  }): AnalysisResult | null;
  getTabStatus(data: { tabId?: number }): TabStatusPayload;
  rescanActiveTab(data: { tabId?: number }): TabStatusPayload;
  getContentUiPrefs(): { language: 'en' | 'vi'; theme: 'light' | 'dark' | 'system' };
  getPinLockoutStatus(): { locked: boolean; remainingMs: number; failedAttempts: number };
  getInterstitialData(data: { tabId: number; targetUrl: string }): {
    analysis: AnalysisResult | null;
    pinRequiredForBypass: boolean;
    pinUnlocked: boolean;
    language: 'en' | 'vi';
    theme: 'light' | 'dark' | 'system';
  };
  updateProtectionSettings(partial: Partial<StoredConfig['settings']['protection']>): StoredConfig;
  updateUiPreferences(
    partial: Partial<Pick<StoredConfig['settings'], 'theme' | 'language'>>,
  ): StoredConfig;
  applyProtectionProfile(data: {
    profile: ProtectionProfileId;
    enableRecommendedCategories?: boolean;
  }): StoredConfig;
  updateFamilyCategoriesPreset(data: { enabled: boolean }): StoredConfig;
  goBackToSafety(data: { tabId: number; historyLength: number }): {
    action: 'history_back' | 'history_go_2' | 'navigated';
    url?: string;
  };
  addWhitelistDomain(data: { domain: string }): StoredConfig;
  removeWhitelistDomain(data: { domain: string }): StoredConfig;
  addBlacklistDomain(data: { domain: string }): StoredConfig;
  removeBlacklistDomain(data: { domain: string }): StoredConfig;
  addBlockedKeyword(data: { keyword: string }): StoredConfig;
  removeBlockedKeyword(data: { keyword: string }): StoredConfig;
  toggleBlockedCategory(data: { categoryId: string; enabled: boolean }): StoredConfig;
  createSessionBypass(data: { hostname: string }): { expiresAt: number };
  clearActivityLog(): StoredConfig;
  resetStats(): StoredConfig;
  exportConfig(): ExportBundle;
  importConfig(data: { bundleJson: string }): StoredConfig;
  setupPin(data: { pin: string }): { recoveryCode: string; config: StoredConfig };
  changePin(data: { currentPin: string; newPin: string }): ChangePinResponse;
  disablePin(): StoredConfig;
  updateProtectedActions(actions: Partial<Record<ProtectedActionKey, boolean>>): StoredConfig;
  verifyPin(data: { pin: string }): PinVerifyResponse;
  recoverPinWithCode(data: { recoveryCode: string }): {
    ok: boolean;
    config?: StoredConfig;
    locked?: boolean;
    remainingMs?: number;
  };
  lockPinNow(): { ok: true };
  syncThreatFeedNow(): StoredConfig['feedState'];
  checkAppUpdateNow(): StoredConfig['updateState'];
  openOptionsPage(data?: { section?: string }): { ok: true };
}

export const { sendMessage, onMessage } = defineExtensionMessaging<ProtocolMap>();
