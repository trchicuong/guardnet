import { Activity, Layers, Lock, type LucideIcon, Settings, Shield } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { sendMessage } from '../../platform/messaging';
import type { ProtectedActionKey, StoredConfig } from '../../platform/schemas';
import { Badge } from '../../ui/components/Badge';
import { PinPromptModal } from '../../ui/components/PinPromptModal';
import { AppShellProvider } from '../../ui/components/ThemeProvider';
import { useI18n } from '../../ui/i18n';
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
    const onHashChange = () => {
      setActiveSection(getInitialSectionFromHash());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const runProtected = async (actionKey: ProtectedActionKey | null, fn: () => Promise<void>) => {
    try {
      await fn();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('PIN_REQUIRED') && actionKey) {
        setPendingAction(() => fn);
        setPinModalOpen(true);
      }
    }
  };

  return (
    <div className="h-screen w-screen overflow-hidden bg-[var(--gn-canvas)] text-[var(--gn-text)] flex flex-col md:flex-row">
      {/* Apple System Settings Sidebar */}
      <aside className="w-full md:w-[260px] shrink-0 bg-[var(--gn-sidebar)] border-b md:border-b-0 md:border-r border-[var(--gn-border)] flex flex-col">
        <div className="px-5 pt-6 pb-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src="/icons/icon48.png"
              alt="GuardNet"
              width={28}
              height={28}
              className="rounded-lg"
            />
            <div>
              <div className="text-[15px] font-semibold tracking-[-0.01em] leading-tight">
                {t.brandName}
              </div>
              <div className="text-[12px] text-[var(--gn-text-secondary)]">
                {t.options.consoleTitle}
              </div>
            </div>
          </div>
          {config.pinAuth.enabled ? (
            <Badge tone={pinUnlocked ? 'safe' : 'neutral'}>
              <Lock size={11} strokeWidth={1.75} />
            </Badge>
          ) : null}
        </div>

        <nav className="px-3 py-2 space-y-1 flex-1">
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
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[14px] font-medium cursor-pointer transition-colors ${
                  active
                    ? 'bg-[var(--gn-surface)] text-[var(--gn-text)] shadow-[0_1px_2px_rgba(0,0,0,0.05)] border border-[var(--gn-border)]'
                    : 'text-[var(--gn-text-secondary)] hover:bg-[var(--gn-surface-subtle)] hover:text-[var(--gn-text)] border border-transparent'
                }`}
              >
                <span
                  className={`h-7 w-7 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                    active
                      ? 'bg-[var(--gn-brand)] text-white'
                      : 'bg-[var(--gn-surface-subtle)] text-[var(--gn-text-secondary)]'
                  }`}
                >
                  <Icon size={15} strokeWidth={1.85} />
                </span>
                <span className="truncate">{t.options.nav[id]}</span>
              </button>
            );
          })}
        </nav>

        <div className="px-5 py-4 border-t border-[var(--gn-border)] flex items-center justify-between text-[12px] font-mono-num text-[var(--gn-text-muted)]">
          <span>GuardNet</span>
          <span>v{config.updateState.currentVersion}</span>
        </div>
      </aside>

      {/* Main Content Pane */}
      <main className="flex-1 h-full overflow-y-auto px-6 py-8 md:px-12 md:py-10">
        <div className="max-w-[780px] mx-auto pb-16">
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
  const [pinUnlocked, setPinUnlocked] = useState(false);

  const load = useCallback(async () => {
    const status = await sendMessage('getTabStatus', {});
    setConfig(status.config);
    setPinUnlocked(status.pinUnlocked);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (!config) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-[var(--gn-canvas)] text-[14px] text-[var(--gn-text-muted)]">
        Loading...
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
