import type { VerdictLevel } from '../../core/engine/types';

type Tone = 'safe' | 'caution' | 'danger' | 'neutral';

const TONE_CLASSES: Record<Tone, string> = {
  safe: 'bg-[var(--gn-brand-soft)] border-[var(--gn-brand)]/25 text-[var(--gn-text)]',
  caution: 'bg-[var(--gn-caution-soft)] border-[var(--gn-caution)]/25 text-[var(--gn-text)]',
  danger: 'bg-[var(--gn-danger-soft)] border-[var(--gn-danger)]/25 text-[var(--gn-text)]',
  neutral: 'bg-[var(--gn-surface-subtle)] border-[var(--gn-border)] text-[var(--gn-text)]',
};

const DOT_CLASSES: Record<Tone, string> = {
  safe: 'bg-[var(--gn-brand)]',
  caution: 'bg-[var(--gn-caution)]',
  danger: 'bg-[var(--gn-danger)]',
  neutral: 'bg-[var(--gn-text-muted)]',
};

export function verdictToTone(verdict: VerdictLevel | null | undefined): Tone {
  if (verdict === 'safe') return 'safe';
  if (verdict === 'caution') return 'caution';
  if (verdict === 'danger' || verdict === 'blocked') return 'danger';
  return 'neutral';
}

export function Badge({
  tone = 'neutral',
  className = '',
  children,
}: {
  tone?: Tone;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[12px] font-semibold rounded-full border ${TONE_CLASSES[tone]} ${className}`}
    >
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 rounded-full shrink-0 ${DOT_CLASSES[tone]}`}
      />
      {children}
    </span>
  );
}
