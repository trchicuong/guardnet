import type { ButtonHTMLAttributes } from 'react';

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost';
type Size = 'sm' | 'md';

const VARIANT_CLASSES: Record<Variant, string> = {
  primary:
    'bg-[var(--gn-brand)] text-white hover:bg-[var(--gn-brand-hover)] border border-transparent shadow-xs',
  secondary:
    'bg-[var(--gn-surface)] text-[var(--gn-text)] border border-[var(--gn-border)] hover:bg-[var(--gn-surface-subtle)] hover:border-[var(--gn-border-strong)]',
  danger: 'bg-[var(--gn-danger)] text-white hover:opacity-90 border border-transparent shadow-xs',
  ghost:
    'bg-transparent text-[var(--gn-text-secondary)] hover:bg-[var(--gn-surface-subtle)] hover:text-[var(--gn-text)] border border-transparent',
};

const SIZE_CLASSES: Record<Size, string> = {
  sm: 'min-h-[34px] px-3.5 py-1.5 text-[13px] rounded-xl',
  md: 'min-h-[40px] px-4 py-2 text-[14px] rounded-xl',
};

export function Button({
  variant = 'secondary',
  size = 'md',
  className = '',
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
}) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-1.5 font-semibold transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gn-brand-bright)] disabled:opacity-45 disabled:cursor-not-allowed ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...props}
    />
  );
}
