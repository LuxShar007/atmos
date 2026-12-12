import { useEffect, useRef, useState, type CSSProperties } from "react";
import { evaluateLyricsAtTime, type ParsedLyrics } from "@/lib/lrcParser";
import {
  DEFAULT_APPLE_LYRICS_SETTINGS,
  type AppleLyricsSettings,
} from "@/lib/appleLyricsSettings";
import { cn } from "@/lib/utils";
import type { LyricsClockAnchor } from "@/hooks/useLyricsEngine";
import type { QualityProfile } from "@/types/contracts";

export type AppleAlignment = "left" | "center" | "right";
export type AppleSizeScale = "compact" | "standard" | "stage";

interface AppleStyleLyricsExperienceProps {
  parsed: ParsedLyrics;
  clockAnchor: LyricsClockAnchor;
  getPlaybackMs: () => number;
  motionIntensity: number;
  sizeScale: AppleSizeScale;
  alignment: AppleAlignment;
  reducedMotion: boolean;
  suspended?: boolean;
  fullscreen?: boolean;
  desktopOneByOne?: boolean;
  scaleMultiplier?: number;
  posX?: number;
  posY?: number;
  accentHex?: string;
  qualityProfile?: QualityProfile;
  appleSettings?: AppleLyricsSettings;
}

const BASE_ACTIVE_PX: Record<AppleSizeScale, number> = {
  compact: 21,
  standard: 28,
  stage: 38,
};

