import { motion } from "motion/react";
import { cn } from "@/lib/utils";

export interface SegmentOption<T extends string | number> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string | number> {
  options: ReadonlyArray<SegmentOption<T>>;
  value: T;
  onChange: (value: T) => void;
  layoutId?: string;
  reducedMotion?: boolean;
  className?: string;
}

export function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  layoutId = "segmented-pill",
  reducedMotion = false,
  className,
}: SegmentedControlProps<T>) {
  return (
    <div
      className={cn(
        "inline-flex items-center gap-1 rounded-xl border border-[var(--atmos-border-subtle)] bg-black/35 p-1",
        className,
      )}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={String(option.value)}
            type="button"
            onClick={() => onChange(option.value)}
            className={cn(
              "atmos-accent-ring relative cursor-pointer whitespace-nowrap rounded-lg px-3 py-1.5 text-[12px] font-medium transition-colors",
              active
                ? "text-[var(--atmos-text-primary)]"
                : "text-[var(--atmos-text-secondary)] hover:text-[var(--atmos-text-primary)]",
            )}
          >
            {active && (
              <motion.span
                layoutId={reducedMotion ? undefined : layoutId}
                transition={{ duration: reducedMotion ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
                className="absolute inset-0 rounded-lg border border-white/10 bg-[var(--atmos-surface-elevated)] shadow-sm"
              />
            )}
            <span className="relative z-10">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
