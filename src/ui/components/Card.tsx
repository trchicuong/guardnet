import type { HTMLAttributes } from 'react';

export function Card({ className = '', ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`gn-card bg-[var(--gn-surface)] border border-[var(--gn-border)] rounded-2xl shadow-[var(--gn-card-shadow)] ${className}`}
      {...props}
    />
  );
}
