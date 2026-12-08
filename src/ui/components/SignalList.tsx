import { AlertTriangle, Info, ShieldAlert } from 'lucide-react';
import type { ThreatSignal } from '../../core/engine/types';
import { formatSignalEvidence, formatSignalMessage, useI18n } from '../i18n';

export function SignalList({
  signals,
  compact = false,
}: {
  signals: readonly ThreatSignal[];
  compact?: boolean;
}) {
  const { lang } = useI18n();

  if (signals.length === 0) return null;

  return (
    <ul className="space-y-2">
      {signals.map((sig) => {
        const isCrit = sig.severity === 'critical' || sig.severity === 'high';
        const isMed = sig.severity === 'medium';
        const colorClass = isCrit
          ? 'text-[var(--gn-danger)]'
          : isMed
            ? 'text-[var(--gn-caution)]'
            : 'text-[var(--gn-brand)]';

        const Icon = isCrit ? ShieldAlert : isMed ? AlertTriangle : Info;
        const text = formatSignalMessage(sig.i18nKey, lang, sig.i18nParams, sig.evidence);
        const evidence = !compact ? formatSignalEvidence(sig, lang) : null;

        return (
          <li
            key={sig.id}
            className={`flex items-start gap-2.5 rounded-xl border border-[var(--gn-border)] bg-[var(--gn-surface-subtle)] ${
              compact ? 'px-3 py-2 text-[12px]' : 'px-3.5 py-2.5 text-[13px]'
            }`}
          >
            <Icon size={16} strokeWidth={1.75} className={`mt-0.5 shrink-0 ${colorClass}`} />
            <div className="min-w-0 flex-1">
              <div className="text-[var(--gn-text)] break-words leading-snug">{text}</div>
              {evidence ? (
                <div className="mt-0.5 font-mono-num text-[12px] text-[var(--gn-text-muted)] truncate">
                  {evidence}
                </div>
              ) : null}
            </div>
            {sig.weight > 0 ? (
              <span className="font-mono-num text-[12px] font-semibold text-[var(--gn-text-muted)] shrink-0">
                +{sig.weight}
              </span>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
