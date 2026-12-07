import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { AtmosMark } from "@/components/AtmosMark";

interface AtmosIntroOverlayProps {
  reducedMotion: boolean;
}

const SIGNATURE_STROKES: ReadonlyArray<{
  id: string;
  d: string;
  delay: number;
  duration: number;
}> = [
  // "A" main arch
  {
    id: "a-arch",
    d: "M 42 96 C 54 44, 72 16, 84 16 C 95 16, 94 68, 102 94",
    delay: 0.05,
    duration: 0.24,
  },
  // "A" crossbar sweeping into "t"
  {
    id: "a-cross",
    d: "M 54 68 C 76 62, 102 58, 124 56",
    delay: 0.25,
    duration: 0.14,
  },
  // "t" vertical stem + tail
  {
    id: "t-stem",
    d: "M 136 26 C 131 56, 130 84, 144 88 C 154 91, 163 78, 170 62",
    delay: 0.36,
    duration: 0.2,
  },
  // "t" crossbar
  {
    id: "t-cross",
    d: "M 121 48 C 138 45, 152 43, 164 43",
    delay: 0.52,
    duration: 0.12,
  },
  // "m" three flowing cursive arches
  {
    id: "m-arches",
    d: "M 172 86 C 176 58, 184 48, 192 48 C 200 48, 200 72, 202 86 C 206 60, 214 48, 224 48 C 234 48, 234 74, 238 86 C 244 88, 250 76, 254 62",
    delay: 0.62,
    duration: 0.26,
  },
  // "o" cursive loop
  {
    id: "o-loop",
    d: "M 276 54 C 264 48, 254 58, 255 72 C 256 86, 270 90, 280 80 C 288 72, 286 58, 276 54",
    delay: 0.84,
    duration: 0.18,
  },
  // "s" cursive flourish + underline sweep
  {
    id: "s-flourish",
    d: "M 294 58 C 302 46, 316 48, 316 56 C 316 66, 294 68, 294 78 C 294 88, 314 88, 328 74 C 310 98, 210 106, 62 108",
    delay: 0.98,
    duration: 0.26,
  },
];

export function AtmosIntroOverlay({ reducedMotion }: AtmosIntroOverlayProps) {
  const [phase, setPhase] = useState<"signature" | "morph" | "done">(
    reducedMotion ? "done" : "signature",
  );

  useEffect(() => {
    if (reducedMotion) return;
    let morphTimer = 0;
    let doneTimer = 0;
    const raf = window.requestAnimationFrame(() => {
      morphTimer = window.setTimeout(() => setPhase("morph"), 1280);
      doneTimer = window.setTimeout(() => setPhase("done"), 1850);
    });
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(morphTimer);
      window.clearTimeout(doneTimer);
    };
  }, [reducedMotion]);

  return (
    <AnimatePresence>
      {phase !== "done" && (
        <motion.div
          key="atmos-intro"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[#09090B]/92"
        >
          <div className="relative flex h-40 w-[380px] items-center justify-center">
            {/* Phase 1: Slow Letter-by-Letter Hand-Signed Autograph of "Atmos" */}
            <motion.svg
              viewBox="0 0 380 128"
              className="absolute inset-0 h-full w-full overflow-visible"
              animate={{
                opacity: phase === "morph" ? 0 : 1,
                scale: phase === "morph" ? 0.94 : 1,
              }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            >
              <defs>
                <linearGradient id="atmos-sig-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#ffffff" />
                  <stop offset="55%" stopColor="var(--atmos-highlight)" />
                  <stop offset="100%" stopColor="#ffffff" />
                </linearGradient>
              </defs>

              {SIGNATURE_STROKES.map((stroke) => (
                <motion.path
                  key={stroke.id}
                  d={stroke.d}
                  fill="none"
                  stroke="url(#atmos-sig-grad)"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={{ pathLength: 0, opacity: 0.85 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{
                    delay: stroke.delay,
                    duration: stroke.duration,
                    ease: [0.25, 0.1, 0.25, 1],
                  }}
                />
              ))}
            </motion.svg>

            {/* Phase 2: Smooth Morph into Atmos Mark + Wordmark */}
            <motion.div
              initial={{ opacity: 0, scale: 1.08, letterSpacing: "0.18em", filter: "blur(12px)" }}
              animate={
                phase === "morph"
                  ? { opacity: 1, scale: 1, letterSpacing: "-0.03em", filter: "blur(0px)" }
                  : { opacity: 0, scale: 1.08, letterSpacing: "0.18em", filter: "blur(12px)" }
              }
              transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
              className="flex items-center gap-3.5 text-[48px] font-semibold text-white"
              style={{ fontFamily: "var(--atmos-font-sans)" }}
            >
              <AtmosMark className="h-10 w-10 shrink-0" />
              <span>Atmos</span>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
