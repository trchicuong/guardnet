import { ArrowLeft, ChevronDown, ChevronUp, ShieldAlert } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { AnalysisResult } from '../../core/engine/types';
import { isExtensionProtocol } from '../../platform/browser-env';
import { sendMessage } from '../../platform/messaging';
import { Badge } from '../../ui/components/Badge';
import { Button } from '../../ui/components/Button';
import { Card } from '../../ui/components/Card';
import { PinPromptModal } from '../../ui/components/PinPromptModal';
import { SignalList } from '../../ui/components/SignalList';
import { AppShellProvider, type ThemeMode } from '../../ui/components/ThemeProvider';
import { getInitialLoadingText, type LanguageCode, useI18n } from '../../ui/i18n';

function isValidHttpUrl(raw: string): URL | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function BlockedView({
  tabId,
  analysis,
  targetUrl,
}: {
  tabId: number;
  analysis: AnalysisResult | null;
  targetUrl: string;
}) {
  const { t } = useI18n();
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<(() => Promise<void>) | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.title = `${t.brandName} — ${t.blocked.badge}`;
  }, [t.brandName, t.blocked.badge]);

  const parsedTarget = useMemo(() => isValidHttpUrl(targetUrl), [targetUrl]);
  const hostname = parsedTarget?.hostname ?? analysis?.hostname ?? '';
  const etld = analysis?.etldPlusOne || hostname;

  const executeProtected = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('PIN_REQUIRED')) {
        setPendingAction(() => fn);
        setPinModalOpen(true);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleGoBack = async () => {
    setBusy(true);
    try {
      const res = await sendMessage('goBackToSafety', {
        tabId,
        historyLength: window.history.length,
      });
      if (res.action === 'history_back') {
        window.history.back();
      } else if (res.action === 'history_go_2') {
        window.history.go(-2);
        const fallbackUrl = res.url;
        setTimeout(() => {
          if (isExtensionProtocol(window.location.protocol)) {
            window.location.replace(fallbackUrl || 'about:blank');
          }
        }, 350);
      }
      // If res.action === 'navigated', the Service Worker already updated the tab cleanly.
    } catch {
      if (window.history.length > 1) {
        window.history.back();
      } else {
        window.close();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleProceed15m = () => {
    if (!parsedTarget || !hostname) return;
    void executeProtected(async () => {
      await sendMessage('createSessionBypass', { hostname });
      window.location.replace(parsedTarget.href);
    });
  };

  const handleTrustDomain = () => {
    if (!parsedTarget || !etld) return;
    void executeProtected(async () => {
      await sendMessage('addWhitelistDomain', { domain: etld });
      window.location.replace(parsedTarget.href);
    });
  };

  return (
    <div className="min-h-screen w-full bg-[var(--gn-canvas)] text-[var(--gn-text)] flex flex-col">
      {/* Brand-Synced Deep Petrol-Teal Hero Band */}
      <div className="gn-hero-backdrop relative overflow-hidden text-white pt-7 pb-20 px-6 border-b border-white/10">
        <svg
          viewBox="0 0 800 300"
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[900px] opacity-35"
        >
          <circle
            cx="400"
            cy="150"
            r="110"
            fill="none"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth="1"
          />
          <circle
            cx="400"
            cy="150"
            r="190"
            fill="none"
            stroke="rgba(34,197,94,0.16)"
            strokeWidth="1"
            strokeDasharray="6 6"
          />
          <circle
            cx="400"
            cy="150"
            r="270"
            fill="none"
            stroke="rgba(255,255,255,0.06)"
            strokeWidth="1"
          />
        </svg>

        <div className="relative z-10 mx-auto max-w-[620px] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img
              src="/icons/icon48.png"
              alt="GuardNet"
              width={28}
              height={28}
              className="rounded-lg"
            />
            <span className="text-[16px] font-bold tracking-[-0.01em] text-white">
              {t.brandName}
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-red-400/30 bg-red-500/15 px-3 py-1 text-[12px] font-semibold text-red-200">
            <ShieldAlert size={13} strokeWidth={1.85} className="text-red-300" />
            <span>{t.blocked.badge}</span>
          </span>
        </div>
      </div>

      {/* Overlapping Elevated Alert Card */}
      <div className="relative z-10 -mt-12 px-6 pb-12 flex-1 flex items-start justify-center">
        <div className="w-full max-w-[620px]">
          <Card className="p-7 space-y-5 shadow-[var(--gn-card-shadow-elevated)]">
            <div>
              <h1 className="text-[22px] font-bold tracking-[-0.02em] leading-snug text-[var(--gn-text)]">
                {t.blocked.title}
              </h1>
              <p className="mt-1.5 text-[14px] text-[var(--gn-text-secondary)] leading-relaxed">
                {t.blocked.subtitle}
              </p>
            </div>

            <div className="rounded-xl border border-[var(--gn-border)] bg-[var(--gn-surface-subtle)] px-4 py-3">
              <div className="text-[11px] font-bold uppercase tracking-[0.05em] text-[var(--gn-text-muted)]">
                {t.blocked.targetDomain}
              </div>
              <div className="font-mono-num text-[15px] font-semibold mt-1 break-all">
                {hostname || t.blocked.invalidTarget}
              </div>
            </div>

            {analysis && analysis.signals.length > 0 ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-[12px] font-bold uppercase tracking-[0.04em] text-[var(--gn-text-muted)]">
                  <span>{t.blocked.signalsHeading}</span>
                  <Badge tone="danger">
                    <span className="font-mono-num">
                      {t.verdict.riskScore}: {analysis.riskScore}/100
                    </span>
                  </Badge>
                </div>
                <SignalList signals={analysis.signals} />
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--gn-border)]">
              <Button variant="primary" disabled={busy} onClick={() => void handleGoBack()}>
                <ArrowLeft size={16} strokeWidth={1.85} />
                <span>{t.blocked.goBack}</span>
              </Button>

              {parsedTarget ? (
                <button
                  type="button"
                  onClick={() => setShowAdvanced((v) => !v)}
                  className="inline-flex items-center gap-1 text-[13px] font-semibold text-[var(--gn-text-secondary)] hover:text-[var(--gn-text)] cursor-pointer transition-colors"
                >
                  <span>{t.blocked.advancedToggle}</span>
                  {showAdvanced ? (
                    <ChevronUp size={15} strokeWidth={1.85} />
                  ) : (
                    <ChevronDown size={15} strokeWidth={1.85} />
                  )}
                </button>
              ) : null}
            </div>

            {showAdvanced && parsedTarget ? (
              <div className="space-y-3 pt-3 border-t border-[var(--gn-border)]">
                <p className="text-[12.5px] text-[var(--gn-text-secondary)] leading-relaxed">
                  {t.blocked.advancedHint}
                </p>
                <div className="flex flex-wrap gap-2.5">
                  <Button variant="secondary" size="sm" disabled={busy} onClick={handleProceed15m}>
                    {t.blocked.proceed15m}
                  </Button>
                  <Button variant="ghost" size="sm" disabled={busy} onClick={handleTrustDomain}>
                    {t.blocked.trustDomain}
                  </Button>
                </div>
              </div>
            ) : null}
          </Card>
        </div>
      </div>

      <PinPromptModal
        open={pinModalOpen}
        onOpenChange={setPinModalOpen}
        onUnlocked={async () => {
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
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const tabId = Number.parseInt(params.get('tabId') ?? '-1', 10);
  const targetUrl = params.get('target') ?? '';

  const [state, setState] = useState<{
    loaded: boolean;
    analysis: AnalysisResult | null;
    language: LanguageCode;
    theme: ThemeMode;
  }>({
    loaded: false,
    analysis: null,
    language: 'en',
    theme: 'system',
  });

  useEffect(() => {
    void (async () => {
      try {
        const res = await sendMessage('getInterstitialData', { tabId, targetUrl });
        setState({
          loaded: true,
          analysis: res.analysis,
          language: res.language,
          theme: res.theme,
        });
      } catch {
        setState((prev) => ({ ...prev, loaded: true }));
      }
    })();

    if (!chrome.storage?.onChanged) return;
    const onStorageChanged = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ) => {
      if (areaName !== 'local' || !changes.guardnet_config_v2?.newValue) return;
      const nextCfg = changes.guardnet_config_v2.newValue as {
        settings?: { language?: LanguageCode; theme?: ThemeMode };
      };
      setState((prev) => ({
        ...prev,
        language: nextCfg.settings?.language ?? prev.language,
        theme: nextCfg.settings?.theme ?? prev.theme,
      }));
    };
    chrome.storage.onChanged.addListener(onStorageChanged);
    return () => chrome.storage.onChanged.removeListener(onStorageChanged);
  }, [tabId, targetUrl]);

  if (!state.loaded) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-[var(--gn-canvas)] text-[14px] text-[var(--gn-text-muted)]">
        {getInitialLoadingText()}
      </div>
    );
  }

  return (
    <AppShellProvider theme={state.theme} language={state.language}>
      <BlockedView tabId={tabId} analysis={state.analysis} targetUrl={targetUrl} />
    </AppShellProvider>
  );
}
