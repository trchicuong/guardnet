import * as SwitchPrimitive from '@radix-ui/react-switch';

export function Switch({
  checked,
  onCheckedChange,
  disabled = false,
  ariaLabel,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  ariaLabel?: string;
}) {
  return (
    <SwitchPrimitive.Root
      checked={checked}
      onCheckedChange={onCheckedChange}
      disabled={disabled}
      aria-label={ariaLabel}
      className="relative inline-flex h-[26px] w-[44px] shrink-0 cursor-pointer items-center rounded-full border border-transparent bg-[var(--gn-border-strong)] transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gn-brand-bright)] data-[state=checked]:bg-[var(--gn-brand)] disabled:cursor-not-allowed disabled:opacity-45"
    >
      <SwitchPrimitive.Thumb className="pointer-events-none block h-[22px] w-[22px] translate-x-[2px] rounded-full bg-white shadow-sm transition-transform duration-200 data-[state=checked]:translate-x-[20px]" />
    </SwitchPrimitive.Root>
  );
}
