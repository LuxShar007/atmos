import { useEffect, useRef, useState } from "react";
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
  const [dragging, setDragging] = useState(false);
  const [draftValue, setDraftValue] = useState(value);
  const lastEmitAtRef = useRef(0);
  const trailingTimerRef = useRef<number | null>(null);
  const latestDraftRef = useRef(value);

  useEffect(() => {
    return () => {
      if (trailingTimerRef.current !== null) {
        window.clearTimeout(trailingTimerRef.current);
      }
    };
  }, []);

  const displayValue = dragging ? draftValue : value;
  const ratio = max > min ? Math.max(0, Math.min(100, ((displayValue - min) / (max - min)) * 100)) : 0;

  const commitChange = (nextVal: number, fromPointer: boolean) => {
    latestDraftRef.current = nextVal;
    setDraftValue(nextVal);
    if (!fromPointer) {
      onChange(nextVal);
      return;
    }
    const now = performance.now();
    if (now - lastEmitAtRef.current >= 70) {
      lastEmitAtRef.current = now;
      if (trailingTimerRef.current !== null) {
        window.clearTimeout(trailingTimerRef.current);
        trailingTimerRef.current = null;
      }
      onChange(nextVal);
    } else if (trailingTimerRef.current === null) {
      trailingTimerRef.current = window.setTimeout(() => {
        trailingTimerRef.current = null;
        lastEmitAtRef.current = performance.now();
        onChange(latestDraftRef.current);
      }, 70);
    }
  };

  const finishDrag = () => {
    if (!dragging) return;
    setDragging(false);
    if (trailingTimerRef.current !== null) {
      window.clearTimeout(trailingTimerRef.current);
      trailingTimerRef.current = null;
      onChange(latestDraftRef.current);
    }
  };

  return (
    <label className={cn("block space-y-2", disabled && "opacity-50", className)}>
      <div className="flex items-center justify-between text-[12px]">
        <span className="font-medium text-[var(--atmos-text-primary)]">{label}</span>
        <span className="font-mono text-[11px] tabular-nums text-[var(--atmos-text-secondary)]">
          {valueLabel && !dragging ? valueLabel : displayValue.toFixed(step >= 1 ? 0 : 2)}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={displayValue}
        disabled={disabled}
        onPointerDown={() => {
          latestDraftRef.current = value;
          setDraftValue(value);
          setDragging(true);
        }}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onBlur={finishDrag}
        onChange={(e) => commitChange(Number(e.target.value), dragging)}
        style={{
          background: `linear-gradient(to right, var(--atmos-accent) 0%, var(--atmos-accent) ${ratio}%, rgba(255,255,255,0.12) ${ratio}%, rgba(255,255,255,0.12) 100%)`,
        }}
        className="h-1.5 w-full cursor-pointer appearance-none rounded-full accent-[var(--atmos-accent)] disabled:cursor-not-allowed"
      />
    </label>
  );
}
