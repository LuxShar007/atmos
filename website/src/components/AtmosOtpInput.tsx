import { useEffect, useRef } from "react";

interface AtmosOtpInputProps {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  error?: boolean;
  expired?: boolean;
  success?: boolean;
  onComplete?: (code: string) => void;
}

export function AtmosOtpInput({
  value,
  onChange,
  disabled = false,
  error = false,
  expired = false,
  success = false,
  onComplete,
}: AtmosOtpInputProps) {
  const inputsRef = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? "");

  useEffect(() => {
    if (!disabled && value.length === 0) {
      inputsRef.current[0]?.focus();
    }
  }, [disabled, value.length]);

  const commitDigits = (nextArr: string[]) => {
    const joined = nextArr.join("").slice(0, 6);
    onChange(joined);
    if (joined.length === 6 && /^\d{6}$/.test(joined)) {
      onComplete?.(joined);
    }
  };

  const handleChange = (index: number, raw: string) => {
    const clean = raw.replace(/\D/g, "");
    if (!clean) {
      const next = [...digits];
      next[index] = "";
      commitDigits(next);
      return;
    }

    const next = [...digits];
    let cursor = index;
    for (const ch of clean) {
      if (cursor >= 6) break;
      next[cursor] = ch;
      cursor += 1;
    }
    commitDigits(next);
    const focusIdx = Math.min(5, cursor);
    inputsRef.current[focusIdx]?.focus();
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace") {
      if (digits[index]) {
        const next = [...digits];
        next[index] = "";
        commitDigits(next);
      } else if (index > 0) {
        const next = [...digits];
        next[index - 1] = "";
        commitDigits(next);
        inputsRef.current[index - 1]?.focus();
      }
      e.preventDefault();
    } else if (e.key === "ArrowLeft" && index > 0) {
      inputsRef.current[index - 1]?.focus();
      e.preventDefault();
    } else if (e.key === "ArrowRight" && index < 5) {
      inputsRef.current[index + 1]?.focus();
      e.preventDefault();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    const next = Array.from({ length: 6 }, (_, i) => pasted[i] ?? "");
    commitDigits(next);
    inputsRef.current[Math.min(5, pasted.length)]?.focus();
  };

  const borderState = success
    ? "border-emerald-400/70 bg-emerald-500/10 text-emerald-100 shadow-[0_0_20px_rgba(52,211,153,0.18)]"
    : error || expired
      ? "border-rose-400/70 bg-rose-500/10 text-rose-100 shadow-[0_0_20px_rgba(244,63,94,0.18)]"
      : "border-white/15 bg-[#0A0912]/90 text-white focus:border-[#8065FF] focus:bg-[#120F22] focus:shadow-[0_0_0_3px_rgba(128,101,255,0.22)]";

  return (
    <div
      role="group"
      aria-label="Six-digit verification code"
      className="flex items-center justify-center gap-2 sm:gap-2.5"
    >
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(el) => {
            inputsRef.current[index] = el;
          }}
          type="text"
          inputMode="numeric"
          autoComplete={index === 0 ? "one-time-code" : "off"}
          maxLength={6}
          disabled={disabled}
          aria-label={`Verification digit ${index + 1}`}
          value={digit}
          onChange={(e) => handleChange(index, e.target.value)}
          onKeyDown={(e) => handleKeyDown(index, e)}
          onPaste={handlePaste}
          className={`h-12 w-10 rounded-xl border text-center font-mono text-lg font-semibold outline-none transition-all duration-150 sm:h-13 sm:w-11 ${borderState} disabled:cursor-not-allowed disabled:opacity-50`}
        />
      ))}
    </div>
  );
}
