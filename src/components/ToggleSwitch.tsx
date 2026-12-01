import { cn } from "@/lib/utils";

interface ToggleSwitchProps {
  label: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
  className?: string;
}

export function ToggleSwitch({
  label,
  description,
  checked,
  disabled = false,
  onChange,
  className,
}: ToggleSwitchProps) {
  return (
    <div className={cn("flex items-center justify-between gap-4", className)}>
      <div className="min-w-0">
        <div className="text-[13px] font-medium text-[var(--atmos-text-primary)]">{label}</div>
        {description && (
          <p className="mt-0.5 text-[12px] leading-snug text-[var(--atmos-text-secondary)]">
            {description}
          </p>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          "atmos-accent-ring relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-50",
          checked
            ? "border-[rgba(var(--atmos-accent-rgb),0.55)] bg-[var(--atmos-accent)]"
            : "border-[var(--atmos-border-strong)] bg-white/[0.08]",
        )}
      >
        <span
          className={cn(
            "inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform duration-200",
            checked ? "translate-x-5.5" : "translate-x-1",
          )}
        />
      </button>
    </div>
  );
}
