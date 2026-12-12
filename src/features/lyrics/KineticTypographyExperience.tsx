import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { evaluateLyricsAtTime, type LyricLine, type ParsedLyrics } from "@/lib/lrcParser";
import {
  DEFAULT_KINETIC_SETTINGS,
  type KineticTypographySettings,
} from "@/lib/kineticTypographySettings";
import { cn } from "@/lib/utils";
import type { LyricsClockAnchor } from "@/hooks/useLyricsEngine";
import type { QualityProfile } from "@/types/contracts";

export type KineticAlignment = "left" | "center" | "right";
export type KineticSizeScale = "compact" | "standard" | "stage";

interface KineticTypographyExperienceProps {
  parsed: ParsedLyrics;
  clockAnchor: LyricsClockAnchor;
  getPlaybackMs: () => number;
  motionIntensity: number;
  sizeScale: KineticSizeScale;
  alignment: KineticAlignment;
  reducedMotion: boolean;
  suspended?: boolean;
  fullscreen?: boolean;
  desktopOneByOne?: boolean;
  scaleMultiplier?: number;
  posX?: number;
  posY?: number;
  accentHex?: string;
  qualityProfile?: QualityProfile;
  kineticSettings?: KineticTypographySettings;
}

const STOP_WORDS = new Set([
  "a",
  "an",
  "the",
  "and",
  "or",
  "but",
  "in",
  "on",
  "at",
  "to",
  "for",
  "of",
  "is",
  "it",
  "my",
  "me",
  "we",
  "you",
  "i",
]);

