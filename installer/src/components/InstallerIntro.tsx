import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { AtmosMark } from "@/components/AtmosMark";

const SIGNATURE_STROKES: ReadonlyArray<{
  id: string;
  d: string;
  delay: number;
  duration: number;
}> = [
  { id: "a-arch", d: "M 42 96 C 54 44, 72 16, 84 16 C 95 16, 94 68, 102 94", delay: 0.08, duration: 0.52 },
  { id: "a-cross", d: "M 54 68 C 76 62, 102 58, 124 56", delay: 0.55, duration: 0.28 },
  { id: "t-stem", d: "M 136 26 C 131 56, 130 84, 144 88 C 154 91, 163 78, 170 62", delay: 0.82, duration: 0.4 },
  { id: "t-cross", d: "M 121 48 C 138 45, 152 43, 164 43", delay: 1.2, duration: 0.24 },
  {
    id: "m-arches",
    d: "M 172 86 C 176 58, 184 48, 192 48 C 200 48, 200 72, 202 86 C 206 60, 214 48, 224 48 C 234 48, 234 74, 238 86 C 244 88, 250 76, 254 62",
    delay: 1.42,
    duration: 0.58,
  },
  {
    id: "o-loop",
    d: "M 276 54 C 264 48, 254 58, 255 72 C 256 86, 270 90, 280 80 C 288 72, 286 58, 276 54",
    delay: 1.98,
    duration: 0.38,
  },
  {
    id: "s-flourish",
    d: "M 294 58 C 302 46, 316 48, 316 56 C 316 66, 294 68, 294 78 C 294 88, 314 88, 328 74 C 310 98, 210 106, 62 108",
    delay: 2.34,
    duration: 0.58,
  },
];

interface InstallerIntroProps {
  onComplete: () => void;
}

export function InstallerIntro({ onComplete }: InstallerIntroProps) {
  const [phase, setPhase] = useState<"signature" | "morph" | "done">(() => {
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return "done";
    }
    return "signature";
  });

  useEffect(() => {
    if (phase === "done") {
      onComplete();
      return;
    }
    const morphTimer = window.setTimeout(() => setPhase("morph"), 2950);
    const doneTimer = window.setTimeout(() => setPhase("done"), 3600);
    return () => {
      window.clearTimeout(morphTimer);
      window.clearTimeout(doneTimer);
    };
  }, [phase, onComplete]);

  return (
    <AnimatePresence>
      {phase !== "done" && (
        <motion.div
          key="installer-intro"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          onClick={() => setPhase("done")}
          className="fixed inset-0 z-50 flex cursor-pointer flex-col items-center justify-center bg-[#09090B]/98 backdrop-blur-2xl"
        >
          <div className="relative flex h-32 w-[320px] items-center justify-center">
            <motion.svg
              viewBox="0 0 380 128"
              className="absolute inset-0 h-full w-full overflow-visible"
              animate={{
                opacity: phase === "morph" ? 0 : 1,
                scale: phase === "morph" ? 0.95 : 1,
                filter: phase === "morph" ? "blur(8px)" : "blur(0px)",
              }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            >
              <defs>
                <linearGradient id="installer-sig-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#B8A9FF" />
                  <stop offset="50%" stopColor="#FFFFFF" />
                  <stop offset="100%" stopColor="#7C5CFF" />
                </linearGradient>
              </defs>
              {SIGNATURE_STROKES.map((stroke) => (
                <motion.path
                  key={stroke.id}
                  d={stroke.d}
                  fill="none"
                  stroke="url(#installer-sig-grad)"
                  strokeWidth={4.2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={{ pathLength: 0, opacity: 0.2 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{
                    pathLength: { duration: stroke.duration, delay: stroke.delay, ease: [0.42, 0, 0.2, 1] },
                    opacity: { duration: 0.16, delay: stroke.delay },
                  }}
                />
              ))}
            </motion.svg>

            <motion.div
              initial={{ opacity: 0, scale: 0.94, filter: "blur(8px)" }}
              animate={{
                opacity: phase === "morph" ? 1 : 0,
                scale: phase === "morph" ? 1 : 0.94,
                filter: phase === "morph" ? "blur(0px)" : "blur(8px)",
              }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="flex items-center justify-center gap-3 text-center text-3xl font-semibold tracking-[0.28em] text-white"
            >
              <AtmosMark className="h-8 w-8 shrink-0" />
              <span>ATMOS</span>
            </motion.div>
          </div>
          <p className="mt-4 text-[11px] tracking-[0.18em] text-white/40 uppercase">Setup</p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