export function AppleStyleLyricsExperience({
  parsed,
  clockAnchor,
  getPlaybackMs,
  motionIntensity,
  sizeScale,
  alignment,
  reducedMotion,
  suspended = false,
  fullscreen = false,
  desktopOneByOne = false,
  scaleMultiplier = 1.0,
  posX = 50,
  posY = 50,
  accentHex = "#B8A9FF",
  qualityProfile = "balanced",
  appleSettings = DEFAULT_APPLE_LYRICS_SETTINGS,
}: AppleStyleLyricsExperienceProps) {
  const cameraRef = useRef<HTMLDivElement | null>(null);
  const wordRefs = useRef<Map<string, HTMLSpanElement>>(new Map());
  const lineFillRef = useRef<HTMLDivElement | null>(null);
  const lastActiveRef = useRef<number>(-2);
  const lastInterludeRef = useRef<boolean>(false);

  const [activeIndex, setActiveIndex] = useState<number>(() =>
    evaluateLyricsAtTime(parsed, clockAnchor.baseMs).activeIndex,
  );
  const [inInterlude, setInInterlude] = useState<boolean>(false);

  // Imperative 60fps Apple-style progressive word luminance + gentle 3D camera drift
  useEffect(() => {
    let rafId = 0;
    let disposed = false;
    let lastStepMs = 0;
    const minStepMs = qualityProfile === "power-saver" ? 42 : 0;

    const applyFrame = (nowMs: number, force = false) => {
      if (disposed) return;
      if (!force && minStepMs > 0 && nowMs - lastStepMs < minStepMs) return;
      lastStepMs = nowMs;

      const playbackMs = getPlaybackMs();
      const adjustedPlaybackMs = playbackMs + parsed.offsetMs;
      const evalState = evaluateLyricsAtTime(parsed, playbackMs);

      if (evalState.activeIndex !== lastActiveRef.current) {
        lastActiveRef.current = evalState.activeIndex;
        setActiveIndex(evalState.activeIndex);
      }
      if (evalState.inInterlude !== lastInterludeRef.current) {
        lastInterludeRef.current = evalState.inInterlude;
        setInInterlude(evalState.inInterlude);
      }

      // Gentle Apple-style 3D camera sway
      const camEl = cameraRef.current;
      if (camEl) {
        if (
          reducedMotion ||
          suspended ||
          !clockAnchor.playing ||
          qualityProfile === "power-saver" ||
          appleSettings.cameraDrift === "still"
        ) {
          camEl.style.transform = "perspective(960px) translate3d(0, 0, 0) rotateX(0deg) rotateY(0deg)";
        } else {
          const t = nowMs / 1000;
          const mult =
            (appleSettings.cameraDrift === "cinematic" ? 1.55 : 0.85) *
            Math.min(1.6, Math.max(0.3, motionIntensity));
          const tx = Math.sin(t * 0.42) * 8 * mult;
          const ty = Math.cos(t * 0.34) * 5 * mult;
          const rx = Math.sin(t * 0.28) * 1.4 * mult;
          const ry = Math.cos(t * 0.31) * 1.8 * mult;
          camEl.style.transform = `perspective(960px) translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
        }
      }

      const activeLine =
        evalState.activeIndex >= 0 ? parsed.lines[evalState.activeIndex] : undefined;
      if (!activeLine) return;

      // Line-level fallback: smooth luminance progress without inventing word timestamps
      if (!parsed.hasWordTiming) {
        const lineEl = lineFillRef.current;
        if (lineEl) {
          if (reducedMotion) {
            lineEl.style.opacity = "1";
            lineEl.style.transform = "translate3d(0, 0, 0)";
          } else {
            const p = evalState.lineProgress;
            const alpha = Math.min(1, 0.55 + Math.sin(Math.min(1, p * 1.4) * (Math.PI / 2)) * 0.45);
            const lift = -Math.sin(Math.min(1, p) * Math.PI) * 2.5;
            lineEl.style.opacity = alpha.toFixed(3);
            lineEl.style.transform = `translate3d(0, ${lift.toFixed(1)}px, 0)`;
          }
        }
        return;
      }

      // Word-timed silk illumination
      const isSilk = appleSettings.wordSweepStyle === "silk-glow";
      activeLine.words.forEach((word, wIdx) => {
        const el = wordRefs.current.get(`${activeLine.id}:${wIdx}`);
        if (!el) return;

        if (reducedMotion) {
          const reached = adjustedPlaybackMs >= word.startMs;
          el.style.opacity = reached ? "1" : "0.42";
          el.style.transform = "translate3d(0, 0, 0)";
          return;
        }

        const dur = Math.max(120, word.endMs - word.startMs);
        const rawT = Math.max(0, Math.min(1, (adjustedPlaybackMs - word.startMs) / dur));
        const eased = rawT * rawT * (3 - 2 * rawT); // smoothstep
        const isPast = adjustedPlaybackMs > word.endMs;
        const isUpcoming = adjustedPlaybackMs < word.startMs;

        const opacity = isUpcoming ? 0.36 : isPast ? 0.96 : 0.38 + eased * 0.62;
        const liftY = isUpcoming ? 2 : isPast ? -0.5 : 2 - eased * 3.5;
        const scale = isSilk && !isUpcoming && !isPast ? 1 + Math.sin(eased * Math.PI) * 0.035 : 1;

        el.style.opacity = opacity.toFixed(3);
        el.style.transform = `translate3d(0, ${liftY.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
      });
    };

    const tick = (nowMs: number) => {
      if (disposed) return;
      applyFrame(nowMs, false);
      if (clockAnchor.playing && !suspended && !reducedMotion) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    applyFrame(performance.now(), true);
    if (clockAnchor.playing && !suspended && !reducedMotion) {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [
    parsed,
    clockAnchor,
    getPlaybackMs,
    motionIntensity,
    reducedMotion,
    suspended,
    qualityProfile,
    appleSettings.cameraDrift,
    appleSettings.wordSweepStyle,
  ]);

  const startIdx = Math.max(0, activeIndex - 1);
  const endIdx = Math.min(parsed.lines.length, Math.max(4, activeIndex + 4));
  const visibleLines = parsed.lines.slice(startIdx, endIdx);

  const alignClass =
    alignment === "left"
      ? "items-start text-left"
      : alignment === "right"
        ? "items-end text-right"
        : "items-center text-center";

  const justifyClass =
    alignment === "left"
      ? "justify-start"
      : alignment === "right"
        ? "justify-end"
        : "justify-center";

  const gapClass =
    appleSettings.lineSpacing === "tight"
      ? "gap-2.5"
      : appleSettings.lineSpacing === "airy"
        ? "gap-5"
        : "gap-3.5";

  const activeFontPx = Math.round(BASE_ACTIVE_PX[sizeScale] * scaleMultiplier);
  const inactiveFontPx = Math.max(15, Math.round(activeFontPx * 0.78));

  const scrimClass =
    appleSettings.backgroundContrast === "ambient-wash"
      ? "bg-[radial-gradient(ellipse_at_center,rgba(8,10,16,0.62)_0%,rgba(8,10,16,0.28)_60%,transparent_85%)]"
      : appleSettings.backgroundContrast === "subtle-scrim"
        ? "bg-[radial-gradient(ellipse_at_center,rgba(8,10,16,0.38)_0%,transparent_76%)]"
        : "";

  const stageStyle: CSSProperties =
    desktopOneByOne && fullscreen
      ? {
          position: "absolute",
          left: `${posX}%`,
          top: `${posY}%`,
          transform: "translate(-50%, -50%)",
        }
      : {};

  return (
    <div
      data-lyrics-experience="apple-style"
      data-apple-mode={parsed.hasWordTiming ? "word-timed" : "line-timed"}
      data-apple-suspended={suspended ? "true" : "false"}
      data-lyrics-drag-surface="true"
      style={stageStyle}
      className={cn(
        "relative z-10 flex w-full max-w-[90vw] flex-col justify-center px-6 py-5 select-none",
        fullscreen ? "min-h-[260px]" : "h-full",
        alignClass,
        scrimClass,
      )}
    >
      {inInterlude && (
        <div className="mb-2 flex items-center gap-1.5" aria-label="Instrumental interlude">
          {[0, 1, 2].map((dot) => (
            <span
              key={dot}
              style={{ backgroundColor: accentHex }}
              className="h-1.5 w-1.5 rounded-full opacity-75"
            />
          ))}
        </div>
      )}

      <div
        ref={cameraRef}
        className={cn(
          "flex w-full max-w-3xl flex-col transition-transform duration-300 ease-out will-change-transform",
          alignClass,
          gapClass,
        )}
      >
        {visibleLines.length === 0 ? (
          <div className="text-[16px] font-medium text-white/55">
            Waiting for synchronized lyrics…
          </div>
        ) : (
          visibleLines.map((line, localIdx) => {
            const globalIdx = startIdx + localIdx;
            const delta = globalIdx - activeIndex;
            const isActive = delta === 0;
            const absDelta = Math.abs(delta);
            const inactiveOpacity = absDelta <= 1 ? 0.44 : 0.22;
            const inactiveScale = absDelta <= 1 ? 0.95 : 0.9;

            if (isActive) {
              return (
                <div
                  key={line.id}
                  ref={lineFillRef}
                  style={{ fontSize: `${activeFontPx}px`, lineHeight: 1.18 }}
                  className={cn(
                    "flex flex-wrap gap-x-[0.26em] gap-y-[0.08em] font-bold tracking-[-0.025em] text-white drop-shadow-[0_4px_22px_rgba(0,0,0,0.45)] transition-[opacity,transform] duration-300 ease-out",
                    justifyClass,
                  )}
                >
                  {parsed.hasWordTiming ? (
                    line.words.map((word, wIdx) => (
                      <span
                        key={`${line.id}:${wIdx}`}
                        ref={(node) => {
                          const key = `${line.id}:${wIdx}`;
                          if (node) wordRefs.current.set(key, node);
                          else wordRefs.current.delete(key);
                        }}
                        className="inline-block will-change-transform"
                      >
                        {word.text.trim()}
                      </span>
                    ))
                  ) : (
                    <span>{line.text}</span>
                  )}
                  {line.translation && (
                    <div className="mt-1 w-full text-[13px] font-medium tracking-normal text-white/65">
                      {line.translation}
                    </div>
                  )}
                </div>
              );
            }

            return (
              <div
                key={line.id}
                style={{
                  fontSize: `${inactiveFontPx}px`,
                  lineHeight: 1.24,
                  opacity: inactiveOpacity,
                  transform: `scale(${inactiveScale})`,
                }}
                className="font-semibold tracking-[-0.02em] text-white transition-[opacity,transform] duration-300 ease-out"
              >
                {line.text}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
