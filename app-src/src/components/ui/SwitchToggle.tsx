interface SwitchToggleProps {
  disabled?: boolean;
  checked: boolean;
  onChange: () => void;
  label: string;
}

export function SwitchToggle({ checked, onChange, label, disabled }: SwitchToggleProps) {
  return (
    <button
      type="button"
      role="switch" disabled={disabled}
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
        checked
          ? 'bg-[#F5B544] border-[#FFC966]/60 shadow-[0_0_14px_-4px_rgba(245,181,68,0.65)]'
          : 'bg-[var(--bg-elevated)] border-[var(--border-strong)]'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 rounded-full shadow-sm transition-transform duration-150 ${
          checked
            ? '-translate-x-1 bg-[#1A1206]'
            : '-translate-x-6 bg-[var(--text-muted)]'
        }`}
      />
    </button>
  );
}
