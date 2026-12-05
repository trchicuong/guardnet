import { RefreshCw, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { sendMessage } from '../../../platform/messaging';
import type { ProtectedActionKey, StoredConfig } from '../../../platform/schemas';
import { Badge } from '../../../ui/components/Badge';
import { Button } from '../../../ui/components/Button';
import { Card } from '../../../ui/components/Card';
import { Switch } from '../../../ui/components/Switch';
import { useI18n } from '../../../ui/i18n';

function ToggleRow({
  title,
  desc,
  checked,
  disabled,
  onChange,
}: {
  title: string;
  desc: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-6 px-5 py-4 border-b border-[var(--gn-border)] last:border-b-0">
      <div className="min-w-0">
        <div className="text-[15px] font-medium leading-snug">{title}</div>
        <div className="text-[13px] text-[var(--gn-text-secondary)] mt-0.5 leading-relaxed">
          {desc}
        </div>
      </div>
      <Switch checked={checked} disabled={disabled} onCheckedChange={onChange} ariaLabel={title} />
    </div>
  );
}

export function ProtectionSection({
  config,
  onConfigUpdate,
  onRunProtected,
}: {
  config: StoredConfig;
  onConfigUpdate: (cfg: StoredConfig) => void;
  onRunProtected: (actionKey: ProtectedActionKey | null, fn: () => Promise<void>) => Promise<void>;
}) {
  const { t, lang } = useI18n();
  const [syncing, setSyncing] = useState(false);
  const { protection } = config.settings;
  const { feedState, stats } = config;

  const updateToggle = (key: keyof StoredConfig['settings']['protection'], value: boolean) => {
    void onRunProtected(value ? null : 'disableProtection', async () => {
      const updated = await sendMessage('updateProtectionSettings', { [key]: value });
      onConfigUpdate(updated);
    });
  };

  const handleSyncNow = async () => {
    setSyncing(true);
    try {
      const nextFeed = await sendMessage('syncThreatFeedNow', undefined);
      onConfigUpdate({ ...config, feedState: nextFeed });
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-7">
      <div>
        <h1 className="text-[26px] font-semibold tracking-[-0.02em] leading-tight">
          {t.options.protection.title}
        </h1>
        <p className="text-[14px] text-[var(--gn-text-secondary)] mt-1.5 leading-relaxed">
          {t.options.protection.subtitle}
        </p>
      </div>

      {/* Overview Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <Card className="p-4 flex items-center gap-3.5">
          <div className="h-10 w-10 rounded-xl bg-[var(--gn-surface-subtle)] border border-[var(--gn-border)] flex items-center justify-center shrink-0">
            <ShieldCheck
              size={20}
              strokeWidth={1.75}
              className={
                protection.phishingDetection
                  ? 'text-[var(--gn-brand)]'
                  : 'text-[var(--gn-text-muted)]'
              }
            />
          </div>
          <div className="min-w-0">
            <div className="text-[13px] font-semibold truncate">
              {protection.phishingDetection
                ? t.options.protection.statusActive
                : t.options.protection.statusPaused}
            </div>
            <div className="font-mono-num text-[12px] text-[var(--gn-text-secondary)] mt-0.5 truncate">
              {feedState.activeVersion}
            </div>
          </div>
        </Card>

        <Card className="p-4">
          <div className="text-[12px] font-medium text-[var(--gn-text-secondary)]">
            {t.popup.scriptsBlockedTotal}
          </div>
          <div className="font-mono-num text-[22px] font-semibold tracking-tight mt-1">
            {stats.scriptsBlockedTotal.toLocaleString()}
          </div>
        </Card>

        <Card className="p-4">
          <div className="text-[12px] font-medium text-[var(--gn-text-secondary)]">
            {t.popup.threatsStoppedTotal}
          </div>
          <div className="font-mono-num text-[22px] font-semibold tracking-tight mt-1 text-[var(--gn-brand)]">
            {stats.threatsBlockedTotal.toLocaleString()}
          </div>
        </Card>
      </div>

      {/* Group 1: Web & Phishing */}
      <section>
        <h2 className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[var(--gn-text-muted)] px-1 mb-2.5">
          {t.options.protection.webGroupTitle}
        </h2>
        <Card className="overflow-hidden">
          <ToggleRow
            title={t.options.protection.phishingDetection}
            desc={t.options.protection.phishingDetectionDesc}
            checked={protection.phishingDetection}
            onChange={(v) => updateToggle('phishingDetection', v)}
          />
          <ToggleRow
            title={t.options.protection.autoBlockCritical}
            desc={t.options.protection.autoBlockCriticalDesc}
            checked={protection.autoBlockCritical}
            disabled={!protection.phishingDetection}
            onChange={(v) => updateToggle('autoBlockCritical', v)}
          />
          <ToggleRow
            title={t.options.protection.mlClassifier}
            desc={t.options.protection.mlClassifierDesc}
            checked={protection.mlClassifier}
            disabled={!protection.phishingDetection}
            onChange={(v) => updateToggle('mlClassifier', v)}
          />
        </Card>
      </section>

      {/* Group 2: Network & Scripts */}
      <section>
        <h2 className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[var(--gn-text-muted)] px-1 mb-2.5">
          {t.options.protection.networkGroupTitle}
        </h2>
        <Card className="overflow-hidden">
          <ToggleRow
            title={t.options.protection.scriptBlocking}
            desc={t.options.protection.scriptBlockingDesc}
            checked={protection.scriptBlocking}
            onChange={(v) => updateToggle('scriptBlocking', v)}
          />
          <ToggleRow
            title={t.options.protection.blockMalwareMiners}
            desc={t.options.protection.blockMalwareMinersDesc}
            checked={protection.blockMalwareMiners}
            disabled={!protection.scriptBlocking}
            onChange={(v) => updateToggle('blockMalwareMiners', v)}
          />
          <ToggleRow
            title={t.options.protection.blockTrackers}
            desc={t.options.protection.blockTrackersDesc}
            checked={protection.blockTrackers}
            disabled={!protection.scriptBlocking}
            onChange={(v) => updateToggle('blockTrackers', v)}
          />
          <ToggleRow
            title={t.options.protection.blockAds}
            desc={t.options.protection.blockAdsDesc}
            checked={protection.blockAds}
            disabled={!protection.scriptBlocking}
            onChange={(v) => updateToggle('blockAds', v)}
          />
        </Card>
      </section>

      {/* Threat Database */}
      <section>
        <h2 className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[var(--gn-text-muted)] px-1 mb-2.5">
          {t.options.protection.feedTitle}
        </h2>
        <Card className="overflow-hidden">
          <ToggleRow
            title={t.options.protection.feedAutoSync}
            desc={t.options.protection.feedAutoSyncDesc}
            checked={protection.feedAutoSync}
            onChange={(v) => updateToggle('feedAutoSync', v)}
          />

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 px-5 py-4 border-b border-[var(--gn-border)] text-[13px]">
            <div>
              <div className="text-[12px] text-[var(--gn-text-muted)]">
                {t.options.protection.feedVersion}
              </div>
              <div className="font-mono-num font-medium mt-1">{feedState.activeVersion}</div>
            </div>
            <div>
              <div className="text-[12px] text-[var(--gn-text-muted)]">
                {t.options.protection.feedSource}
              </div>
              <div className="mt-1">
                <Badge tone="safe">
                  {feedState.source === 'synced'
                    ? t.options.protection.sourceSynced
                    : t.options.protection.sourceBundled}
                </Badge>
              </div>
            </div>
            <div>
              <div className="text-[12px] text-[var(--gn-text-muted)]">
                {t.options.protection.feedEntries}
              </div>
              <div className="font-mono-num font-medium mt-1">
                {feedState.entryCount.toLocaleString()}
              </div>
            </div>
            <div>
              <div className="text-[12px] text-[var(--gn-text-muted)]">
                {t.options.protection.feedLastSync}
              </div>
              <div className="font-mono-num font-medium mt-1">
                {feedState.lastSyncedAt
                  ? new Date(feedState.lastSyncedAt).toLocaleDateString(
                      lang === 'vi' ? 'vi-VN' : 'en-US',
                    )
                  : t.options.protection.never}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5">
            <div className="text-[12px] text-[var(--gn-text-muted)] max-w-md leading-relaxed">
              {feedState.lastError ? (
                <span className="text-[var(--gn-danger)]">{feedState.lastError}</span>
              ) : (
                t.options.protection.privacyNote
              )}
            </div>
            <Button
              variant="secondary"
              size="sm"
              disabled={syncing}
              onClick={() => void handleSyncNow()}
            >
              <RefreshCw size={14} strokeWidth={1.75} className={syncing ? 'animate-spin' : ''} />
              <span>
                {syncing ? t.options.protection.feedSyncing : t.options.protection.feedSyncNow}
              </span>
            </Button>
          </div>
        </Card>
      </section>
    </div>
  );
}
