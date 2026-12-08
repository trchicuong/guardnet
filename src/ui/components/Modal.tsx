import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { useI18n } from '../i18n';

export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  const { t } = useI18n();
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[92vw] max-w-md max-h-[88vh] overflow-y-auto overscroll-contain -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-[var(--gn-border)] bg-[var(--gn-surface)] p-6 text-[var(--gn-text)] shadow-[var(--gn-card-shadow-elevated)]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <Dialog.Title className="text-[17px] font-bold tracking-[-0.01em] leading-snug">
                {title}
              </Dialog.Title>
              {description ? (
                <Dialog.Description className="mt-1.5 text-[13px] text-[var(--gn-text-secondary)] leading-relaxed">
                  {description}
                </Dialog.Description>
              ) : null}
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label={t.common.close}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--gn-text-muted)] hover:bg-[var(--gn-surface-subtle)] hover:text-[var(--gn-text)] transition-colors cursor-pointer"
              >
                <X size={16} strokeWidth={1.85} />
              </button>
            </Dialog.Close>
          </div>
          <div className="mt-5">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
