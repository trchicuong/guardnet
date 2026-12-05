import { RotateCcw, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { VerdictLevel } from '../../../core/engine/types';
import { sendMessage } from '../../../platform/messaging';
import type { ProtectedActionKey, StoredConfig } from '../../../platform/schemas';
import { Badge, verdictToTone } from '../../../ui/components/Badge';
import { Button } from '../../../ui/components/Button';
import { Card } from '../../../ui/components/Card';
import { formatActivitySignal, useI18n } from '../../../ui/i18n';

export function ActivityLogSection({
  config,
  onConfigUpdate,
  onRunProtected,
}: {
  config: StoredConfig;
  onConfigUpdate: (cfg: StoredConfig) => void;
  onRunProtected: (actionKey: ProtectedActionKey | null, fn: () => Promise<void>) => Promise<void>;
}) {
  const { t, lang } = useI18n();
  const [filter, setFilter] = useState<'all' | VerdictLevel>('all');

  const entries = useMemo(() => {
    if (filter === 'all') return config.activityLog;
    return config.activityLog.filter((e) => e.verdict === filter);
  }, [config.activityLog, filter]);

  const handleClearLog = () => {
    void onRunProtected('manageData', async () => {
      const updated = await sendMessage('clearActivityLog', undefined);
      onConfigUpdate(updated);
    });
  };

  const handleResetStats = () => {
    void onRunProtected('manageData', async () => {
      const updated = await sendMessage('resetStats', undefined);
      onConfigUpdate(updated);
    });
  };

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-semibold tracking-[-0.02em] leading-tight">
            {t.options.activity.title}
          </h1>
          <p className="text-[14px] text-[var(--gn-text-secondary)] mt-1.5 leading-relaxed">
            {t.options.activity.subtitle}
          </p>
        </div>
        <div className="flex gap-2.5">
          <Button variant="secondary" size="sm" onClick={handleResetStats}>
            <RotateCcw size={14} strokeWidth={1.75} />
            <span>{t.options.activity.resetStats}</span>
          </Button>
          <Button
            variant="danger"
            size="sm"
            disabled={config.activityLog.length === 0}
            onClick={handleClearLog}
          >
            <Trash2 size={14} strokeWidth={1.75} />
            <span>{t.options.activity.clearLog}</span>
          </Button>
        </div>
      </div>

      <div className="inline-flex flex-wrap rounded-xl border border-[var(--gn-border)] bg-[var(--gn-surface-subtle)] p-1 gap-1">
        {(['all', 'blocked', 'danger', 'caution'] as const).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`px-3.5 py-1.5 text-[13px] font-medium rounded-[9px] cursor-pointer transition-all ${
              filter === key
                ? 'bg-[var(--gn-surface)] text-[var(--gn-text)] shadow-xs'
                : 'text-[var(--gn-text-secondary)] hover:text-[var(--gn-text)]'
            }`}
          >
            {key === 'all' ? t.options.activity.filterAll : t.verdict[key]}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-[12px]">
        <div className="rounded-xl border border-[var(--gn-border)] bg-[var(--gn-surface)] px-3.5 py-2.5 space-y-1">
          <Badge tone="danger">{t.verdict.blocked}</Badge>
          <p className="text-[var(--gn-text-secondary)] leading-snug">
            {t.options.activity.legendBlocked}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--gn-border)] bg-[var(--gn-surface)] px-3.5 py-2.5 space-y-1">
          <Badge tone="danger">{t.verdict.danger}</Badge>
          <p className="text-[var(--gn-text-secondary)] leading-snug">
            {t.options.activity.legendDanger}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--gn-border)] bg-[var(--gn-surface)] px-3.5 py-2.5 space-y-1">
          <Badge tone="caution">{t.verdict.caution}</Badge>
          <p className="text-[var(--gn-text-secondary)] leading-snug">
            {t.options.activity.legendCaution}
          </p>
        </div>
      </div>

      <Card className="overflow-hidden">
        {entries.length === 0 ? (
          <div className="p-10 text-center text-[14px] text-[var(--gn-text-muted)]">
            {t.options.activity.empty}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-[var(--gn-border)] bg-[var(--gn-surface-subtle)] text-[var(--gn-text-secondary)]">
                <tr>
                  <th className="px-4 py-3 font-medium">{t.options.activity.colTime}</th>
                  <th className="px-4 py-3 font-medium">{t.options.activity.colDomain}</th>
                  <th className="px-4 py-3 font-medium">{t.options.activity.colVerdict}</th>
                  <th className="px-4 py-3 font-medium">{t.options.activity.colScore}</th>
                  <th className="px-4 py-3 font-medium">{t.options.activity.colSignal}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--gn-border)]">
                {entries.map((entry) => (
                  <tr key={entry.id}>
                    <td className="px-4 py-3 font-mono-num text-[var(--gn-text-secondary)] whitespace-nowrap">
                      {new Date(entry.timestamp).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US')}
                    </td>
                    <td className="px-4 py-3 font-mono-num font-medium">
                      {entry.etldPlusOne || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={verdictToTone(entry.verdict)}>{t.verdict[entry.verdict]}</Badge>
                    </td>
                    <td className="px-4 py-3 font-mono-num">{entry.riskScore}</td>
                    <td className="px-4 py-3 text-[var(--gn-text-secondary)]">
                      {formatActivitySignal(entry.topSignalKey, lang, entry.etldPlusOne)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
