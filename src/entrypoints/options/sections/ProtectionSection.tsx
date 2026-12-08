import {
  Filter,
  LockKeyhole,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { getProfilePolicy } from '../../../core/engine/scoring';
import type { ProtectionProfileId } from '../../../core/engine/types';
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
        <div className="text-[15px] font-semibold leading-snug">{title}</div>
        <div className="text-[13px] text-[var(--gn-text-secondary)] mt-0.5 leading-relaxed">
          {desc}
        </div>
      </div>
      <Switch checked={checked} disabled={disabled} onCheckedChange={onChange} ariaLabel={title} />
    </div>
  );
}

const PROFILE_CARDS: Array<{
  id: ProtectionProfileId;
  icon: typeof SlidersHorizontal;
}> = [
  { id: 'balanced', icon: SlidersHorizontal },
  { id: 'family', icon: Users },
  { id: 'strict', icon: LockKeyhole },
];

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
  const numLocale = lang === 'vi' ? 'vi-VN' : 'en-US';
  const [syncing, setSyncing] = useState(false);
  const { protection } = config.settings;
  const activeProfile = config.settings.profile ?? 'balanced';
  const applyFamilyCats = config.settings.applyFamilyCategories !== false;
  const { feedState, stats } = config;
  const familyCatIds = getProfilePolicy('family').recommendedCategories;
  const activeFamilyCount = familyCatIds.filter((id) =>
    config.accessControl.blockedCategories.includes(id),
  ).length;

  const updateToggle = (key: keyof StoredConfig['settings']['protection'], value: boolean) => {
    void onRunProtected(value ? null : 'disableProtection', async () => {
      const updated = await sendMessage('updateProtectionSettings', { [key]: value });
      onConfigUpdate(updated);
    });
  };

  const handleSelectProfile = (profile: ProtectionProfileId) => {
    void onRunProtected('disableProtection', async () => {
      const updated = await sendMessage('applyProtectionProfile', {
        profile,
        enableRecommendedCategories: applyFamilyCats,
      });
      onConfigUpdate(updated);
    });
  };

  const handleFamilyPresetToggle = (enabled: boolean) => {
    void onRunProtected('editLists', async () => {
      const updated = await sendMessage('updateFamilyCategoriesPreset', { enabled });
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

  const resolvedFeedError = feedState.lastError
    ? (t.options.protection.feedSyncErrors[
        feedState.lastError as keyof typeof t.options.protection.feedSyncErrors
      ] ?? feedState.lastError)
    : null;

  const onlineSourceCount = (feedState.sources ?? []).filter(
    (s) => s !== 'supply-chain' && s !== 'baseline-phishing',
  ).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[24px] font-bold tracking-[-0.02em] leading-tight">
          {t.options.protection.title}
        </h1>
        <p className="text-[14px] text-[var(--gn-text-secondary)] mt-1.5 leading-relaxed">
          {t.options.protection.subtitle}
        </p>
      </div>

      {/* Overview Metrics (Balanced 3-Card Row) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <Card className="p-4 flex items-center gap-3.5">
          <div className="h-10 w-10 rounded-xl bg-[var(--gn-brand-soft)] border border-[var(--gn-brand)]/20 flex items-center justify-center shrink-0">
            <ShieldCheck
              size={20}
              strokeWidth={1.85}
              className={
                protection.phishingDetection
                  ? 'text-[var(--gn-brand)]'
                  : 'text-[var(--gn-text-muted)]'
              }
            />
          </div>
          <div className="min-w-0">
            <div className="text-[13px] font-bold truncate">
              {protection.phishingDetection
                ? t.options.protection.statusActive
                : t.options.protection.statusPaused}
            </div>
            <div className="font-mono-num text-[12px] text-[var(--gn-text-secondary)] mt-0.5 truncate">
              {feedState.activeVersion === 'bundled'
                ? t.options.protection.sourceBundled
                : feedState.activeVersion}
            </div>
          </div>
        </Card>

        <Card className="p-4 flex items-center gap-3.5">
          <div className="h-10 w-10 rounded-xl bg-[var(--gn-surface-subtle)] border border-[var(--gn-border)] flex items-center justify-center shrink-0">
            <Filter size={18} strokeWidth={1.85} className="text-[var(--gn-text-secondary)]" />
          </div>
          <div className="min-w-0">
            <div className="text-[12px] font-medium text-[var(--gn-text-secondary)] truncate">
              {t.popup.scriptsBlockedTotal}
            </div>
            <div className="font-mono-num text-[21px] font-bold tracking-tight mt-0.5 leading-tight">
              {stats.scriptsBlockedTotal.toLocaleString(numLocale)}
            </div>
          </div>
        </Card>

        <Card className="p-4 flex items-center gap-3.5">
          <div className="h-10 w-10 rounded-xl bg-[var(--gn-brand-soft)] border border-[var(--gn-brand)]/20 flex items-center justify-center shrink-0">
            <ShieldAlert size={18} strokeWidth={1.85} className="text-[var(--gn-brand)]" />
          </div>
          <div className="min-w-0">
            <div className="text-[12px] font-medium text-[var(--gn-text-secondary)] truncate">
              {t.popup.threatsStoppedTotal}
            </div>
            <div className="font-mono-num text-[21px] font-bold tracking-tight mt-0.5 leading-tight text-[var(--gn-brand)]">
              {stats.threatsBlockedTotal.toLocaleString(numLocale)}
            </div>
          </div>
        </Card>
      </div>

      {/* Protection Mode Selector */}
      <section>
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-1 mb-2.5">
          <h2 className="text-[11.5px] font-bold uppercase tracking-[0.06em] text-[var(--gn-text-muted)]">
            {t.options.protection.profileTitle}
          </h2>
          <span className="text-[12px] text-[var(--gn-text-secondary)]">
            {t.options.protection.profileSubtitle}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {PROFILE_CARDS.map(({ id, icon: Icon }) => {
            const active = activeProfile === id;
            const copy = t.options.protection.profiles[id];
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleSelectProfile(id)}
                aria-pressed={active}
                className={`h-full text-left rounded-2xl border-[1.5px] p-4 transition-all cursor-pointer flex flex-col gap-2.5 ${
                  active
                    ? 'bg-[#0d2a31] text-white border-[var(--gn-brand)] ring-2 ring-[var(--gn-brand)]/20 shadow-[var(--gn-card-shadow)]'
                    : 'bg-[var(--gn-surface)] text-[var(--gn-text)] border-[var(--gn-border)] hover:border-[var(--gn-brand)]/50 shadow-xs'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${
                      active
                        ? 'bg-[var(--gn-brand)] text-white'
                        : 'bg-[var(--gn-surface-subtle)] text-[var(--gn-brand)]'
                    }`}
                  >
                    <Icon size={16} strokeWidth={1.85} />
                  </span>
                  {active ? (
                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white/10 text-emerald-300">
                      {t.common.enabled}
                    </span>
                  ) : null}
                </div>
                <div>
                  <div className="text-[14.5px] font-bold leading-snug">{copy.name}</div>
                  <div
                    className={`text-[12.5px] mt-1 leading-relaxed ${
                      active ? 'text-slate-200/90' : 'text-[var(--gn-text-secondary)]'
                    }`}
                  >
                    {copy.desc}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Persisted Family 4-Category Filter Control */}
        <Card className="mt-3 px-4 py-3.5 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[14px] font-semibold text-[var(--gn-text)]">
                {t.options.protection.profileApplyFamilyCategories}
              </span>
              <Badge tone={activeFamilyCount === familyCatIds.length ? 'safe' : 'neutral'}>
                <span className="font-mono-num">
                  {t.options.protection.familyCatsCount
                    .replace('{active}', String(activeFamilyCount))
                    .replace('{total}', String(familyCatIds.length))}
                </span>
              </Badge>
            </div>
            <p className="text-[12.5px] text-[var(--gn-text-secondary)] mt-0.5 leading-relaxed">
              {t.options.protection.profileApplyFamilyCategoriesDesc}
            </p>
          </div>
          <Switch
            ariaLabel={t.options.protection.profileApplyFamilyCategories}
            checked={applyFamilyCats}
            onCheckedChange={handleFamilyPresetToggle}
          />
        </Card>
      </section>

      {/* Group 1: Web & Phishing */}
      <section>
        <h2 className="text-[11.5px] font-bold uppercase tracking-[0.06em] text-[var(--gn-text-muted)] px-1 mb-2.5">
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

      {/* Group 2: Network & Clean Browsing */}
      <section>
        <h2 className="text-[11.5px] font-bold uppercase tracking-[0.06em] text-[var(--gn-text-muted)] px-1 mb-2.5">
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
        <h2 className="text-[11.5px] font-bold uppercase tracking-[0.06em] text-[var(--gn-text-muted)] px-1 mb-2.5">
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
              <div className="font-mono-num font-semibold mt-1">
                {feedState.activeVersion === 'bundled'
                  ? t.options.protection.sourceBundled
                  : feedState.activeVersion}
              </div>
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
              <div className="font-mono-num font-semibold mt-1">
                {feedState.entryCount.toLocaleString(numLocale)}
              </div>
            </div>
            <div>
              <div className="text-[12px] text-[var(--gn-text-muted)]">
                {t.options.protection.feedLastSync}
              </div>
              <div className="font-mono-num font-semibold mt-1">
                {feedState.lastSyncedAt
                  ? new Date(feedState.lastSyncedAt).toLocaleDateString(
                      lang === 'vi' ? 'vi-VN' : 'en-US',
                    )
                  : t.options.protection.never}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5">
            <div className="text-[12.5px] text-[var(--gn-text-muted)] max-w-lg leading-relaxed space-y-1">
              {onlineSourceCount > 0 ? (
                <div className="font-medium text-[var(--gn-brand)]">
                  {t.options.protection.feedCoverage.replace('{count}', String(onlineSourceCount))}
                </div>
              ) : null}
              {resolvedFeedError ? (
                <div role="alert" className="text-[var(--gn-danger)]">
                  {resolvedFeedError}
                </div>
              ) : (
                <div>{t.options.protection.privacyNote}</div>
              )}
            </div>
            <Button
              variant="secondary"
              size="sm"
              disabled={syncing}
              onClick={() => void handleSyncNow()}
            >
              <RefreshCw size={14} strokeWidth={1.85} className={syncing ? 'animate-spin' : ''} />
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