function selectFocalWordIndices(line: LyricLine | undefined): Set<number> {
  const focal = new Set<number>();
  if (!line || line.words.length === 0) return focal;

  let bestIdx = -1;
  let bestScore = -1;
  line.words.forEach((word, idx) => {
    const clean = word.text.trim().replace(/[^a-zA-Z0-9']/g, "");
    if (!clean) return;
    const isStop = STOP_WORDS.has(clean.toLowerCase());
    const score = clean.length + (isStop ? -4 : 3) + (idx === line.words.length - 1 ? 1.5 : 0);
    if (score > bestScore) {
      bestScore = score;
      bestIdx = idx;
    }
  });

  if (bestIdx >= 0) {
    focal.add(bestIdx);
  }
  return focal;
}

const BASE_HERO_SIZE_PX: Record<KineticSizeScale, number> = {
  compact: 24,
  standard: 34,
  stage: 48,
};

export function KineticTypographyExperience({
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
  kineticSettings = DEFAULT_KINETIC_SETTINGS,
}: KineticTypographyExperienceProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const heroLineRef = useRef<HTMLDivElement | null>(null);
  const wordRefs = useRef<Map<string, HTMLSpanElement>>(new Map());
  const lastActiveRef = useRef<number>(-2);
  const lastInterludeRef = useRef<boolean>(false);

  const [activeIndex, setActiveIndex] = useState<number>(() =>
    evaluateLyricsAtTime(parsed, clockAnchor.baseMs).activeIndex,
  );
  const [inInterlude, setInInterlude] = useState<boolean>(false);

  const activeLine = activeIndex >= 0 ? parsed.lines[activeIndex] : undefined;
  const prevLine = activeIndex > 0 ? parsed.lines[activeIndex - 1] : undefined;
  const nextLine =
    activeIndex >= 0 && activeIndex + 1 < parsed.lines.length
      ? parsed.lines[activeIndex + 1]
      : undefined;

  const focalIndices = useMemo(() => selectFocalWordIndices(activeLine), [activeLine]);

  // Imperative GPU transform & opacity choreography (zero React re-renders per frame)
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

      const currentLine =
        evalState.activeIndex >= 0 ? parsed.lines[evalState.activeIndex] : undefined;
      if (!currentLine) return;

      const speed = Math.min(1.6, Math.max(0.6, kineticSettings.motionSpeed));
      const intensity = Math.min(1.6, Math.max(0.3, motionIntensity));

      // Line-level fallback when source lacks explicit word-level timestamps
      if (!parsed.hasWordTiming) {
        const lineEl = heroLineRef.current;
        if (lineEl) {
          if (reducedMotion) {
            lineEl.style.transform = "translate3d(0, 0, 0) scale(1)";
            lineEl.style.opacity = "1";
          } else {
            const p = evalState.lineProgress;
            const enterT = Math.min(1, p / Math.max(0.14, 0.26 / speed));
            const exitT = p > 0.86 ? Math.min(1, (p - 0.86) / 0.14) : 0;
            const easedEnter = 1 - Math.pow(1 - enterT, 3);
            const yPx = (1 - easedEnter) * 20 * intensity - exitT * 14 * intensity;
            const scale = 0.94 + easedEnter * 0.06 - exitT * 0.04;
            const rot = (1 - easedEnter) * -1.4 * intensity + exitT * 1.1 * intensity;
            const opacity = Math.min(1, 0.25 + easedEnter * 0.75) * (1 - exitT * 0.72);
            lineEl.style.transform = `translate3d(0, ${yPx.toFixed(1)}px, 0) scale(${scale.toFixed(3)}) rotate(${rot.toFixed(2)}deg)`;
            lineEl.style.opacity = opacity.toFixed(3);
          }
        }
        return;
      }

      // Word-level kinetic typography using actual word timestamps
      const heroEl = heroLineRef.current;
      if (heroEl) {
        heroEl.style.transform = "translate3d(0, 0, 0) scale(1)";
        heroEl.style.opacity = "1";
      }

      const transitionStyle = kineticSettings.transitionStyle;
      currentLine.words.forEach((word, wIdx) => {
        const el = wordRefs.current.get(`${currentLine.id}:${wIdx}`);
        if (!el) return;

        if (reducedMotion) {
          const reached = adjustedPlaybackMs >= word.startMs;
          el.style.transform = "translate3d(0, 0, 0) scale(1)";
          el.style.opacity = reached ? "1" : "0.35";
          return;
        }

        const leadMs = Math.round(90 / speed);
        const settleMs = Math.round(220 / speed);
        const rel = adjustedPlaybackMs - (word.startMs - leadMs);
        const rawT = Math.max(0, Math.min(1, rel / (leadMs + settleMs)));
        const eased = 1 - Math.pow(1 - rawT, 3);
        const isCurrent = adjustedPlaybackMs >= word.startMs && adjustedPlaybackMs <= word.endMs;
        const isDone = adjustedPlaybackMs > word.endMs;

        const dir = wIdx % 2 === 0 ? 1 : -1;
        let startY = 18 * intensity;
        let startX = 0;
        let startRot = dir * 3.2 * intensity;
        let startScale = 0.84;

        if (transitionStyle === "cinematic-drift") {
          startX = dir * 16 * intensity;
          startY = 8 * intensity;
          startRot = dir * 1.6 * intensity;
          startScale = 0.9;
        } else if (transitionStyle === "stagger-burst") {
          startY = (wIdx % 3 === 0 ? -18 : 22) * intensity;
          startRot = dir * 5.2 * intensity;
          startScale = 0.74;
        }

        const tx = (1 - eased) * startX;
        const ty = (1 - eased) * startY;
        const rot = (1 - eased) * startRot;
        const activeBoost = isCurrent ? 0.08 * intensity : 0;
        const scale = startScale + eased * (1 - startScale) + activeBoost;
        const opacity = isDone ? 0.86 : 0.24 + eased * 0.76;

        el.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${scale.toFixed(3)}) rotate(${rot.toFixed(2)}deg)`;
        el.style.opacity = opacity.toFixed(3);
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
    kineticSettings.motionSpeed,
    kineticSettings.transitionStyle,
  ]);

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

  const heroFontPx = Math.round(BASE_HERO_SIZE_PX[sizeScale] * scaleMultiplier);
  const contextFontPx = Math.max(13, Math.round(heroFontPx * 0.44));

  const scrimClass =
    kineticSettings.backgroundContrast === "cinema-vignette"
      ? "bg-[radial-gradient(ellipse_at_center,rgba(5,6,10,0.68)_0%,rgba(5,6,10,0.34)_56%,transparent_82%)]"
      : kineticSettings.backgroundContrast === "subtle-scrim"
        ? "bg-[radial-gradient(ellipse_at_center,rgba(5,6,10,0.42)_0%,transparent_72%)]"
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
      ref={stageRef}
      data-lyrics-experience="kinetic-typography"
      data-kinetic-mode={parsed.hasWordTiming ? "word-timed" : "line-timed"}
      data-kinetic-suspended={suspended ? "true" : "false"}
      data-lyrics-drag-surface="true"
      style={stageStyle}
      className={cn(
        "relative z-10 flex w-full max-w-[92vw] flex-col gap-3 px-6 py-5 select-none",
        fullscreen ? "min-h-[220px]" : "h-full justify-center",
        alignClass,
        scrimClass,
      )}
    >
      {inInterlude && (
        <div className="mb-1 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/35 px-2.5 py-0.5 text-[10px] font-medium tracking-[0.18em] text-white/65 uppercase">
          <span
            style={{ backgroundColor: accentHex }}
            className="h-1.5 w-1.5 rounded-full"
          />
          Instrumental
        </div>
      )}

      {/* Layered receding previous line */}
      {prevLine && qualityProfile !== "power-saver" && (
        <div
          aria-hidden="true"
          style={{ fontSize: `${contextFontPx}px` }}
          className="max-w-3xl font-medium tracking-[-0.02em] text-white/25 transition-opacity duration-300"
        >
          {prevLine.text}
        </div>
      )}

      {/* Hero Kinetic Composition */}
      {activeLine ? (
        <div
          ref={heroLineRef}
          key={activeLine.id}
          style={{ fontSize: `${heroFontPx}px`, lineHeight: 1.08 }}
          className={cn(
            "flex max-w-4xl flex-wrap items-baseline gap-x-[0.28em] gap-y-[0.12em] font-bold tracking-[-0.03em] text-white will-change-transform",
            justifyClass,
          )}
        >
          {parsed.hasWordTiming ? (
            activeLine.words.map((word, wIdx) => {
              const isFocal = focalIndices.has(wIdx);
              return (
                <span
                  key={`${activeLine.id}:${wIdx}`}
                  ref={(node) => {
                    const key = `${activeLine.id}:${wIdx}`;
                    if (node) wordRefs.current.set(key, node);
                    else wordRefs.current.delete(key);
                  }}
                  style={
                    isFocal
                      ? {
                          color: accentHex,
                          fontSize: "1.14em",
                          textShadow: `0 6px 28px ${accentHex}44`,
                        }
                      : undefined
                  }
                  className={cn(
                    "inline-block origin-center will-change-transform",
                    isFocal ? "font-extrabold italic tracking-[-0.035em]" : "font-semibold",
                  )}
                >
                  {word.text.trim()}
                </span>
              );
            })
          ) : (
            <span className="inline-block will-change-transform drop-shadow-[0_6px_24px_rgba(0,0,0,0.48)]">
              {activeLine.text}
            </span>
          )}
        </div>
      ) : (
        <div className="text-[16px] font-medium tracking-wide text-white/55">
          Waiting for lyric cue…
        </div>
      )}

      {activeLine?.translation && (
        <div className="max-w-2xl text-[14px] font-normal tracking-wide text-white/70">
          {activeLine.translation}
        </div>
      )}

      {/* Upcoming line cue */}
      {nextLine && !fullscreen && (
        <div
          aria-hidden="true"
          style={{ fontSize: `${contextFontPx}px` }}
          className="max-w-3xl font-medium tracking-[-0.01em] text-white/30"
        >
          {nextLine.text}
        </div>
      )}
    </div>
  );
}
