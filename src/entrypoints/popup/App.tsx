import {
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Filter,
  Layers,
  Lock,
  Moon,
  RefreshCw,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Sun,
  Unlock,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { matchesDomain } from '../../core/detectors/policy-gate';
import { sendMessage, type TabStatusPayload } from '../../platform/messaging';
import type { ProtectedActionKey, StoredConfig } from '../../platform/schemas';
import { Badge, verdictToTone } from '../../ui/components/Badge';
import { Button } from '../../ui/components/Button';
import { Card } from '../../ui/components/Card';
import { PinPromptModal } from '../../ui/components/PinPromptModal';
import { SignalList } from '../../ui/components/SignalList';
import { Switch } from '../../ui/components/Switch';
import { AppShellProvider, resolveTheme } from '../../ui/components/ThemeProvider';
import { getInitialLoadingText, useI18n } from '../../ui/i18n';

function PopupContent({
  status,
  onRefresh,
  onRescan,
  onMutateConfig,
}: {
  status: TabStatusPayload;
  onRefresh: () => Promise<void>;
  onRescan: () => Promise<void>;
  onMutateConfig: (cfg: StoredConfig) => void;
}) {
  const { t, lang } = useI18n();
  const numLocale = lang === 'vi' ? 'vi-VN' : 'en-US';
  const [showDetails, setShowDetails] = useState(false);
  const [rescanning, setRescanning] = useState(false);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<(() => Promise<void>) | null>(null);

  const { analysis, tabBlockedCount, config } = status;
  const { settings, accessControl, stats } = config;
  const activeProfile = settings.profile ?? 'balanced';
  const domain = analysis?.etldPlusOne || analysis?.hostname || '';
  const isWhitelisted = domain
    ? accessControl.whitelist.some((w) => matchesDomain(domain, w))
    : false;
  const isBlacklisted = domain
    ? accessControl.blacklist.some((b) => matchesDomain(domain, b))
    : false;

  const runProtected = async (_actionKey: ProtectedActionKey | null, fn: () => Promise<void>) => {
    try {
      await fn();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('PIN_REQUIRED')) {
        setPendingAction(() => fn);
        setPinModalOpen(true);
      } else {
        throw err;
      }
    }
  };

  const handleLockBadgeClick = () => {
    if (status.pinUnlocked) {
      void (async () => {
        await sendMessage('lockPinNow', undefined);
        await onRefresh();
      })();
    } else {
      setPendingAction(null);
      setPinModalOpen(true);
    }
  };

  const toggleTheme = async () => {
    const resolved = resolveTheme(settings.theme);
    const next = resolved === 'dark' ? 'light' : 'dark';
    const updated = await sendMessage('updateUiPreferences', { theme: next });
    onMutateConfig(updated);
  };

  const toggleProtection = async (
    key: 'phishingDetection' | 'scriptBlocking' | 'autoBlockCritical',
    value: boolean,
  ) => {
    await runProtected(value ? null : 'disableProtection', async () => {
      const updated = await sendMessage('updateProtectionSettings', { [key]: value });
      onMutateConfig(updated);
      await onRescan();
    });
  };

  const handleTrustSite = async () => {
    if (!domain) return;
    await runProtected('editLists', async () => {
      const updated = isWhitelisted
        ? await sendMessage('removeWhitelistDomain', { domain })
        : await sendMessage('addWhitelistDomain', { domain });
      onMutateConfig(updated);
      await onRescan();
    });
  };

  const handleBlockSite = async () => {
    if (!domain) return;
    await runProtected('editLists', async () => {
      const updated = isBlacklisted
        ? await sendMessage('removeBlacklistDomain', { domain })
        : await sendMessage('addBlacklistDomain', { domain });
      onMutateConfig(updated);
      await onRescan();
    });
  };

  const handleRescan = async () => {
    setRescanning(true);
    try {
      await onRescan();
    } finally {
      setRescanning(false);
    }
  };

  const verdict = analysis?.verdict ?? null;
  const tone = verdictToTone(verdict);
  const verdictLabel = verdict ? t.verdict[verdict] : t.verdict.unanalyzed;
  const VerdictIcon =
    verdict === 'safe'
      ? ShieldCheck
      : verdict === 'caution'
        ? Shield
        : verdict === 'danger' || verdict === 'blocked'
          ? ShieldAlert
          : ShieldOff;

  const isDark = resolveTheme(settings.theme) === 'dark';

  return (
    <div className="w-[388px] bg-[var(--gn-canvas)] text-[var(--gn-text)] flex flex-col">
      {/* Brand-Synced Deep Petrol-Teal Header */}
      <header className="flex items-center justify-between px-4 py-3 bg-[#0d2a31] text-white border-b border-white/10">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/icons/icon48.png"
            alt="GuardNet"
            width={24}
            height={24}
            className="rounded-lg shrink-0"
          />
          <span className="text-[15px] font-bold tracking-[-0.01em]">{t.brandName}</span>
          <span className="font-mono-num text-[11px] font-semibold px-2 py-0.5 rounded-full bg-white/10 text-emerald-300">
            v{config.updateState.currentVersion}
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {config.pinAuth.enabled ? (
            <button
              type="button"
              onClick={handleLockBadgeClick}
              title={status.pinUnlocked ? t.popup.lockSession : t.popup.unlockSession}
              aria-label={status.pinUnlocked ? t.popup.lockSession : t.popup.unlockSession}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                status.pinUnlocked
                  ? 'border-emerald-400/35 bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                  : 'border-white/15 bg-white/[0.06] text-slate-200 hover:bg-white/[0.14]'
              }`}
            >
              {status.pinUnlocked ? (
                <Unlock size={14} strokeWidth={1.85} />
              ) : (
                <Lock size={14} strokeWidth={1.85} />
              )}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => void toggleTheme()}
            aria-label={t.popup.toggleTheme}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] text-slate-100 hover:bg-white/[0.14] cursor-pointer transition-colors"
          >
            {isDark ? <Sun size={15} strokeWidth={1.85} /> : <Moon size={15} strokeWidth={1.85} />}
          </button>
          <button
            type="button"
            onClick={() => void sendMessage('openOptionsPage', {})}
            aria-label={t.common.settings}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] text-slate-100 hover:bg-white/[0.14] cursor-pointer transition-colors"
          >
            <Settings size={15} strokeWidth={1.85} />
          </button>
        </div>
      </header>

      <main className="p-4 space-y-3.5">
        {/* Current Site Status Card */}
        <Card className="p-4 space-y-3.5">
          <div className="flex items-start justify-between gap-2.5">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-mono-num text-[15px] font-bold tracking-[-0.01em] truncate">
                  {domain || '—'}
                </span>
                {domain ? (
                  <button
                    type="button"
                    onClick={() => void handleRescan()}
                    title={t.popup.rescan}
                    aria-label={t.popup.rescan}
                    className="p-1 rounded-full text-[var(--gn-text-muted)] hover:bg-[var(--gn-surface-subtle)] hover:text-[var(--gn-brand)] cursor-pointer transition-colors"
                  >
                    <RefreshCw
                      size={13}
                      strokeWidth={1.85}
                      className={rescanning ? 'animate-spin' : ''}
                    />
                  </button>
                ) : null}
              </div>
              <div className="text-[12.5px] text-[var(--gn-text-secondary)] mt-0.5 leading-snug">
                {analysis
                  ? `${
                      verdict === 'blocked'
                        ? t.popup.blockedSummary
                        : verdict === 'danger'
                          ? t.popup.dangerSummary
                          : verdict === 'caution'
                            ? t.popup.cautionSummary
                            : t.popup.safeSummary
                    } · ${tabBlockedCount} ${t.popup.scriptsBlockedTab}${
                      analysis.scanPhase === 'url_only' ? ` · ${t.popup.urlOnlyScan}` : ''
                    }`
                  : t.popup.noPageAnalyzed}
              </div>
            </div>
            <Badge tone={tone} className="shrink-0">
              <VerdictIcon size={12} strokeWidth={1.85} />
              <span>{verdictLabel}</span>
              {analysis ? (
                <span className="font-mono-num text-[var(--gn-text-secondary)]">
                  {analysis.safetyScore}/100
                </span>
              ) : null}
            </Badge>
          </div>

          {analysis && analysis.signals.length > 0 ? (
            <div>
              <button
                type="button"
                onClick={() => setShowDetails((v) => !v)}
                className="inline-flex items-center gap-1 text-[13px] font-semibold text-[var(--gn-brand)] hover:underline cursor-pointer"
              >
                {showDetails ? (
                  <>
                    <ChevronUp size={15} strokeWidth={1.85} />
                    <span>{t.common.hideDetails}</span>
                  </>
                ) : (
                  <>
                    <ChevronDown size={15} strokeWidth={1.85} />
                    <span>
                      {t.common.details} ({analysis.signals.length})
                    </span>
                  </>
                )}
              </button>
              {showDetails ? (
                <div className="mt-2.5 max-h-36 overflow-y-auto">
                  <SignalList signals={analysis.signals} compact />
                </div>
              ) : null}
            </div>
          ) : null}

          {domain ? (
            <div className="flex items-center gap-2.5 pt-3 border-t border-[var(--gn-border)]">
              <Button
                variant={isWhitelisted ? 'primary' : 'secondary'}
                size="sm"
                className="flex-1"
                onClick={() => void handleTrustSite()}
              >
                {isWhitelisted ? t.popup.trustedBadge : t.popup.trustSite}
              </Button>
              <Button
                variant={isBlacklisted ? 'danger' : 'secondary'}
                size="sm"
                className="flex-1"
                onClick={() => void handleBlockSite()}
              >
                {isBlacklisted ? t.popup.blockedBadge : t.popup.blockSite}
              </Button>
            </div>
          ) : null}
        </Card>

        {/* Quick Protection Switches */}
        <section>
          <div className="flex items-center justify-between px-1 mb-1.5">
            <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--gn-text-muted)]">
              {t.popup.controlsHeader}
            </span>
            <button
              type="button"
              onClick={() => void sendMessage('openOptionsPage', { section: 'protection' })}
              className="text-[11px] font-semibold text-[var(--gn-brand)] hover:underline cursor-pointer"
            >
              {t.popup.profileLabel}: {t.popup.profiles[activeProfile]}
            </button>
          </div>
          <Card className="overflow-hidden divide-y divide-[var(--gn-border)]">
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-[13px] font-medium">{t.popup.phishingGuard}</span>
              <Switch
                ariaLabel={t.popup.phishingGuard}
                checked={settings.protection.phishingDetection}
                onCheckedChange={(v) => void toggleProtection('phishingDetection', v)}
              />
            </div>

            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-[13px] font-medium">{t.popup.scriptBlocker}</span>
              <Switch
                ariaLabel={t.popup.scriptBlocker}
                checked={settings.protection.scriptBlocking}
                onCheckedChange={(v) => void toggleProtection('scriptBlocking', v)}
              />
            </div>

            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-[13px] font-medium">{t.popup.autoBlockCritical}</span>
              <Switch
                ariaLabel={t.popup.autoBlockCritical}
                checked={settings.protection.autoBlockCritical}
                onCheckedChange={(v) => void toggleProtection('autoBlockCritical', v)}
              />
            </div>
          </Card>
        </section>

        {/* Summary Metrics (Balanced Icon Cards) */}
        <div className="grid grid-cols-2 gap-3">
          <Card className="px-3.5 py-3 flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-[var(--gn-surface-subtle)] border border-[var(--gn-border)] flex items-center justify-center shrink-0">
              <Filter size={15} strokeWidth={1.85} className="text-[var(--gn-text-secondary)]" />
            </div>
            <div className="min-w-0">
              <div className="text-[10.5px] text-[var(--gn-text-secondary)] leading-tight line-clamp-2">
                {t.popup.scriptsBlockedTotal}
              </div>
              <div className="font-mono-num text-[17px] font-bold tracking-tight mt-0.5 leading-tight">
                {stats.scriptsBlockedTotal.toLocaleString(numLocale)}
              </div>
            </div>
          </Card>
          <Card className="px-3.5 py-3 flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-[var(--gn-brand-soft)] border border-[var(--gn-brand)]/20 flex items-center justify-center shrink-0">
              <ShieldAlert size={15} strokeWidth={1.85} className="text-[var(--gn-brand)]" />
            </div>
            <div className="min-w-0">
              <div className="text-[10.5px] text-[var(--gn-text-secondary)] leading-tight line-clamp-2">
                {t.popup.threatsStoppedTotal}
              </div>
              <div className="font-mono-num text-[17px] font-bold tracking-tight mt-0.5 leading-tight text-[var(--gn-brand)]">
                {stats.threatsBlockedTotal.toLocaleString(numLocale)}
              </div>
            </div>
          </Card>
        </div>
      </main>

      {/* Footer */}
      <footer className="flex items-center justify-between px-4 py-3 bg-[var(--gn-surface)] border-t border-[var(--gn-border)] text-[13px]">
        <button
          type="button"
          onClick={() => void sendMessage('openOptionsPage', { section: 'blocking' })}
          className="inline-flex items-center gap-1.5 font-semibold text-[var(--gn-text-secondary)] hover:text-[var(--gn-text)] cursor-pointer transition-colors"
        >
          <Layers size={14} strokeWidth={1.85} />
          <span>
            {t.popup.manageFilters} ({accessControl.blockedCategories.length})
          </span>
        </button>
        <button
          type="button"
          onClick={() => void sendMessage('openOptionsPage', {})}
          className="inline-flex items-center gap-1 font-semibold text-[var(--gn-brand)] hover:underline cursor-pointer"
        >
          <span>{t.popup.openConsole}</span>
          <ArrowUpRight size={14} strokeWidth={1.85} />
        </button>
      </footer>

      <PinPromptModal
        open={pinModalOpen}
        onOpenChange={setPinModalOpen}
        onUnlocked={async () => {
          if (pendingAction) {
            const fn = pendingAction;
            setPendingAction(null);
            await fn();
          }
          await onRefresh();
        }}
      />
    </div>
  );
}

export function App() {
  const [status, setStatus] = useState<TabStatusPayload | null>(null);

  const load = useCallback(async () => {
    const res = await sendMessage('getTabStatus', {});
    setStatus(res);
  }, []);

  const rescan = useCallback(async () => {
    const res = await sendMessage('rescanActiveTab', {});
    setStatus(res);
  }, []);

  useEffect(() => {
    void load();

    if (!chrome.storage?.onChanged) return;
    const onStorageChanged = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ) => {
      if (areaName === 'local' && changes.guardnet_config_v2?.newValue) {
        const nextCfg = changes.guardnet_config_v2.newValue as StoredConfig;
        setStatus((prev) => (prev ? { ...prev, config: nextCfg } : prev));
      }
      if (areaName === 'session' && changes.guardnet_pin_unlocked_until) {
        const until = changes.guardnet_pin_unlocked_until.newValue;
        const validUntil = typeof until === 'number' && until > Date.now() ? until : null;
        setStatus((prev) =>
          prev
            ? {
                ...prev,
                pinUnlocked: validUntil !== null,
                pinUnlockedUntil: validUntil,
              }
            : prev,
        );
      }
    };
    chrome.storage.onChanged.addListener(onStorageChanged);
    return () => chrome.storage.onChanged.removeListener(onStorageChanged);
  }, [load]);

  useEffect(() => {
    const until = status?.pinUnlockedUntil;
    if (!until) return;
    const remainingMs = until - Date.now();
    if (remainingMs <= 0) {
      setStatus((prev) => (prev ? { ...prev, pinUnlocked: false, pinUnlockedUntil: null } : prev));
      return;
    }
    const timer = setTimeout(() => {
      setStatus((prev) => (prev ? { ...prev, pinUnlocked: false, pinUnlockedUntil: null } : prev));
    }, remainingMs + 50);
    return () => clearTimeout(timer);
  }, [status?.pinUnlockedUntil]);

  if (!status) {
    return (
      <div className="w-[388px] h-[460px] flex items-center justify-center bg-[var(--gn-canvas)] text-[13px] text-[var(--gn-text-muted)]">
        {getInitialLoadingText()}
      </div>
    );
  }

  return (
    <AppShellProvider
      theme={status.config.settings.theme}
      language={status.config.settings.language}
    >
      <PopupContent
        status={status}
        onRefresh={load}
        onRescan={rescan}
        onMutateConfig={(cfg) => setStatus((prev) => (prev ? { ...prev, config: cfg } : prev))}
      />
    </AppShellProvider>
  );
}
