import {
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  FolderOpen,
  Lock,
  RefreshCw,
  ShieldCheck,
  Unlock,
  Upload,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { isFirefoxBrowser } from '../../../platform/browser-env';
import { sendMessage } from '../../../platform/messaging';
import { GITHUB_RELEASES_PAGE_URL } from '../../../platform/release-config';
import type { ProtectedActionKey, StoredConfig } from '../../../platform/schemas';
import { downloadAndVerifyUpdateZip } from '../../../platform/updater';
import { Badge } from '../../../ui/components/Badge';
import { Button } from '../../../ui/components/Button';
import { Card } from '../../../ui/components/Card';
import { Modal } from '../../../ui/components/Modal';
import { Switch } from '../../../ui/components/Switch';
import type { ThemeMode } from '../../../ui/components/ThemeProvider';
import { type LanguageCode, useI18n } from '../../../ui/i18n';

export function SettingsSection({
  config,
  pinUnlocked,
  onConfigUpdate,
  onRunProtected,
  onLockStateChanged,
}: {
  config: StoredConfig;
  pinUnlocked: boolean;
  onConfigUpdate: (cfg: StoredConfig) => void;
  onRunProtected: (actionKey: ProtectedActionKey | null, fn: () => Promise<void>) => Promise<void>;
  onLockStateChanged: () => Promise<void>;
}) {
  const { t, lang } = useI18n();

  // PIN state
  const [pinDialogMode, setPinDialogMode] = useState<'set' | 'change' | null>(null);
  const [currentPin, setCurrentPin] = useState('');
  const [pin1, setPin1] = useState('');
  const [pin2, setPin2] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null);
  const [recoverySaved, setRecoverySaved] = useState(false);
  const [copied, setCopied] = useState(false);

  // Backup & Update state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [backupMsg, setBackupMsg] = useState<{ tone: 'safe' | 'danger'; text: string } | null>(
    null,
  );
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [downloadingUpdate, setDownloadingUpdate] = useState(false);
  const [lastDownloadId, setLastDownloadId] = useState<number | null>(null);
  const [showUpdateGuide, setShowUpdateGuide] = useState(false);
  const [updateMsg, setUpdateMsg] = useState<{ tone: 'safe' | 'danger'; text: string } | null>(
    null,
  );

  const handlePinFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (pinDialogMode === 'change' && !/^\d{4,6}$/.test(currentPin)) {
      setFormError(t.options.settings.pinFormatError);
      return;
    }
    if (!/^\d{4,6}$/.test(pin1)) {
      setFormError(t.options.settings.pinFormatError);
      return;
    }
    if (pin1 !== pin2) {
      setFormError(t.options.settings.pinMismatchError);
      return;
    }

    if (pinDialogMode === 'set') {
      await onRunProtected('manageData', async () => {
        const res = await sendMessage('setupPin', { pin: pin1 });
        onConfigUpdate(res.config);
        setPinDialogMode(null);
        setCurrentPin('');
        setPin1('');
        setPin2('');
        setRecoverySaved(false);
        setRecoveryCode(res.recoveryCode);
        await onLockStateChanged();
      });
    } else if (pinDialogMode === 'change') {
      const res = await sendMessage('changePin', { currentPin, newPin: pin1 });
      if (!res.ok || !res.config) {
        if (res.errorCode === 'LOCKED' && res.remainingMs) {
          const secs = Math.max(1, Math.ceil(res.remainingMs / 1000));
          setFormError(t.pinModal.lockedOut.replace('{seconds}', String(secs)));
        } else if (res.errorCode === 'INVALID_FORMAT') {
          setFormError(t.options.settings.pinFormatError);
        } else {
          setFormError(t.options.settings.wrongCurrentPinError);
        }
        return;
      }
      onConfigUpdate(res.config);
      setPinDialogMode(null);
      setCurrentPin('');
      setPin1('');
      setPin2('');
      await onLockStateChanged();
    }
  };

  const handleDisablePin = () => {
    void onRunProtected('manageData', async () => {
      const updated = await sendMessage('disablePin', undefined);
      onConfigUpdate(updated);
      await onLockStateChanged();
    });
  };

  const handleLockNow = async () => {
    await sendMessage('lockPinNow', undefined);
    await onLockStateChanged();
  };

  const handleActionToggle = (action: ProtectedActionKey, enabled: boolean) => {
    void onRunProtected('manageData', async () => {
      const updated = await sendMessage('updateProtectedActions', { [action]: enabled });
      onConfigUpdate(updated);
    });
  };

  const copyRecovery = async () => {
    if (!recoveryCode) return;
    await navigator.clipboard.writeText(recoveryCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleThemeChange = async (theme: ThemeMode) => {
    const updated = await sendMessage('updateUiPreferences', { theme });
    onConfigUpdate(updated);
  };

  const handleLanguageChange = async (language: LanguageCode) => {
    const updated = await sendMessage('updateUiPreferences', { language });
    onConfigUpdate(updated);
  };

  const handleExport = async () => {
    const bundle = await sendMessage('exportConfig', undefined);
    const json = JSON.stringify(bundle, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `guardnet-config-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBackupMsg(null);
    const text = await file.text();
    await onRunProtected('manageData', async () => {
      try {
        const updated = await sendMessage('importConfig', { bundleJson: text });
        onConfigUpdate(updated);
        setBackupMsg({ tone: 'safe', text: t.options.settings.importSuccess });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('PIN_REQUIRED')) {
          throw err;
        }
        setBackupMsg({ tone: 'danger', text: t.options.settings.importError });
      }
    });
  };

  const resolveUpdateErrorText = (err: unknown): string => {
    const raw = err instanceof Error ? err.message : String(err);
    if (raw.startsWith('RATE_LIMITED:')) {
      const secs = raw.split(':')[1] ?? '60';
      return t.options.settings.cooldownError.replace('{seconds}', secs);
    }
    const known =
      t.options.settings.updateErrors[raw as keyof typeof t.options.settings.updateErrors];
    return known ?? t.options.settings.updateErrors.UPDATE_FAILED;
  };

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    setUpdateMsg(null);
    try {
      const nextUpdate = await sendMessage('checkAppUpdateNow', undefined);
      onConfigUpdate({ ...config, updateState: nextUpdate });
    } catch (err) {
      setUpdateMsg({ tone: 'danger', text: resolveUpdateErrorText(err) });
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleDownloadVerified = async () => {
    const { downloadUrl, sha256, latestVersion } = config.updateState;
    if (!downloadUrl || !sha256 || !latestVersion) return;
    setDownloadingUpdate(true);
    setUpdateMsg(null);
    try {
      const res = await downloadAndVerifyUpdateZip(downloadUrl, sha256, latestVersion);
      setLastDownloadId(res.downloadId);
      setShowUpdateGuide(true);
      setUpdateMsg({ tone: 'safe', text: t.options.settings.downloadSuccess });
    } catch (err) {
      setUpdateMsg({
        tone: 'danger',
        text: resolveUpdateErrorText(err),
      });
    } finally {
      setDownloadingUpdate(false);
    }
  };

  const handleOpenDownloadedFolder = () => {
    if (lastDownloadId === null) return;
    try {
      chrome.downloads.show(lastDownloadId);
    } catch {
      // Downloads folder fallback ignored if permission unavailable
    }
  };

  const handleOpenExtensionsPage = () => {
    void chrome.tabs.create({ url: 'chrome://extensions/' });
  };

  const { updateState } = config;
  const isFirefox = isFirefoxBrowser();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[24px] font-bold tracking-[-0.02em] leading-tight">
          {t.options.settings.title}
        </h1>
        <p className="text-[14px] text-[var(--gn-text-secondary)] mt-1.5 leading-relaxed">
          {t.options.settings.subtitle}
        </p>
      </div>

      {/* Security Lock (PIN) */}
      <section>
        <h2 className="text-[11.5px] font-bold uppercase tracking-[0.06em] text-[var(--gn-text-muted)] px-1 mb-2.5">
          {t.options.settings.pinTitle}
        </h2>
        <Card className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="h-10 w-10 rounded-xl border border-[var(--gn-border)] bg-[var(--gn-surface-subtle)] flex items-center justify-center shrink-0">
                {config.pinAuth.enabled ? (
                  <Lock size={18} strokeWidth={1.75} className="text-[var(--gn-brand)]" />
                ) : (
                  <Unlock size={18} strokeWidth={1.75} className="text-[var(--gn-text-muted)]" />
                )}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <div className="text-[15px] font-medium">{t.options.settings.pinTitle}</div>
                  {config.pinAuth.enabled ? (
                    <Badge tone={pinUnlocked ? 'safe' : 'neutral'}>
                      {pinUnlocked
                        ? t.options.settings.unlockedBadge
                        : t.options.settings.lockedBadge}
                    </Badge>
                  ) : null}
                </div>
                <p className="text-[13px] text-[var(--gn-text-secondary)] mt-0.5 leading-relaxed">
                  {t.options.settings.pinDesc}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {!config.pinAuth.enabled ? (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setFormError(null);
                    setCurrentPin('');
                    setPin1('');
                    setPin2('');
                    setPinDialogMode('set');
                  }}
                >
                  {t.options.settings.enablePin}
                </Button>
              ) : (
                <>
                  {pinUnlocked ? (
                    <Button variant="secondary" size="sm" onClick={() => void handleLockNow()}>
                      {t.options.settings.lockNow}
                    </Button>
                  ) : null}
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setFormError(null);
                      setCurrentPin('');
                      setPin1('');
                      setPin2('');
                      setPinDialogMode('change');
                    }}
                  >
                    {t.options.settings.changePin}
                  </Button>
                  <Button variant="danger" size="sm" onClick={handleDisablePin}>
                    {t.options.settings.disablePin}
                  </Button>
                </>
              )}
            </div>
          </div>

          {config.pinAuth.enabled ? (
            <div className="pt-4 border-t border-[var(--gn-border)] space-y-2">
              <div className="flex items-center gap-1.5 text-[13px] font-medium text-[var(--gn-text-secondary)]">
                <ShieldCheck size={15} strokeWidth={1.75} className="text-[var(--gn-brand)]" />
                <span>{t.options.settings.protectedActionsTitle}</span>
              </div>
              <div className="divide-y divide-[var(--gn-border)]">
                {(
                  [
                    'disableProtection',
                    'editLists',
                    'bypassBlock',
                    'manageData',
                  ] as ProtectedActionKey[]
                ).map((key) => (
                  <div key={key} className="flex items-center justify-between py-3 gap-4">
                    <span className="text-[14px]">{t.options.settings.actions[key]}</span>
                    <Switch
                      ariaLabel={t.options.settings.actions[key]}
                      checked={config.pinAuth.protectedActions[key]}
                      onCheckedChange={(v) => handleActionToggle(key, v)}
                    />
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          <div className="rounded-xl bg-[var(--gn-surface-subtle)] px-4 py-3 text-[13px] text-[var(--gn-text-secondary)] leading-relaxed">
            {t.options.settings.pinHelperNote}
          </div>
        </Card>
      </section>

      {/* Appearance & Language */}
      <section>
        <h2 className="text-[11.5px] font-bold uppercase tracking-[0.06em] text-[var(--gn-text-muted)] px-1 mb-2.5">
          {t.options.settings.appearanceTitle}
        </h2>
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 border-b border-[var(--gn-border)]">
            <span className="text-[15px] font-medium">{t.options.settings.themeLabel}</span>
            <div className="inline-flex rounded-xl border border-[var(--gn-border)] bg-[var(--gn-surface-subtle)] p-1 gap-1">
              {(['light', 'dark', 'system'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => void handleThemeChange(mode)}
                  className={`px-3.5 py-1.5 text-[13px] font-medium rounded-[9px] cursor-pointer transition-all ${
                    config.settings.theme === mode
                      ? 'bg-[var(--gn-surface)] text-[var(--gn-text)] shadow-xs'
                      : 'text-[var(--gn-text-secondary)] hover:text-[var(--gn-text)]'
                  }`}
                >
                  {t.options.settings.themes[mode]}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
            <span className="text-[15px] font-medium">{t.options.settings.languageLabel}</span>
            <div className="inline-flex rounded-xl border border-[var(--gn-border)] bg-[var(--gn-surface-subtle)] p-1 gap-1">
              <button
                type="button"
                onClick={() => void handleLanguageChange('en')}
                className={`px-3.5 py-1.5 text-[13px] font-medium rounded-[9px] cursor-pointer transition-all ${
                  config.settings.language === 'en'
                    ? 'bg-[var(--gn-surface)] text-[var(--gn-text)] shadow-xs'
                    : 'text-[var(--gn-text-secondary)] hover:text-[var(--gn-text)]'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => void handleLanguageChange('vi')}
                className={`px-3.5 py-1.5 text-[13px] font-medium rounded-[9px] cursor-pointer transition-all ${
                  config.settings.language === 'vi'
                    ? 'bg-[var(--gn-surface)] text-[var(--gn-text)] shadow-xs'
                    : 'text-[var(--gn-text-secondary)] hover:text-[var(--gn-text)]'
                }`}
              >
                Tiếng Việt
              </button>
            </div>
          </div>
        </Card>
      </section>

      {/* Backup */}
      <section>
        <h2 className="text-[11.5px] font-bold uppercase tracking-[0.06em] text-[var(--gn-text-muted)] px-1 mb-2.5">
          {t.options.settings.backupTitle}
        </h2>
        <Card className="p-5 space-y-4">
          <p className="text-[13px] text-[var(--gn-text-secondary)] leading-relaxed">
            {t.options.settings.backupDesc}
          </p>
          <p className="text-[12px] text-[var(--gn-text-muted)] leading-relaxed">
            {t.options.settings.backupIncludedNote}
          </p>
          <div className="flex flex-wrap gap-2.5">
            <Button variant="secondary" size="sm" onClick={() => void handleExport()}>
              <Download size={14} strokeWidth={1.75} />
              <span>{t.options.settings.exportBtn}</span>
            </Button>
            <Button variant="secondary" size="sm" onClick={() => fileInputRef.current?.click()}>
              <Upload size={14} strokeWidth={1.75} />
              <span>{t.options.settings.importBtn}</span>
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={(e) => void handleImportFile(e)}
              className="hidden"
            />
          </div>
          {backupMsg ? (
            <div
              className={`text-[13px] ${
                backupMsg.tone === 'safe' ? 'text-[var(--gn-brand)]' : 'text-[var(--gn-danger)]'
              }`}
            >
              {backupMsg.text}
            </div>
          ) : null}
        </Card>
      </section>

      {/* GitHub Releases Updates */}
      <section>
        <h2 className="text-[11.5px] font-bold uppercase tracking-[0.06em] text-[var(--gn-text-muted)] px-1 mb-2.5">
          {t.options.settings.updateTitle}
        </h2>
        <Card className="p-5 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-[15px] font-medium">{t.options.settings.updateTitle}</div>
              <p className="text-[13px] text-[var(--gn-text-secondary)] mt-0.5 leading-relaxed">
                {updateState.hasUpdate
                  ? t.options.settings.updateAvailable
                  : t.options.settings.upToDate}
              </p>
            </div>
            <Badge tone={updateState.hasUpdate ? 'caution' : 'safe'}>
              <span className="font-mono-num">v{updateState.currentVersion}</span>
            </Badge>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-[13px] pt-3 border-t border-[var(--gn-border)]">
            <div>
              <div className="text-[12px] text-[var(--gn-text-muted)]">
                {t.options.settings.currentVersion}
              </div>
              <div className="font-mono-num font-medium mt-1">{updateState.currentVersion}</div>
            </div>
            <div>
              <div className="text-[12px] text-[var(--gn-text-muted)]">
                {t.options.settings.latestVersion}
              </div>
              <div className="font-mono-num font-medium mt-1">
                {updateState.latestVersion ?? '—'}
              </div>
            </div>
            <div>
              <div className="text-[12px] text-[var(--gn-text-muted)]">
                {t.options.settings.lastChecked}
              </div>
              <div className="font-mono-num font-medium mt-1">
                {updateState.lastCheckedAt
                  ? new Date(updateState.lastCheckedAt).toLocaleString(
                      lang === 'vi' ? 'vi-VN' : 'en-US',
                    )
                  : t.options.protection.never}
              </div>
            </div>
          </div>

          {updateState.hasUpdate && updateState.releaseNotes ? (
            <div className="rounded-xl border border-[var(--gn-border)] bg-[var(--gn-surface-subtle)] px-4 py-3 text-[13px] space-y-1">
              <div className="font-semibold text-[var(--gn-text)]">
                {t.options.settings.releaseNotesTitle}
              </div>
              <div className="text-[var(--gn-text-secondary)] whitespace-pre-line leading-relaxed">
                {updateState.releaseNotes}
              </div>
            </div>
          ) : null}

          {updateState.sha256 ? (
            <div className="text-[12px] font-mono-num text-[var(--gn-text-muted)] break-all">
              {t.options.settings.verificationCode}: {updateState.sha256}
            </div>
          ) : null}

          {updateMsg ? (
            <div
              className={`text-[13px] ${
                updateMsg.tone === 'safe' ? 'text-[var(--gn-brand)]' : 'text-[var(--gn-danger)]'
              }`}
            >
              {updateMsg.text}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap gap-2.5">
              <Button
                variant="secondary"
                size="sm"
                disabled={checkingUpdate}
                onClick={() => void handleCheckUpdate()}
              >
                <RefreshCw
                  size={14}
                  strokeWidth={1.75}
                  className={checkingUpdate ? 'animate-spin' : ''}
                />
                <span>
                  {checkingUpdate ? t.options.settings.checking : t.options.settings.checkUpdates}
                </span>
              </Button>

              {updateState.hasUpdate && updateState.downloadUrl && updateState.sha256 ? (
                <Button
                  variant="primary"
                  size="sm"
                  disabled={downloadingUpdate}
                  onClick={() => void handleDownloadVerified()}
                >
                  <Download size={14} strokeWidth={1.75} />
                  <span>
                    {downloadingUpdate
                      ? t.options.settings.downloading
                      : t.options.settings.downloadVerified}
                  </span>
                </Button>
              ) : null}

              {lastDownloadId !== null ? (
                <Button variant="secondary" size="sm" onClick={handleOpenDownloadedFolder}>
                  <FolderOpen size={14} strokeWidth={1.75} />
                  <span>{t.options.settings.openDownloadedFolder}</span>
                </Button>
              ) : null}

              {!isFirefox ? (
                <Button variant="secondary" size="sm" onClick={handleOpenExtensionsPage}>
                  <ExternalLink size={14} strokeWidth={1.75} />
                  <span>{t.options.settings.openExtensionsPage}</span>
                </Button>
              ) : null}
            </div>

            <a
              href={GITHUB_RELEASES_PAGE_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[13px] font-medium text-[var(--gn-brand)] hover:underline"
            >
              <span>{t.options.settings.viewAllReleases}</span>
              <ArrowUpRight size={14} strokeWidth={1.75} />
            </a>
          </div>

          <div className="pt-3 border-t border-[var(--gn-border)]">
            <button
              type="button"
              onClick={() => setShowUpdateGuide((v) => !v)}
              className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--gn-text-secondary)] hover:text-[var(--gn-text)] cursor-pointer transition-colors"
            >
              {showUpdateGuide ? (
                <ChevronUp size={15} strokeWidth={1.75} />
              ) : (
                <ChevronDown size={15} strokeWidth={1.75} />
              )}
              <span>{t.options.settings.updateGuideToggle}</span>
            </button>

            {showUpdateGuide ? (
              <div className="mt-3 rounded-xl bg-[var(--gn-surface-subtle)] p-4 space-y-2.5 text-[13px]">
                <ol className="space-y-1.5 text-[var(--gn-text)] list-decimal pl-5 leading-relaxed">
                  {(isFirefox
                    ? t.options.settings.updateGuideStepsFirefox
                    : t.options.settings.updateGuideSteps
                  ).map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
                <div className="text-[12px] text-[var(--gn-brand)] font-medium pt-1">
                  {t.options.settings.updateGuidePreserveNote}
                </div>
              </div>
            ) : null}
          </div>
        </Card>
      </section>

      {/* PIN Modal */}
      <Modal
        open={pinDialogMode !== null}
        onOpenChange={(open) => {
          if (!open) setPinDialogMode(null);
        }}
        title={
          pinDialogMode === 'change' ? t.options.settings.changePin : t.options.settings.enablePin
        }
      >
        <form onSubmit={(e) => void handlePinFormSubmit(e)} className="space-y-4">
          {pinDialogMode === 'change' ? (
            <div>
              <label
                htmlFor="guardnet-pin-current"
                className="block text-[13px] font-medium mb-1.5"
              >
                {t.options.settings.currentPinLabel}
              </label>
              <input
                id="guardnet-pin-current"
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={currentPin}
                onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, ''))}
                className="w-full h-10 rounded-xl border border-[var(--gn-border)] bg-[var(--gn-canvas)] px-3.5 text-[14px] font-mono-num tracking-widest focus:border-[var(--gn-brand)] focus:outline-none"
              />
            </div>
          ) : null}
          <div>
            <label htmlFor="guardnet-pin-1" className="block text-[13px] font-medium mb-1.5">
              {t.options.settings.newPinLabel}
            </label>
            <input
              id="guardnet-pin-1"
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={pin1}
              onChange={(e) => setPin1(e.target.value.replace(/\D/g, ''))}
              className="w-full h-10 rounded-xl border border-[var(--gn-border)] bg-[var(--gn-canvas)] px-3.5 text-[14px] font-mono-num tracking-widest focus:border-[var(--gn-brand)] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="guardnet-pin-2" className="block text-[13px] font-medium mb-1.5">
              {t.options.settings.confirmPinLabel}
            </label>
            <input
              id="guardnet-pin-2"
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={pin2}
              onChange={(e) => setPin2(e.target.value.replace(/\D/g, ''))}
              className="w-full h-10 rounded-xl border border-[var(--gn-border)] bg-[var(--gn-canvas)] px-3.5 text-[14px] font-mono-num tracking-widest focus:border-[var(--gn-brand)] focus:outline-none"
            />
          </div>
          {formError ? (
            <div role="alert" className="text-[13px] text-[var(--gn-danger)]">
              {formError}
            </div>
          ) : null}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" size="sm" onClick={() => setPinDialogMode(null)}>
              {t.common.cancel}
            </Button>
            <Button type="submit" variant="primary" size="sm">
              {t.common.save}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Recovery Code Modal */}
      <Modal
        open={recoveryCode !== null}
        onOpenChange={(open) => {
          if (!open && recoverySaved) setRecoveryCode(null);
        }}
        title={t.options.settings.recoveryHeading}
        description={t.options.settings.recoveryWarning}
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--gn-border)] bg-[var(--gn-surface-subtle)] px-4 py-3">
            <code className="font-mono-num text-[15px] font-semibold tracking-wider">
              {recoveryCode}
            </code>
            <Button variant="secondary" size="sm" onClick={() => void copyRecovery()}>
              {copied ? (
                <Check size={14} strokeWidth={1.75} />
              ) : (
                <Copy size={14} strokeWidth={1.75} />
              )}
              <span>{copied ? t.common.copied : t.common.copy}</span>
            </Button>
          </div>

          <label className="flex items-center gap-2.5 text-[13px] cursor-pointer">
            <input
              type="checkbox"
              checked={recoverySaved}
              onChange={(e) => setRecoverySaved(e.target.checked)}
            />
            <span>{t.options.settings.recoveryConfirm}</span>
          </label>

          <div className="flex justify-end">
            <Button
              variant="primary"
              size="sm"
              disabled={!recoverySaved}
              onClick={() => setRecoveryCode(null)}
            >
              {t.common.close}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
