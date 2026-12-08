import { KeyRound, Lock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { sendMessage } from '../../platform/messaging';
import { useI18n } from '../i18n';
import { Button } from './Button';
import { Modal } from './Modal';

export function PinPromptModal({
  open,
  onOpenChange,
  onUnlocked,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUnlocked: () => void | Promise<void>;
}) {
  const { t } = useI18n();
  const [mode, setMode] = useState<'pin' | 'recovery'>('pin');
  const [pin, setPin] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [lockSeconds, setLockSeconds] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      setMode('pin');
      setPin('');
      setRecoveryCode('');
      setError(null);
      setLockSeconds(0);
      return;
    }
    void (async () => {
      try {
        const status = await sendMessage('getPinLockoutStatus', undefined);
        if (status.locked) {
          const secs = Math.max(1, Math.ceil(status.remainingMs / 1000));
          setLockSeconds(secs);
          setError(t.pinModal.lockedOut.replace('{seconds}', String(secs)));
        }
      } catch {
        // Ignore status check error
      }
    })();
  }, [open, t.pinModal.lockedOut]);

  useEffect(() => {
    if (lockSeconds <= 0) return;
    const timer = setInterval(() => {
      setLockSeconds((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [lockSeconds]);

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || lockSeconds > 0) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await sendMessage('verifyPin', { pin });
      if (res.ok) {
        onOpenChange(false);
        await onUnlocked();
        return;
      }
      if (res.locked) {
        const secs = Math.max(1, Math.ceil(res.remainingMs / 1000));
        setLockSeconds(secs);
        setError(t.pinModal.lockedOut.replace('{seconds}', String(secs)));
      } else {
        setError(t.pinModal.wrongPin);
      }
      setPin('');
    } catch {
      setError(t.common.unknownError);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecoverySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || lockSeconds > 0) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await sendMessage('recoverPinWithCode', { recoveryCode });
      if (res.ok) {
        onOpenChange(false);
        await onUnlocked();
        return;
      }
      if (res.locked && res.remainingMs) {
        const secs = Math.max(1, Math.ceil(res.remainingMs / 1000));
        setLockSeconds(secs);
        setError(t.pinModal.lockedOut.replace('{seconds}', String(secs)));
      } else {
        setError(t.pinModal.invalidRecovery);
      }
    } catch {
      setError(t.common.unknownError);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={mode === 'pin' ? t.pinModal.title : t.pinModal.recoveryTitle}
      description={mode === 'pin' ? t.pinModal.subtitle : t.pinModal.recoverySubtitle}
    >
      {mode === 'pin' ? (
        <form onSubmit={handlePinSubmit} className="space-y-4">
          <div className="relative">
            <Lock
              size={16}
              strokeWidth={1.75}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--gn-text-muted)]"
            />
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={pin}
              aria-label={t.pinModal.pinPlaceholder}
              aria-invalid={Boolean(error)}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
              placeholder={t.pinModal.pinPlaceholder}
              className="w-full h-10 rounded-xl border border-[var(--gn-border)] bg-[var(--gn-canvas)] pl-10 pr-3.5 text-[14px] font-mono-num tracking-widest text-[var(--gn-text)] focus:border-[var(--gn-brand)] focus:outline-none"
            />
          </div>

          {error ? (
            <div role="alert" className="text-[13px] text-[var(--gn-danger)]">
              {lockSeconds > 0
                ? t.pinModal.lockedOut.replace('{seconds}', String(lockSeconds))
                : error}
            </div>
          ) : null}

          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setMode('recovery');
              }}
              className="text-xs text-[var(--gn-brand)] hover:underline cursor-pointer"
            >
              {t.pinModal.forgotPin}
            </button>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={() => onOpenChange(false)}>
                {t.common.cancel}
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={submitting || lockSeconds > 0 || pin.length < 4}
              >
                {t.pinModal.verify}
              </Button>
            </div>
          </div>
        </form>
      ) : (
        <form onSubmit={handleRecoverySubmit} className="space-y-4">
          <div className="relative">
            <KeyRound
              size={16}
              strokeWidth={1.75}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--gn-text-muted)]"
            />
            <input
              type="text"
              value={recoveryCode}
              aria-label={t.pinModal.recoveryPlaceholder}
              aria-invalid={Boolean(error)}
              onChange={(e) => setRecoveryCode(e.target.value.toUpperCase())}
              placeholder={t.pinModal.recoveryPlaceholder}
              className="w-full h-10 rounded-xl border border-[var(--gn-border)] bg-[var(--gn-canvas)] pl-10 pr-3.5 text-[14px] font-mono-num text-[var(--gn-text)] focus:border-[var(--gn-brand)] focus:outline-none"
            />
          </div>

          {error ? (
            <div role="alert" className="text-[13px] text-[var(--gn-danger)]">
              {lockSeconds > 0
                ? t.pinModal.lockedOut.replace('{seconds}', String(lockSeconds))
                : error}
            </div>
          ) : null}

          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setMode('pin');
              }}
              className="text-xs text-[var(--gn-text-muted)] hover:underline cursor-pointer"
            >
              {t.pinModal.backToPin}
            </button>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={() => onOpenChange(false)}>
                {t.common.cancel}
              </Button>
              <Button
                type="submit"
                variant="danger"
                size="sm"
                disabled={submitting || lockSeconds > 0 || !recoveryCode.trim()}
              >
                {t.pinModal.recoverySubmit}
              </Button>
            </div>
          </div>
        </form>
      )}
    </Modal>
  );
}
