import { ChevronLeft, ChevronRight, RotateCcw, Search, ShieldCheck, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { matchesDomain } from '../../../core/detectors/policy-gate';
import type { VerdictLevel } from '../../../core/engine/types';
import { sendMessage } from '../../../platform/messaging';
import type { ProtectedActionKey, StoredConfig } from '../../../platform/schemas';
import { Badge, verdictToTone } from '../../../ui/components/Badge';
import { Button } from '../../../ui/components/Button';
import { Card } from '../../../ui/components/Card';
import { formatActivitySignal, useI18n } from '../../../ui/i18n';

const PAGE_SIZES = [10, 20, 50] as const;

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
  const [searchQuery, setSearchQuery] = useState('');
  const [pageSize, setPageSize] = useState<number>(10);
  const [page, setPage] = useState<number>(1);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return config.activityLog.filter((e) => {
      if (filter !== 'all' && e.verdict !== filter) return false;
      if (!q) return true;
      const reason = formatActivitySignal(e.topSignalKey, lang, e.etldPlusOne).toLowerCase();
      return e.etldPlusOne.toLowerCase().includes(q) || reason.includes(q);
    });
  }, [config.activityLog, filter, searchQuery, lang]);

  const totalEntries = filteredEntries.length;
  const totalPages = Math.max(1, Math.ceil(totalEntries / pageSize));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    if (page !== safePage) {
      setPage(safePage);
    }
  }, [page, safePage]);

  const pagedEntries = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredEntries.slice(start, start + pageSize);
  }, [filteredEntries, safePage, pageSize]);

  const startIdx = totalEntries === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(totalEntries, safePage * pageSize);

  const pageNumbers = useMemo(() => {
    const maxButtons = 5;
    if (totalPages <= maxButtons) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const half = Math.floor(maxButtons / 2);
    let start = Math.max(1, safePage - half);
    const end = Math.min(totalPages, start + maxButtons - 1);
    start = Math.max(1, end - maxButtons + 1);
    return Array.from({ length: end - start + 1 }, (_, i) => start + i);
  }, [safePage, totalPages]);

  const handleClearLog = () => {
    void onRunProtected('manageData', async () => {
      const updated = await sendMessage('clearActivityLog', undefined);
      onConfigUpdate(updated);
      setPage(1);
    });
  };

  const handleResetStats = () => {
    void onRunProtected('manageData', async () => {
      const updated = await sendMessage('resetStats', undefined);
      onConfigUpdate(updated);
    });
  };

  const handleQuickTrust = (domain: string) => {
    if (!domain) return;
    void onRunProtected('editLists', async () => {
      const updated = await sendMessage('addWhitelistDomain', { domain });
      onConfigUpdate(updated);
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1
            id="activity-table-heading"
            className="text-[24px] font-bold tracking-[-0.02em] leading-tight"
          >
            {t.options.activity.title}
          </h1>
          <p className="text-[14px] text-[var(--gn-text-secondary)] mt-1.5 leading-relaxed">
            {t.options.activity.subtitle}
          </p>
        </div>
        <div className="flex gap-2.5">
          <Button variant="secondary" size="sm" onClick={handleResetStats}>
            <RotateCcw size={14} strokeWidth={1.85} />
            <span>{t.options.activity.resetStats}</span>
          </Button>
          <Button
            variant="danger"
            size="sm"
            disabled={config.activityLog.length === 0}
            onClick={handleClearLog}
          >
            <Trash2 size={14} strokeWidth={1.85} />
            <span>{t.options.activity.clearLog}</span>
          </Button>
        </div>
      </div>

      {/* Filter Tabs + Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-xl border border-[var(--gn-border)] bg-[var(--gn-surface-subtle)] p-1 gap-1">
          {(['all', 'blocked', 'danger', 'caution'] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setFilter(key);
                setPage(1);
              }}
              className={`px-3.5 py-1.5 text-[13px] font-semibold rounded-[9px] cursor-pointer transition-all ${
                filter === key
                  ? 'bg-[#0d2a31] text-white shadow-xs'
                  : 'text-[var(--gn-text-secondary)] hover:text-[var(--gn-text)]'
              }`}
            >
              {key === 'all' ? t.options.activity.filterAll : t.verdict[key]}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search
            size={14}
            strokeWidth={1.85}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--gn-text-muted)]"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            placeholder={t.options.activity.searchPlaceholder}
            className="w-full rounded-xl border border-[var(--gn-border)] bg-[var(--gn-surface)] pl-9 pr-3.5 py-2 text-[13px] text-[var(--gn-text)] focus:border-[var(--gn-brand)] focus:outline-none"
          />
        </div>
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
        {pagedEntries.length === 0 ? (
          <div className="p-10 text-center text-[14px] text-[var(--gn-text-muted)]">
            {t.options.activity.empty}
          </div>
        ) : (
          <>
            <section
              aria-labelledby="activity-table-heading"
              className="overflow-auto max-h-[540px] overscroll-contain"
            >
              <table className="w-full min-w-full text-left text-[13px] border-separate border-spacing-0">
                <caption className="sr-only">{t.options.activity.title}</caption>
                <thead className="sticky top-0 z-10 bg-[#0d2a31] text-white">
                  <tr>
                    <th
                      scope="col"
                      className="bg-[#0d2a31] whitespace-nowrap px-4 py-3 font-semibold border-b border-white/10"
                    >
                      {t.options.activity.colTime}
                    </th>
                    <th
                      scope="col"
                      className="bg-[#0d2a31] whitespace-nowrap px-4 py-3 font-semibold border-b border-white/10"
                    >
                      {t.options.activity.colDomain}
                    </th>
                    <th
                      scope="col"
                      className="bg-[#0d2a31] whitespace-nowrap px-4 py-3 font-semibold border-b border-white/10"
                    >
                      {t.options.activity.colVerdict}
                    </th>
                    <th
                      scope="col"
                      className="bg-[#0d2a31] whitespace-nowrap px-4 py-3 font-semibold border-b border-white/10"
                    >
                      {t.options.activity.colScore}
                    </th>
                    <th
                      scope="col"
                      className="bg-[#0d2a31] whitespace-nowrap px-4 py-3 font-semibold border-b border-white/10"
                    >
                      {t.options.activity.colSignal}
                    </th>
                    <th
                      scope="col"
                      className="bg-[#0d2a31] whitespace-nowrap px-3 py-3 font-semibold border-b border-white/10 text-right"
                    >
                      <span className="sr-only">{t.options.activity.quickTrust}</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--gn-border)]">
                  {pagedEntries.map((entry) => {
                    const domain = entry.etldPlusOne;
                    const alreadyTrusted = domain
                      ? config.accessControl.whitelist.some((w) => matchesDomain(domain, w))
                      : false;
                    return (
                      <tr
                        key={entry.id}
                        className="hover:bg-[var(--gn-surface-subtle)]/70 transition-colors last:[&>td]:border-b-0"
                      >
                        <td className="px-4 py-3 font-mono-num text-[var(--gn-text-secondary)] whitespace-nowrap border-b border-[var(--gn-border)]">
                          {new Date(entry.timestamp).toLocaleString(
                            lang === 'vi' ? 'vi-VN' : 'en-US',
                          )}
                        </td>
                        <td
                          title={domain || undefined}
                          className="px-4 py-3 font-mono-num font-semibold max-w-[200px] truncate border-b border-[var(--gn-border)]"
                        >
                          {domain || '—'}
                        </td>
                        <td className="px-4 py-3 border-b border-[var(--gn-border)] whitespace-nowrap">
                          <Badge tone={verdictToTone(entry.verdict)}>
                            {t.verdict[entry.verdict]}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 font-mono-num font-semibold border-b border-[var(--gn-border)]">
                          {entry.riskScore}
                        </td>
                        <td className="px-4 py-3 text-[var(--gn-text-secondary)] border-b border-[var(--gn-border)]">
                          {formatActivitySignal(entry.topSignalKey, lang, domain)}
                        </td>
                        <td className="px-3 py-3 text-right border-b border-[var(--gn-border)] whitespace-nowrap">
                          {domain ? (
                            alreadyTrusted ? (
                              <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[var(--gn-brand)]">
                                <ShieldCheck size={13} strokeWidth={1.85} />
                                <span>{t.options.activity.trustedTag}</span>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleQuickTrust(domain)}
                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--gn-border)] bg-[var(--gn-surface)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--gn-text-secondary)] hover:border-[var(--gn-brand)] hover:text-[var(--gn-brand)] cursor-pointer transition-colors"
                              >
                                {t.options.activity.quickTrust}
                              </button>
                            )
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>

            {/* Pagination Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-[var(--gn-border)] bg-[var(--gn-surface-subtle)] text-[12.5px]">
              <div className="flex items-center gap-3 text-[var(--gn-text-secondary)]">
                <span className="font-mono-num">
                  {t.options.activity.showingRange
                    .replace('{start}', String(startIdx))
                    .replace('{end}', String(endIdx))
                    .replace('{total}', String(totalEntries))}
                </span>

                <label className="inline-flex items-center gap-1.5">
                  <span>{t.options.activity.perPage}:</span>
                  <select
                    aria-label={t.options.activity.perPage}
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setPage(1);
                    }}
                    className="rounded-lg border border-[var(--gn-border)] bg-[var(--gn-surface)] px-2 py-1 text-[12px] font-mono-num text-[var(--gn-text)] focus:border-[var(--gn-brand)] focus:outline-none"
                  >
                    {PAGE_SIZES.map((sz) => (
                      <option key={sz} value={sz}>
                        {sz}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="flex items-center gap-1.5">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  aria-label={t.options.activity.prevPage}
                >
                  <ChevronLeft size={14} strokeWidth={1.85} />
                  <span>{t.options.activity.prevPage}</span>
                </Button>

                {pageNumbers.map((num) => (
                  <button
                    key={num}
                    type="button"
                    aria-current={num === safePage ? 'page' : undefined}
                    onClick={() => setPage(num)}
                    className={`min-w-8 h-8 px-2 rounded-lg text-[12.5px] font-mono-num font-semibold cursor-pointer transition-colors ${
                      num === safePage
                        ? 'bg-[#0d2a31] text-white'
                        : 'bg-[var(--gn-surface)] border border-[var(--gn-border)] text-[var(--gn-text-secondary)] hover:text-[var(--gn-text)]'
                    }`}
                  >
                    {num}
                  </button>
                ))}

                <Button
                  variant="secondary"
                  size="sm"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  aria-label={t.options.activity.nextPage}
                >
                  <span>{t.options.activity.nextPage}</span>
                  <ChevronRight size={14} strokeWidth={1.85} />
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
