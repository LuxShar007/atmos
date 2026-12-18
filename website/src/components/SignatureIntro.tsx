import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";

const LazyLiquidGlassLogo = lazy(() =>
  import("@/components/reactdrops/liquid-glass-logo").then((m) => ({
    default: m.LiquidGlassLogo,
  })),
);

const SIGNATURE_STROKES: ReadonlyArray<{
  id: string;
  d: string;
  delay: number;
  duration: number;
}> = [
  { id: "a-arch", d: "M 42 96 C 54 44, 72 16, 84 16 C 95 16, 94 68, 102 94", delay: 0.06, duration: 0.42 },
  { id: "a-cross", d: "M 54 68 C 76 62, 102 58, 124 56", delay: 0.36, duration: 0.24 },
  { id: "t-stem", d: "M 136 26 C 131 56, 130 84, 144 88 C 154 91, 163 78, 170 62", delay: 0.54, duration: 0.32 },
  { id: "t-cross", d: "M 121 48 C 138 45, 152 43, 164 43", delay: 0.78, duration: 0.22 },
  {
    id: "m-arches",
    d: "M 172 86 C 176 58, 184 48, 192 48 C 200 48, 200 72, 202 86 C 206 60, 214 48, 224 48 C 234 48, 234 74, 238 86 C 244 88, 250 76, 254 62",
    delay: 0.94,
    duration: 0.48,
  },
  {
    id: "o-loop",
    d: "M 276 54 C 264 48, 254 58, 255 72 C 256 86, 270 90, 280 80 C 288 72, 286 58, 276 54",
    delay: 1.32,
    duration: 0.3,
  },
  {
    id: "s-flourish",
    d: "M 294 58 C 302 46, 316 48, 316 56 C 316 66, 294 68, 294 78 C 294 88, 314 88, 328 74 C 310 98, 210 106, 62 108",
    delay: 1.54,
    duration: 0.46,
  },
];

export function SignatureIntro({ onComplete }: { onComplete?: () => void }) {
  const [phase, setPhase] = useState<"idle" | "signature" | "logo" | "done">("idle");
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      setPhase("done");
      onCompleteRef.current?.();
      return;
    }
    if (
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      (typeof navigator !== "undefined" && navigator.webdriver)
    ) {
      setPhase("done");
      onCompleteRef.current?.();
      return;
    }

    setPhase("signature");
    const logoTimer = window.setTimeout(() => setPhase("logo"), 1500);
    const doneTimer = window.setTimeout(() => {
      setPhase("done");
      onCompleteRef.current?.();
    }, 3200);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        window.clearTimeout(logoTimer);
        window.clearTimeout(doneTimer);
        setPhase("done");
        onCompleteRef.current?.();
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.clearTimeout(logoTimer);
      window.clearTimeout(doneTimer);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const showOverlay = phase === "signature" || phase === "logo";

  return (
    <AnimatePresence>
      {showOverlay && (
        <motion.div
          key="website-intro"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          style={{ willChange: "opacity" }}
          onClick={() => {
            setPhase("done");
            onCompleteRef.current?.();
          }}
          className="fixed inset-0 z-[120] flex items-center justify-center bg-[#07060C]"
          aria-label="Atmos intro animation"
        >
          <div className="relative flex h-56 w-[340px] items-center justify-center sm:w-[400px]">
            {phase === "signature" && (
              <motion.svg
                key="sig-strokes"
                viewBox="0 0 380 128"
                className="h-36 w-full overflow-visible"
                style={{ willChange: "transform, opacity" }}
                initial={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              >
                <defs>
                  <linearGradient id="website-sig-grad" x1="0%" y1="0%" x2="100%" y2="0%">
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
                    stroke="url(#website-sig-grad)"
                    strokeWidth={4.2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    initial={{ pathLength: 0, opacity: 0.25 }}
                    animate={{ pathLength: 1, opacity: 1 }}
                    transition={{
                      pathLength: {
                        duration: stroke.duration,
                        delay: stroke.delay,
                        ease: [0.22, 1, 0.36, 1],
                      },
                      opacity: { duration: 0.1, delay: stroke.delay },
                    }}
                  />
                ))}
              </motion.svg>
            )}

            {phase === "logo" && (
              <motion.div
                key="slow-melt-loading"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
                style={{ willChange: "transform, opacity" }}
                className="flex h-56 w-56 items-center justify-center overflow-hidden rounded-3xl"
              >
                <Suspense fallback={null}>
                  <LazyLiquidGlassLogo
                    logo="/atmos-icon.png"
                    ending="logo"
                    aria-label="Atmos slow melt loading logo"
                    height={224}
                    theme="dark"
                    logoColor="original"
                    logoSize={256}
                    logoScale={0.72}
                    finalLogoScale={1}
                    tile={true}
                    tileColor="#000000"
                    background="#07060C"
                    speed={0.55}
                    decay={2.3}
                    bloom={0.55}
                    dispersion={1.1}
                    delay={0}
                    loop={false}
                    maxDpr={1.1}
                    style={{ width: "100%", height: "100%" }}
                  />
                </Suspense>
              </motion.div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
