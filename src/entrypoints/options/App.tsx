import { Activity, Layers, Lock, type LucideIcon, Settings, Shield, Unlock } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { sendMessage } from '../../platform/messaging';
import type { ProtectedActionKey, StoredConfig } from '../../platform/schemas';
import { PinPromptModal } from '../../ui/components/PinPromptModal';
import { AppShellProvider } from '../../ui/components/ThemeProvider';
import { getInitialLoadingText, useI18n } from '../../ui/i18n';
import { ActivityLogSection } from './sections/ActivityLogSection';
import { BlockingSection } from './sections/BlockingSection';
import { ProtectionSection } from './sections/ProtectionSection';
import { SettingsSection } from './sections/SettingsSection';

type SectionId = 'protection' | 'blocking' | 'activity' | 'settings';

const NAV_ITEMS: Array<{ id: SectionId; icon: LucideIcon }> = [
  { id: 'protection', icon: Shield },
  { id: 'blocking', icon: Layers },
  { id: 'activity', icon: Activity },
  { id: 'settings', icon: Settings },
];

function getInitialSectionFromHash(): SectionId {
  const hash = window.location.hash.replace(/^#/, '');
  if (hash === 'blocking' || hash === 'activity' || hash === 'settings') {
    return hash;
  }
  return 'protection';
}

function OptionsShell({
  config,
  pinUnlocked,
  onConfigUpdate,
  onRefreshStatus,
}: {
  config: StoredConfig;
  pinUnlocked: boolean;
  onConfigUpdate: (cfg: StoredConfig) => void;
  onRefreshStatus: () => Promise<void>;
}) {
  const { t } = useI18n();
  const [activeSection, setActiveSection] = useState<SectionId>(getInitialSectionFromHash);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<(() => Promise<void>) | null>(null);

  useEffect(() => {
    document.title = `${t.brandName} — ${t.options.consoleTitle}`;
  }, [t.brandName, t.options.consoleTitle]);

  useEffect(() => {
    const onHashChange = () => {
      setActiveSection(getInitialSectionFromHash());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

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
    if (pinUnlocked) {
      void (async () => {
        await sendMessage('lockPinNow', undefined);
        await onRefreshStatus();
      })();
    } else {
      setPendingAction(null);
      setPinModalOpen(true);
    }
  };

  const activeProfile = config.settings.profile ?? 'balanced';

  return (
    <div className="h-screen w-screen overflow-hidden bg-[var(--gn-canvas)] text-[var(--gn-text)] flex flex-col md:flex-row">
      {/* Brand-Synced Deep Petrol-Teal Sidebar */}
      <aside className="w-full md:w-[256px] shrink-0 bg-[#091d22] text-slate-100 border-b md:border-b-0 md:border-r border-white/10 flex flex-col">
        <div className="px-5 pt-6 pb-4 flex items-center justify-between border-b border-white/10">
          <div className="flex items-center gap-3">
            <img
              src="/icons/icon48.png"
              alt="GuardNet"
              width={30}
              height={30}
              className="rounded-lg"
            />
            <div>
              <div className="text-[16px] font-bold tracking-[-0.01em] text-white leading-tight">
                {t.brandName}
              </div>
              <div className="text-[11.5px] font-medium text-emerald-300/90">
                {t.options.consoleTitle}
              </div>
            </div>
          </div>
          {config.pinAuth.enabled ? (
            <button
              type="button"
              onClick={handleLockBadgeClick}
              title={pinUnlocked ? t.popup.lockSession : t.popup.unlockSession}
              aria-label={pinUnlocked ? t.popup.lockSession : t.popup.unlockSession}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                pinUnlocked
                  ? 'bg-emerald-500/20 border-emerald-400/35 text-emerald-300 hover:bg-emerald-500/30'
                  : 'bg-white/[0.08] border-white/15 text-slate-300 hover:bg-white/[0.14]'
              }`}
            >
              {pinUnlocked ? (
                <Unlock size={13} strokeWidth={1.85} />
              ) : (
                <Lock size={13} strokeWidth={1.85} />
              )}
            </button>
          ) : null}
        </div>

        <nav className="px-3 py-3 space-y-1 flex-1">
          {NAV_ITEMS.map(({ id, icon: Icon }) => {
            const active = activeSection === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActiveSection(id);
                  window.location.hash = id;
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[14px] font-semibold cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#123640] text-white border border-white/15 shadow-xs'
                    : 'text-slate-300 hover:bg-white/[0.06] hover:text-white border border-transparent'
                }`}
              >
                <span
                  className={`h-7 w-7 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                    active ? 'bg-[var(--gn-brand)] text-white' : 'bg-white/[0.08] text-slate-300'
                  }`}
                >
                  <Icon size={15} strokeWidth={1.85} />
                </span>
                <span className="truncate">{t.options.nav[id]}</span>
              </button>
            );
          })}
        </nav>

        <div className="px-5 py-4 border-t border-white/10 space-y-2">
          <div className="flex items-center justify-between text-[11.5px]">
            <span className="text-slate-400">{t.popup.profileLabel}</span>
            <span className="font-semibold text-emerald-300">
              {t.popup.profiles[activeProfile]}
            </span>
          </div>
          <div className="flex items-center justify-between text-[12px] font-mono-num text-slate-400">
            <span>GuardNet</span>
            <span>v{config.updateState.currentVersion}</span>
          </div>
        </div>
      </aside>

      {/* Main Content Pane */}
      <main className="flex-1 h-full overflow-y-auto gn-scroll-pane px-6 py-8 md:px-10 md:py-10">
        <div className="max-w-[880px] mx-auto pb-16">
          {activeSection === 'protection' ? (
            <ProtectionSection
              config={config}
              onConfigUpdate={onConfigUpdate}
              onRunProtected={runProtected}
            />
          ) : null}
          {activeSection === 'blocking' ? (
            <BlockingSection
              config={config}
              onConfigUpdate={onConfigUpdate}
              onRunProtected={runProtected}
            />
          ) : null}
          {activeSection === 'activity' ? (
            <ActivityLogSection
              config={config}
              onConfigUpdate={onConfigUpdate}
              onRunProtected={runProtected}
            />
          ) : null}
          {activeSection === 'settings' ? (
            <SettingsSection
              config={config}
              pinUnlocked={pinUnlocked}
              onConfigUpdate={onConfigUpdate}
              onRunProtected={runProtected}
              onLockStateChanged={onRefreshStatus}
            />
          ) : null}
        </div>
      </main>

      <PinPromptModal
        open={pinModalOpen}
        onOpenChange={setPinModalOpen}
        onUnlocked={async () => {
          await onRefreshStatus();
          if (pendingAction) {
            const fn = pendingAction;
            setPendingAction(null);
            await fn();
          }
        }}
      />
    </div>
  );
}

