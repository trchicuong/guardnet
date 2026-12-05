import { ArrowLeft, ChevronDown, ChevronUp, ShieldAlert } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { AnalysisResult } from '../../core/engine/types';
import { sendMessage } from '../../platform/messaging';
import { Badge } from '../../ui/components/Badge';
import { Button } from '../../ui/components/Button';
import { Card } from '../../ui/components/Card';
import { PinPromptModal } from '../../ui/components/PinPromptModal';
import { SignalList } from '../../ui/components/SignalList';
import { AppShellProvider, type ThemeMode } from '../../ui/components/ThemeProvider';
import { type LanguageCode, useI18n } from '../../ui/i18n';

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
  analysis,
  targetUrl,
}: {
  analysis: AnalysisResult | null;
  targetUrl: string;
}) {
  const { t } = useI18n();
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<(() => Promise<void>) | null>(null);
  const [busy, setBusy] = useState(false);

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

  const handleGoBack = () => {
    if (window.history.length > 1) {
      window.history.back();
    } else {
      window.close();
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
    <div className="min-h-screen w-full bg-[var(--gn-canvas)] text-[var(--gn-text)] flex items-center justify-center p-6">
      <div className="w-full max-w-[560px] space-y-5">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2.5">
            <img
              src="/icons/icon48.png"
              alt="GuardNet"
              width={26}
              height={26}
              className="rounded-md"
            />
            <span className="text-[15px] font-semibold tracking-[-0.01em]">{t.brandName}</span>
          </div>
          <Badge tone="danger">
            <ShieldAlert size={13} strokeWidth={1.75} className="text-[var(--gn-danger)]" />
            <span>{t.blocked.badge}</span>
          </Badge>
        </div>

        <Card className="p-7 space-y-6">
          <div>
            <h1 className="text-[22px] font-semibold tracking-[-0.02em] leading-snug text-[var(--gn-text)]">
              {t.blocked.title}
            </h1>
            <p className="mt-1.5 text-[14px] text-[var(--gn-text-secondary)] leading-relaxed">
              {t.blocked.subtitle}
            </p>
          </div>

          <div className="rounded-xl border border-[var(--gn-border)] bg-[var(--gn-surface-subtle)] px-4 py-3">
            <div className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--gn-text-muted)]">
              {t.blocked.targetDomain}
            </div>
            <div className="font-mono-num text-[15px] font-medium mt-1 break-all">
              {hostname || t.blocked.invalidTarget}
            </div>
          </div>

          {analysis && analysis.signals.length > 0 ? (
            <div className="space-y-2.5">
              <div className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[var(--gn-text-muted)]">
                {t.blocked.signalsHeading} ({t.verdict.riskScore}:{' '}
                <span className="font-mono-num">{analysis.riskScore}/100</span>)
              </div>
              <SignalList signals={analysis.signals} />
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--gn-border)]">
            <Button variant="primary" onClick={handleGoBack}>
              <ArrowLeft size={16} strokeWidth={1.85} />
              <span>{t.blocked.goBack}</span>
            </Button>

            {parsedTarget ? (
              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                className="inline-flex items-center gap-1 text-[13px] font-medium text-[var(--gn-text-secondary)] hover:text-[var(--gn-text)] cursor-pointer transition-colors"
              >
                <span>{t.blocked.advancedToggle}</span>
                {showAdvanced ? (
                  <ChevronUp size={15} strokeWidth={1.75} />
                ) : (
                  <ChevronDown size={15} strokeWidth={1.75} />
                )}
              </button>
            ) : null}
          </div>

          {showAdvanced && parsedTarget ? (
            <div className="space-y-3 pt-3 border-t border-[var(--gn-border)]">
              <p className="text-[12px] text-[var(--gn-text-secondary)] leading-relaxed">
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
        Loading...
      </div>
    );
  }

  return (
    <AppShellProvider theme={state.theme} language={state.language}>
      <BlockedView analysis={state.analysis} targetUrl={targetUrl} />
    </AppShellProvider>
  );
}
