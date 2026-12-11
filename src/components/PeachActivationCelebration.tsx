import { useEffect } from "react";
import { Check, Sparkles, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { LicenseState } from "@/types/contracts";

interface PeachActivationCelebrationProps {
  license: LicenseState | null;
  reducedMotion?: boolean;
  onComplete: () => void;
}

const PARTICLES = [
  { x: "14%", y: "25%", delay: 0.1, size: 5 },
  { x: "26%", y: "68%", delay: 0.32, size: 3 },
  { x: "76%", y: "22%", delay: 0.2, size: 4 },
  { x: "88%", y: "59%", delay: 0.44, size: 5 },
  { x: "65%", y: "78%", delay: 0.16, size: 3 },
  { x: "37%", y: "17%", delay: 0.5, size: 4 },
  { x: "9%", y: "74%", delay: 0.38, size: 3 },
  { x: "92%", y: "34%", delay: 0.28, size: 3 },
];

export function PeachActivationCelebration({
  license,
  reducedMotion = false,
  onComplete,
}: PeachActivationCelebrationProps) {
  useEffect(() => {
    if (!license) return;
    const timeout = window.setTimeout(onComplete, reducedMotion ? 2200 : 5600);
    return () => window.clearTimeout(timeout);
  }, [license, onComplete, reducedMotion]);

  const maxDevices = license?.maxDevices ?? 1;
  const tierLabel = maxDevices === 1 ? "1 device" : `${maxDevices} devices`;

  return (
    <AnimatePresence>
      {license && (
        <motion.div
          key="peach-activation-celebration"
          initial={reducedMotion ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reducedMotion ? 0 : 0.34 }}
          className="fixed inset-0 z-[150] flex items-center justify-center overflow-hidden bg-[#09060B]/95 px-5 py-8 backdrop-blur-2xl"
          role="dialog"
          aria-modal="true"
          aria-label="Atmos Peach activated"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(ellipse at 50% 48%, rgba(245,151,185,.24), transparent 36%), radial-gradient(ellipse at 18% 10%, rgba(244,177,198,.12), transparent 40%), radial-gradient(ellipse at 90% 90%, rgba(235,129,166,.14), transparent 38%)",
            }}
          />
          {!reducedMotion && PARTICLES.map((particle, index) => (
            <motion.span
              key={index}
              aria-hidden="true"
              className="pointer-events-none absolute rounded-full bg-[#F3A0C2]"
              style={{ left: particle.x, top: particle.y, width: particle.size, height: particle.size, boxShadow: "0 0 18px rgba(243,160,194,.82)" }}
              initial={{ opacity: 0, scale: 0.3, y: 14 }}
              animate={{ opacity: [0, 0.85, 0.35], scale: [0.5, 1.15, 0.8], y: [-8, -28, -54] }}
              transition={{ delay: particle.delay, duration: 3.8, repeat: Infinity, repeatType: "mirror", ease: "easeInOut" }}
            />
          ))}
          <button
            type="button"
            aria-label="Close activation confirmation"
            onClick={onComplete}
            className="absolute right-5 top-5 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-white/55 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>

          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 22, scale: 0.96, filter: "blur(10px)" }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
            transition={{ duration: reducedMotion ? 0 : 0.68, delay: reducedMotion ? 0 : 0.12, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-[1] flex w-full max-w-[540px] flex-col items-center text-center"
          >
            <div className="relative mb-8 flex h-28 w-28 items-center justify-center">
              {!reducedMotion && (
                <>
                  <motion.span
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full border border-[#F4A5CF]/45"
                    initial={{ scale: 0.55, opacity: 0 }}
                    animate={{ scale: [0.72, 1.55], opacity: [0.75, 0] }}
                    transition={{ duration: 2, repeat: Infinity, ease: "easeOut" }}
                  />
                  <motion.span
                    aria-hidden="true"
                    className="absolute inset-2 rounded-full border border-[#F7C3D5]/35"
                    animate={{ rotate: 360 }}
                    transition={{ duration: 14, repeat: Infinity, ease: "linear" }}
                  />
                </>
              )}
              <motion.div
                initial={reducedMotion ? false : { scale: 0.45, rotate: -18 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: "spring", stiffness: 190, damping: 16, delay: reducedMotion ? 0 : 0.18 }}
                className="relative flex h-[76px] w-[76px] items-center justify-center rounded-[27px] border border-[#FFD0E8]/40 bg-gradient-to-br from-[#FFE0EA] via-[#F3A6C2] to-[#D8789F] text-[#351522] shadow-[0_0_58px_rgba(243,144,181,.38),inset_0_1px_0_rgba(255,255,255,.78)]"
              >
                <Check className="h-9 w-9 stroke-[2.4]" />
              </motion.div>
            </div>

            <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.26em] text-[#F3A6CE]">
              <Sparkles className="h-3.5 w-3.5" />
              Atmos Peach
            </p>
            <h1 className="mt-4 text-[clamp(36px,7vw,58px)] font-semibold leading-[0.98] tracking-[-0.06em] text-white">
              Peach is yours.
            </h1>
            <p className="mt-4 max-w-[390px] text-[13px] leading-relaxed text-white/55">
              Your license is verified and this device is activated. The full Atmos experience is ready.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
              <span className="rounded-full border border-[#F3A0CD]/25 bg-[#F3A0CD]/[0.08] px-3.5 py-2 text-[10px] font-semibold text-[#F5B4D5]">
                {tierLabel} license
              </span>
              <span className="rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-2 text-[10px] font-medium text-white/55">
                Lifetime edition
              </span>
            </div>

            <button
              type="button"
              onClick={onComplete}
              className="mt-9 inline-flex h-11 items-center justify-center rounded-xl bg-gradient-to-r from-[#F6BDD1] via-[#ED9CB9] to-[#DD7D9F] px-7 text-[11px] font-bold text-[#351522] shadow-[0_8px_30px_rgba(229,119,158,.28)] transition hover:brightness-110"
            >
              Enter Atmos Peach
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