export function App() {
  const [config, setConfig] = useState<StoredConfig | null>(null);
  const [pinUnlockedUntil, setPinUnlockedUntil] = useState<number | null>(null);

  const load = useCallback(async () => {
    const status = await sendMessage('getTabStatus', {});
    setConfig(status.config);
    setPinUnlockedUntil(status.pinUnlockedUntil);
  }, []);

  useEffect(() => {
    void load();

    if (!chrome.storage?.onChanged) return;
    const onStorageChanged = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ) => {
      if (areaName === 'local' && changes.guardnet_config_v2?.newValue) {
        setConfig(changes.guardnet_config_v2.newValue as StoredConfig);
      }
      if (areaName === 'session' && changes.guardnet_pin_unlocked_until) {
        const until = changes.guardnet_pin_unlocked_until.newValue;
        setPinUnlockedUntil(typeof until === 'number' && until > Date.now() ? until : null);
      }
    };
    chrome.storage.onChanged.addListener(onStorageChanged);
    return () => chrome.storage.onChanged.removeListener(onStorageChanged);
  }, [load]);

  useEffect(() => {
    if (!pinUnlockedUntil) return;
    const remainingMs = pinUnlockedUntil - Date.now();
    if (remainingMs <= 0) {
      setPinUnlockedUntil(null);
      return;
    }
    const timer = setTimeout(() => {
      setPinUnlockedUntil(null);
    }, remainingMs + 50);
    return () => clearTimeout(timer);
  }, [pinUnlockedUntil]);

  const pinUnlocked = pinUnlockedUntil !== null && pinUnlockedUntil > Date.now();

  if (!config) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-[var(--gn-canvas)] text-[14px] text-[var(--gn-text-muted)]">
        {getInitialLoadingText()}
      </div>
    );
  }

  return (
    <AppShellProvider theme={config.settings.theme} language={config.settings.language}>
      <OptionsShell
        config={config}
        pinUnlocked={pinUnlocked}
        onConfigUpdate={setConfig}
        onRefreshStatus={load}
      />
    </AppShellProvider>
  );
}
