import { cn } from "@/lib/utils";

interface SliderControlProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  valueLabel?: string;
  disabled?: boolean;
  onChange: (value: number) => void;
  className?: string;
}

export function SliderControl({
  label,
  value,
  min,
  max,
  step = 0.05,
  valueLabel,
  disabled = false,
  onChange,
  className,
}: SliderControlProps) {
  const ratio = max > min ? ((value - min) / (max - min)) * 100 : 0;

  return (
    <label className={cn("block space-y-2", disabled && "opacity-50", className)}>
      <div className="flex items-center justify-between text-[12px]">
        <span className="font-medium text-[var(--atmos-text-primary)]">{label}</span>
        <span className="font-mono text-[11px] tabular-nums text-[var(--atmos-text-secondary)]">
          {valueLabel ?? value.toFixed(2)}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{
          background: `linear-gradient(to right, var(--atmos-accent) 0%, var(--atmos-accent) ${ratio}%, rgba(255,255,255,0.12) ${ratio}%, rgba(255,255,255,0.12) 100%)`,
        }}
        className="h-1.5 w-full cursor-pointer appearance-none rounded-full accent-[var(--atmos-accent)] disabled:cursor-not-allowed"
      />
    </label>
  );
}
