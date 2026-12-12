import { useEffect, useRef, useState, type CSSProperties } from "react";
import { AppleStyleLyricsExperience } from "@/features/lyrics/AppleStyleLyricsExperience";
import { KineticTypographyExperience } from "@/features/lyrics/KineticTypographyExperience";
import { LyricsEffectLayer } from "@/features/lyrics/LyricsEffectLayer";
import {
  readAppleLyricsSettings,
  type AppleLyricsSettings,
} from "@/lib/appleLyricsSettings";
import {
  readKineticTypographySettings,
  type KineticTypographySettings,
} from "@/lib/kineticTypographySettings";
import { getLatestAudioFeatures } from "@/lib/audioFeatureBus";
import { evaluateLyricsAtTime, type LyricLine, type ParsedLyrics } from "@/lib/lrcParser";
import { cn } from "@/lib/utils";
import type { LyricsMotionPreset, QualityProfile } from "@/types/contracts";
import type { LyricsClockAnchor } from "@/hooks/useLyricsEngine";

export type LyricsSizeScale = "compact" | "standard" | "stage";
export type LyricsAlignment = "left" | "center" | "right";

interface LyricsStageProps {
  parsed: ParsedLyrics;
  motionPreset: LyricsMotionPreset;
  clockAnchor: LyricsClockAnchor;
  getPlaybackMs: () => number;
  blurDepth: boolean;
  wordSweep: boolean;
  beatReactive: boolean;
  motionIntensity: number;
  sizeScale: LyricsSizeScale;
  alignment: LyricsAlignment;
  reducedMotion: boolean;
  motionBlurEnabled?: boolean;
  suspended?: boolean;
  fullscreen?: boolean;
  desktopOneByOne?: boolean;
  starNodeSpacing?: number;
  scaleMultiplier?: number;
  posX?: number;
  posY?: number;
  accentHex?: string;
  qualityProfile?: QualityProfile;
  kineticSettings?: KineticTypographySettings;
  appleSettings?: AppleLyricsSettings;
}

const SIZE_CLASSES: Record<LyricsSizeScale, { active: string; inactive: string }> = {
  compact: { active: "text-[20px] leading-snug", inactive: "text-[17px] leading-snug" },
  standard: { active: "text-[27px] leading-tight", inactive: "text-[21px] leading-snug" },
  stage: { active: "text-[38px] leading-[1.16]", inactive: "text-[25px] leading-snug" },
};

export function LyricsStage(props: LyricsStageProps) {
  if (props.motionPreset === "kinetic-typography") {
    return (
      <KineticTypographyExperience
        parsed={props.parsed}
        clockAnchor={props.clockAnchor}
        getPlaybackMs={props.getPlaybackMs}
        motionIntensity={props.motionIntensity}
        sizeScale={props.sizeScale}
        alignment={props.alignment}
        reducedMotion={props.reducedMotion}
        suspended={props.suspended}
        fullscreen={props.fullscreen}
        desktopOneByOne={props.desktopOneByOne}
        scaleMultiplier={props.scaleMultiplier}
        posX={props.posX}
        posY={props.posY}
        accentHex={props.accentHex}
        qualityProfile={props.qualityProfile}
        kineticSettings={props.kineticSettings ?? readKineticTypographySettings()}
      />
    );
  }

  if (props.motionPreset === "reference-b-experience") {
    return (
      <AppleStyleLyricsExperience
        parsed={props.parsed}
        clockAnchor={props.clockAnchor}
        getPlaybackMs={props.getPlaybackMs}
        motionIntensity={props.motionIntensity}
        sizeScale={props.sizeScale}
        alignment={props.alignment}
        reducedMotion={props.reducedMotion}
        suspended={props.suspended}
        fullscreen={props.fullscreen}
        desktopOneByOne={props.desktopOneByOne}
        scaleMultiplier={props.scaleMultiplier}
        posX={props.posX}
        posY={props.posY}
        accentHex={props.accentHex}
        qualityProfile={props.qualityProfile}
        appleSettings={props.appleSettings ?? readAppleLyricsSettings()}
      />
    );
  }

  return <LegacyLyricsStage {...props} />;
}

function LegacyLyricsStage({
  parsed,
  motionPreset,
  clockAnchor,
  getPlaybackMs,
  blurDepth,
  wordSweep,
  beatReactive,
  motionIntensity,
  sizeScale,
  alignment,
  reducedMotion,
  motionBlurEnabled = false,
  suspended = false,
  fullscreen = false,
  desktopOneByOne = false,
  starNodeSpacing = 1.0,
  scaleMultiplier = 1.0,
  posX = 50,
  posY = 50,
  accentHex,
}: LyricsStageProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const starCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const lineRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const wordRefs = useRef<Map<string, HTMLSpanElement>>(new Map());
  const interludeRef = useRef<HTMLDivElement | null>(null);
  const lastActiveRef = useRef<number>(-2);
  const lastInterludeRef = useRef<boolean>(false);

  const [activeIndex, setActiveIndex] = useState<number>(() =>
    evaluateLyricsAtTime(parsed, clockAnchor.baseMs).activeIndex,
  );
  const [inInterlude, setInInterlude] = useState<boolean>(false);
  const [parallax, setParallax] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  useEffect(() => {
    const state = evaluateLyricsAtTime(parsed, getPlaybackMs());
    lastActiveRef.current = state.activeIndex;
    lastInterludeRef.current = state.inInterlude;
    setActiveIndex(state.activeIndex);
    setInInterlude(state.inInterlude);

    // A new track gets a fresh constellation. Clear the canvas before the
    // first lyric frame so no nodes/edges from the previous song can linger.
    const canvas = starCanvasRef.current;
    const context = canvas?.getContext("2d");
    if (canvas && context) context.clearRect(0, 0, canvas.width, canvas.height);
  }, [parsed, clockAnchor.trackKey, getPlaybackMs]);

  // Imperative 60/144 Hz word/beat choreographer: updates CSS custom vars & transforms without React churn
  useEffect(() => {
    let rafId = 0;
    let disposed = false;

    const updateVisualFrame = (nowMs: number) => {
      if (disposed) return;

      const playbackMs = getPlaybackMs();
      const evalState = evaluateLyricsAtTime(parsed, playbackMs);

      if (evalState.activeIndex !== lastActiveRef.current) {
        lastActiveRef.current = evalState.activeIndex;
        setActiveIndex(evalState.activeIndex);
      }
      if (evalState.inInterlude !== lastInterludeRef.current) {
        lastInterludeRef.current = evalState.inInterlude;
        setInInterlude(evalState.inInterlude);
      }

      const stageEl = stageRef.current;
      const audio = beatReactive ? getLatestAudioFeatures() : null;
      const bass = audio ? audio.bass : 0;
      const mid = audio ? audio.mid : 0;

      if (stageEl) {
        stageEl.style.setProperty("--beat-bass", bass.toFixed(3));
        stageEl.style.setProperty("--beat-mid", mid.toFixed(3));
        stageEl.style.setProperty("--line-progress", evalState.lineProgress.toFixed(3));
        if (desktopOneByOne && !reducedMotion && motionPreset !== "lens-fisheye") {
          const t = nowMs / 1000;
          const mult =
            motionPreset === "orbit-drift" ||
            motionPreset === "spiral-vortex" ||
            motionPreset === "scatter-magnet" ||
            motionPreset === "gravity-bounce"
              ? 1.0
              : 0.45;
          const sx = (Math.sin(t * 0.48) * 58 * mult * motionIntensity).toFixed(1);
          const sy = (Math.cos(t * 0.37) * 34 * mult * motionIntensity).toFixed(1);
          const srot = (Math.sin(t * 0.31) * 1.4 * mult).toFixed(2);
          stageEl.style.transform = `translate3d(${sx}px, ${sy}px, 0) rotate(${srot}deg)`;
        } else if (stageEl.style.transform && motionPreset === "lens-fisheye") {
          stageEl.style.transform = "";
        }
      }

      if (interludeRef.current && evalState.inInterlude) {
        interludeRef.current.style.setProperty(
          "--interlude-progress",
          evalState.interludeProgress.toFixed(3),
        );
      }

      const activeLine = evalState.activeIndex >= 0 ? parsed.lines[evalState.activeIndex] : undefined;
      if (activeLine) {
        const adjustedMs = playbackMs + parsed.offsetMs;
        const timeSec = nowMs / 1000;
        const spacing = Math.max(0.6, Math.min(2.6, starNodeSpacing));

        // Continuous monotonic focal index across words & inter-word gaps so lens-fisheye glides smoothly bottom-to-top
        let currentWordIdx = 0;
        const wordCount = activeLine.words.length;
        for (let i = 0; i < wordCount; i += 1) {
          if (adjustedMs >= activeLine.words[i]!.startMs) {
            currentWordIdx = i;
          } else {
            break;
          }
        }
        let fisheyeCursor = currentWordIdx;
        if (wordCount > 0) {
          const curWord = activeLine.words[currentWordIdx]!;
          const nextWord = activeLine.words[currentWordIdx + 1];
          const wordSpan = Math.max(90, curWord.endMs - curWord.startMs);
          if (adjustedMs < curWord.startMs) {
            fisheyeCursor = 0;
          } else if (nextWord) {
            const totalStep = Math.max(110, nextWord.startMs - curWord.startMs);
            const rawP = Math.max(0, Math.min(1, (adjustedMs - curWord.startMs) / totalStep));
            const easeOut = rawP < 0.55 ? rawP * 0.25 : 0.1375 + ((rawP - 0.55) / 0.45) * 0.8625;
            fisheyeCursor = currentWordIdx + easeOut;
          } else {
            const pEnd = Math.max(0, Math.min(1, (adjustedMs - curWord.startMs) / wordSpan));
            fisheyeCursor = currentWordIdx + pEnd * 0.22;
          }
        }
        const fisheyeCenterIdx = Math.round(fisheyeCursor);

        for (let wIdx = 0; wIdx < activeLine.words.length; wIdx += 1) {
          const word = activeLine.words[wIdx]!;
          const el = wordRefs.current.get(`${activeLine.id}:${wIdx}`);
          if (!el) continue;

          const span = Math.max(80, word.endMs - word.startMs);
          const rawRatio = (adjustedMs - word.startMs) / span;
          const clampedFill = Math.max(0, Math.min(1, rawRatio));
          const fill = clampedFill * clampedFill * (3 - 2 * clampedFill);
          const isCurrent = adjustedMs >= word.startMs && adjustedMs <= word.endMs;
          const hasStarted = adjustedMs >= word.startMs;

          // Reveal lyric words strictly in playback order. Keep sung words in the line,
          // but remove every not-yet-started word from both the visual stage and effects.
          el.style.visibility = hasStarted ? "visible" : "hidden";
          if (!hasStarted) {
            el.style.opacity = "0";
            el.style.transform = "none";
            el.style.filter = "";
            el.style.textShadow = "";
            continue;
          }

          el.style.setProperty("--w-fill", `${(clampedFill * 100).toFixed(2)}%`);

          if (reducedMotion) {
            el.style.transform = "none";
            el.style.opacity = "1";
            el.style.textShadow = "";
            el.style.filter = "";
            continue;
          }

          if (
            motionPreset !== "neon-echo" &&
            motionPreset !== "prism-split" &&
            motionPreset !== "ink-bloom"
          ) {
            if (el.style.textShadow) el.style.textShadow = "";
            if (el.style.filter) el.style.filter = "";
          }

          if (motionPreset === "fluid-focus") {
            const crest = isCurrent ? Math.sin(fill * Math.PI) : 0;
            const push = (wIdx - currentWordIdx) * 4.5 * (isCurrent ? 0 : crest > 0 ? 1 : 0.35);
            const focusScale = isCurrent
              ? 1.16 + crest * 0.08 * motionIntensity + bass * 0.04
              : hasStarted
                ? 0.94
                : 0.88;
            const yShift = isCurrent ? -6 * motionIntensity : 0;
            el.style.transform = `translate3d(${push.toFixed(1)}px, ${yShift.toFixed(2)}px, 0) scale(${focusScale.toFixed(3)})`;
            el.style.filter = isCurrent
              ? "drop-shadow(0 6px 20px rgba(var(--atmos-accent-rgb), 0.7))"
              : !hasStarted
                ? "blur(1.1px)"
                : "";
            el.style.opacity = isCurrent ? "1" : hasStarted ? "0.78" : "0.42";
          } else if (motionPreset === "spring-wave") {
            const crest = isCurrent ? Math.sin(fill * Math.PI) : 0;
            const wavePhase = timeSec * 4.2 - wIdx * 0.72;
            const continuous = Math.sin(wavePhase) * 9.5 * motionIntensity;
            const yOffset = (-crest * 16 * motionIntensity + continuous).toFixed(2);
            const rot = (Math.cos(wavePhase) * 4.8 * motionIntensity).toFixed(2);
            const scale = (1 + crest * 0.22 * motionIntensity + bass * 0.05).toFixed(3);
            el.style.transform = `translate3d(0, ${yOffset}px, 0) rotate(${rot}deg) scale(${scale})`;
            el.style.opacity = hasStarted ? "1" : "0.52";
          } else if (motionPreset === "karaoke-glide") {
            const glideX = hasStarted ? 0 : 14 * motionIntensity;
            const arcY = isCurrent ? -10 * Math.sin(fill * Math.PI) * motionIntensity : 0;
            const scale = isCurrent ? 1.12 + Math.sin(fill * Math.PI) * 0.06 : hasStarted ? 1 : 0.94;
            el.style.transform = `translate3d(${glideX.toFixed(1)}px, ${arcY.toFixed(2)}px, 0) scale(${scale.toFixed(3)})`;
            el.style.filter = isCurrent
              ? "drop-shadow(0 0 14px rgba(var(--atmos-highlight-rgb), 0.75))"
              : "";
            el.style.opacity = hasStarted ? "1" : "0.48";
          } else if (motionPreset === "pulse-kinetic") {
            const crest = isCurrent ? Math.sin(fill * Math.PI) : 0;
            const beatScale = 1 + bass * 0.26 * motionIntensity + crest * 0.24 * motionIntensity;
            const tilt = (wIdx % 2 === 0 ? -1 : 1) * (2.5 + bass * 4.5) * motionIntensity;
            const spread = (wIdx - currentWordIdx) * bass * 7 * motionIntensity;
            const yShift = (-(bass * 12 + crest * 8 + mid * 4) * motionIntensity).toFixed(2);
            el.style.transform = `translate3d(${spread.toFixed(1)}px, ${yShift}px, 0) rotate(${tilt.toFixed(2)}deg) scale(${beatScale.toFixed(3)})`;
            el.style.opacity = hasStarted ? "1" : "0.42";
          } else if (motionPreset === "cinematic-3d") {
            const crest = isCurrent ? Math.sin(fill * Math.PI) : 0;
            const zPush = isCurrent
              ? 65 * crest * motionIntensity
              : hasStarted
                ? -10
                : -34 * motionIntensity;
            const rotX = isCurrent ? 0 : hasStarted ? 12 : -26;
            const rotY = (wIdx - currentWordIdx) * -5.5 * motionIntensity;
            const scale = isCurrent ? 1.18 + crest * 0.1 : hasStarted ? 0.96 : 0.86;
            el.style.transform = `perspective(720px) translate3d(0, ${isCurrent ? (-4 * crest).toFixed(1) : "0"}px, ${zPush.toFixed(1)}px) rotateX(${rotX.toFixed(1)}deg) rotateY(${rotY.toFixed(1)}deg) scale(${scale.toFixed(3)})`;
            el.style.opacity = isCurrent ? "1" : hasStarted ? "0.8" : "0.34";
          } else if (motionPreset === "spotlight-stage") {
            const crest = isCurrent ? Math.sin(fill * Math.PI) : 0;
            const spread = (wIdx - currentWordIdx) * 8 * motionIntensity;
            const scale = isCurrent
              ? 1.28 + crest * 0.14 * motionIntensity
              : 0.78;
            el.style.transform = `translate3d(${spread.toFixed(1)}px, ${isCurrent ? -6 : 2}px, 0) scale(${scale.toFixed(3)})`;
            el.style.filter = isCurrent
              ? "drop-shadow(0 0 24px rgba(255,255,255,0.85)) drop-shadow(0 0 36px rgba(var(--atmos-accent-rgb), 0.75))"
              : "blur(1.4px)";
            el.style.opacity = isCurrent ? "1" : hasStarted ? "0.34" : "0.22";
          } else if (motionPreset === "typewriter-reveal") {
            const stampPop = isCurrent ? Math.max(0, 1 - fill * 3.2) : 0;
            el.style.opacity = hasStarted ? (isCurrent ? "1" : "0.94") : "0.04";
            const snapY = hasStarted ? (-stampPop * 10 * motionIntensity).toFixed(1) : "-14";
            const scale = hasStarted ? (1 + stampPop * 0.22).toFixed(3) : "0.75";
            el.style.transform = `translate3d(0, ${snapY}px, 0) scale(${scale})`;
          } else if (motionPreset === "ambient-drift") {
            const phaseA = timeSec * 1.15 + wIdx * 0.85;
            const floatX = (Math.cos(phaseA * 0.9) * 14 * motionIntensity).toFixed(2);
            const floatY = (Math.sin(phaseA * 1.3) * 15 * motionIntensity).toFixed(2);
            const tilt = (Math.sin(phaseA * 0.7) * 4.2 * motionIntensity).toFixed(2);
            const letterGlow = 1 + (isCurrent ? 0.1 : Math.sin(timeSec * 1.8 + wIdx) * 0.04);
            el.style.transform = `translate3d(${floatX}px, ${floatY}px, 0) rotate(${tilt}deg) scale(${letterGlow.toFixed(3)})`;
            el.style.opacity = hasStarted ? "1" : "0.52";
          } else if (motionPreset === "paper-comic") {
            const crest = isCurrent ? Math.sin(fill * Math.PI) : 0;
            const baseTilt = wIdx % 2 === 0 ? -4.2 : 3.8;
            const tilt = (baseTilt + (wIdx % 3 === 0 ? 3.2 : -3.2) * crest * motionIntensity).toFixed(2);
            const popScale = (1 + crest * 0.24 * motionIntensity + bass * 0.08).toFixed(3);
            const jumpY = (-crest * 12 * motionIntensity).toFixed(2);
            el.style.transform = `translate3d(0, ${jumpY}px, 0) rotate(${tilt}deg) scale(${popScale})`;
            el.style.opacity = hasStarted ? "1" : "0.18";
          } else if (motionPreset === "star-nodes") {
            const crest = isCurrent ? Math.sin(fill * Math.PI) : 0;
            const stageW = wrapperRef.current?.clientWidth ?? 640;
            const stageH = wrapperRef.current?.clientHeight ?? 360;
            const totalWords = Math.max(1, activeLine.words.length - 1);
            const normX = activeLine.words.length > 1 ? wIdx / totalWords - 0.5 : 0;
            const maxSpreadX = Math.min(stageW * 0.42, 185 * spacing);
            const maxSpreadY = Math.min(stageH * 0.36, 95 * spacing);
            const seed = wIdx * 2.31 + activeLine.startMs * 0.0017;
            const spreadX =
              (normX * maxSpreadX * 0.85 + Math.sin(seed) * maxSpreadX * 0.42) * motionIntensity;
            const zigzagY = (wIdx % 2 === 0 ? -1 : 1) * maxSpreadY * 0.48 * spacing;
            const spreadY =
              (zigzagY + Math.cos(seed * 1.43 + 0.7) * maxSpreadY * 0.52) * motionIntensity;
            const driftX = (spreadX + Math.sin(timeSec * 1.3 + wIdx * 1.1) * 3.5 * motionIntensity).toFixed(2);
            const driftY = (
              spreadY +
              Math.cos(timeSec * 1.15 + wIdx * 0.9) * 3.0 * motionIntensity -
              crest * 5.0 * motionIntensity
            ).toFixed(2);
            const scale = isCurrent
              ? (1.42 + crest * 0.28 + bass * 0.12).toFixed(3)
              : hasStarted
                ? "0.78"
                : "0.72";
            el.style.transform = `translate3d(${driftX}px, ${driftY}px, 0) scale(${scale})`;
            el.style.textShadow = "";
            el.style.filter = isCurrent
              ? "drop-shadow(0 0 16px rgba(255,255,255,0.75))"
              : "";
            el.style.opacity = isCurrent ? "1" : hasStarted ? "0.74" : "0.14";
          } else if (motionPreset === "cloud-drift") {
            const p = timeSec * 0.95 + wIdx * 0.65;
            const cloudY = (Math.sin(p) * 14 * motionIntensity - (isCurrent ? 6 : 0)).toFixed(2);
            const cloudX = (Math.cos(p * 0.72) * 16 * motionIntensity).toFixed(2);
            const cloudScale = 0.9 + (isCurrent ? 0.22 : Math.sin(p) * 0.06);
            el.style.transform = `translate3d(${cloudX}px, ${cloudY}px, 0) scale(${cloudScale.toFixed(3)})`;
            el.style.filter = "";
            el.style.opacity = isCurrent ? "1" : hasStarted ? "0.72" : "0.32";
          } else if (motionPreset === "depth-focus") {
            const focusScale = isCurrent ? 1.09 + bass * 0.04 : hasStarted ? 0.99 : 0.93;
            const focusY = isCurrent ? -2 * motionIntensity : hasStarted ? 0 : 4 * motionIntensity;
            el.style.transform = `translate3d(0, ${focusY.toFixed(2)}px, 0) scale(${focusScale.toFixed(3)})`;
            el.style.filter = "";
            el.style.opacity = isCurrent ? "1" : hasStarted ? "0.86" : "0.36";
          } else if (motionPreset === "liquid-motion") {
            const wave = Math.sin(timeSec * 1.8 + wIdx * 0.7) * 5.5 * motionIntensity;
            const flowX = hasStarted ? (1 - fill) * -4 * motionIntensity : 10 * motionIntensity;
            const crest = isCurrent ? Math.sin(fill * Math.PI) : 0;
            el.style.transform = `translate3d(${flowX.toFixed(2)}px, ${wave.toFixed(2)}px, 0) scale(${(1 + crest * 0.08).toFixed(3)})`;
            el.style.filter = "";
            el.style.opacity = isCurrent ? "1" : hasStarted ? "0.82" : "0.38";
          } else if (motionPreset === "minimal-lyrics") {
            el.style.transform = "none";
            el.style.filter = "";
            el.style.opacity = hasStarted ? "1" : "0.45";
          } else if (motionPreset === "wind-sweep") {
            const gust = hasStarted ? (isCurrent ? (1 - fill) * 12 : 0) : 38 * motionIntensity;
            const windSweepX = (gust + Math.sin(timeSec * 2.5 + wIdx * 0.45) * 4 * motionIntensity).toFixed(2);
            const windLiftY = (
              (hasStarted ? -3 : 6) +
              Math.cos(timeSec * 2.8 + wIdx * 0.5) * 6 * motionIntensity
            ).toFixed(2);
            const skew = hasStarted ? (-9 * (1 - fill) * motionIntensity).toFixed(2) : "-18.0";
            el.style.transform = `translate3d(${windSweepX}px, ${windLiftY}px, 0) skewX(${skew}deg)`;
            el.style.opacity = hasStarted ? "1" : "0.22";
          } else if (motionPreset === "orbit-drift") {
            const ox = (Math.cos(timeSec * 1.35 + wIdx * 0.9) * 10 * motionIntensity).toFixed(2);
            const oy = (Math.sin(timeSec * 1.75 + wIdx * 0.75) * 9 * motionIntensity).toFixed(2);
            const scale = (1 + (isCurrent ? 0.09 * Math.sin(fill * Math.PI) : 0) + bass * 0.05).toFixed(3);
            el.style.transform = `translate3d(${ox}px, ${oy}px, 0) scale(${scale})`;
            el.style.opacity = hasStarted ? "1" : "0.46";
          } else if (motionPreset === "gravity-bounce") {
            const arc = isCurrent ? Math.abs(Math.sin(fill * Math.PI)) : 0;
            const gx = ((wIdx % 2 === 0 ? -1 : 1) * (1 - fill) * 14 * motionIntensity).toFixed(2);
            const gy = (-arc * 15 * motionIntensity - bass * 5).toFixed(2);
            const scale = (1 + arc * 0.1 * motionIntensity).toFixed(3);
            el.style.transform = `translate3d(${gx}px, ${gy}px, 0) scale(${scale})`;
            el.style.opacity = hasStarted ? "1" : "0.35";
          } else if (motionPreset === "spiral-vortex") {
            const rem = hasStarted ? 1 - fill : 1;
            const angle = rem * 4.2 + wIdx * 0.7 + timeSec * 0.6;
            const rad = rem * 22 * motionIntensity;
            const sx = (Math.cos(angle) * rad).toFixed(2);
            const sy = (Math.sin(angle) * rad).toFixed(2);
            const rot = (rem * (wIdx % 2 === 0 ? 18 : -18)).toFixed(2);
            el.style.transform = `translate3d(${sx}px, ${sy}px, 0) rotate(${rot}deg) scale(${(1 + (isCurrent ? 0.08 : 0)).toFixed(3)})`;
            el.style.opacity = hasStarted ? "1" : "0.3";
          } else if (motionPreset === "scatter-magnet") {
            const rem = hasStarted ? Math.pow(1 - fill, 1.4) : 1;
            const dirX = ((wIdx % 3) - 1) * 26;
            const dirY = (wIdx % 2 === 0 ? -1 : 1) * 18;
            const mx = (dirX * rem * motionIntensity + Math.sin(timeSec * 1.4 + wIdx) * 2.5).toFixed(2);
            const my = (dirY * rem * motionIntensity + Math.cos(timeSec * 1.2 + wIdx) * 2.5).toFixed(2);
            el.style.transform = `translate3d(${mx}px, ${my}px, 0) scale(${(1 + (isCurrent ? 0.1 : 0)).toFixed(3)})`;
            el.style.opacity = hasStarted ? "1" : "0.34";
          } else if (motionPreset === "neon-echo") {
            const crest = isCurrent ? Math.sin(fill * Math.PI) : 0;
            const echoOffset = (3 + crest * 7 + bass * 4) * motionIntensity;
            const ny = (-crest * 4 * motionIntensity + Math.sin(timeSec * 2.2 + wIdx * 0.5) * 2).toFixed(2);
            el.style.transform = `translate3d(0, ${ny}px, 0) scale(${(1 + crest * 0.08).toFixed(3)})`;
            el.style.textShadow = "";
            el.style.filter = hasStarted
              ? `drop-shadow(${(-echoOffset).toFixed(1)}px 0 10px rgba(245,193,203,0.82)) drop-shadow(${echoOffset.toFixed(1)}px 0 14px rgba(232,142,170,0.75))`
              : "none";
            el.style.opacity = hasStarted ? "1" : "0.4";
          } else if (motionPreset === "prism-split") {
            const split = hasStarted ? (1 - fill) * 5.5 * motionIntensity : 6 * motionIntensity;
            const crest = isCurrent ? Math.sin(fill * Math.PI) : 0;
            el.style.transform = `translate3d(0, ${(-crest * 4 * motionIntensity).toFixed(2)}px, 0) scale(${(1 + crest * 0.07).toFixed(3)})`;
            el.style.textShadow = "";
            el.style.filter =
              split > 0.35
                ? `drop-shadow(${(-split).toFixed(1)}px 0 0 rgba(56,189,248,0.82)) drop-shadow(${split.toFixed(1)}px 0 0 rgba(232,121,249,0.82))`
                : "drop-shadow(0 0 14px rgba(255,255,255,0.45))";
            el.style.opacity = hasStarted ? "1" : "0.45";
          } else if (motionPreset === "wave-ribbon") {
            const phase = timeSec * 2.3 + wIdx * 0.55;
            const ry = (Math.sin(phase) * 9.5 * motionIntensity).toFixed(2);
            const rot = (Math.cos(phase) * 4.2 * motionIntensity).toFixed(2);
            const crest = isCurrent ? Math.sin(fill * Math.PI) : 0;
            el.style.transform = `translate3d(0, ${ry}px, 0) rotate(${rot}deg) scale(${(1 + crest * 0.09).toFixed(3)})`;
            el.style.textShadow = "";
            el.style.filter = isCurrent
              ? "drop-shadow(0 0 12px rgba(var(--atmos-accent-rgb), 0.6))"
              : "";
            el.style.opacity = hasStarted ? "1" : "0.52";
          } else if (motionPreset === "ink-bloom") {
            const scaleAmt = hasStarted ? 0.92 + fill * 0.12 : 0.88;
            el.style.transform = `translate3d(0, 0, 0) scale(${scaleAmt.toFixed(3)})`;
            el.style.filter = "";
            el.style.textShadow = "";
            el.style.opacity = hasStarted ? (0.45 + fill * 0.55).toFixed(2) : "0.28";
          } else if (motionPreset === "lens-fisheye") {
            const dist = wIdx - fisheyeCursor;
            const absDist = Math.abs(dist);
            const isFocal = wIdx === fisheyeCenterIdx || absDist < 0.48;
            const focalProximity = Math.max(0, 1 - absDist / 1.15);
            const stepY =
              (desktopOneByOne ? 74 : sizeScale === "stage" ? 64 : 52) *
              Math.max(0.75, motionIntensity);
            const lensCurveY = Math.sign(dist) * Math.pow(absDist, 0.84) * stepY;
            const barrelScale =
              0.54 + Math.pow(focalProximity, 1.45) * (1.1 + bass * 0.16 * motionIntensity);
            const barrelArcX =
              Math.sign(dist) *
              Math.sin(Math.min(1.5, absDist) * 0.9) *
              (alignment === "left" ? 18 : alignment === "right" ? -18 : 0);
            const lensTilt = dist * (alignment === "left" ? 4.2 : alignment === "right" ? -4.2 : 0);
            el.style.transform = `translate3d(calc(-50% + ${barrelArcX.toFixed(1)}px), calc(-50% + ${lensCurveY.toFixed(2)}px), 0) rotate(${lensTilt.toFixed(1)}deg) scale(${barrelScale.toFixed(3)})`;
            el.style.textShadow = "";
            el.style.filter = isFocal
              ? "drop-shadow(0 0 18px rgba(255,255,255,0.75))"
              : "";
            el.style.opacity =
              absDist > 2.45
                ? "0"
                : isFocal
                  ? "1"
                  : Math.max(0.14, 0.74 - absDist * 0.26).toFixed(2);
          } else {
            const subtleLift = (isCurrent ? -1.5 * motionIntensity : 0).toFixed(2);
            el.style.transform = `translate3d(0, ${subtleLift}px, 0)`;
            el.style.textShadow = "";
            el.style.filter = isCurrent
              ? "drop-shadow(0 0 12px rgba(var(--atmos-accent-rgb), 0.55))"
              : "";
            el.style.opacity = "1";
          }
        }

        // Draw live word-to-word constellation needle-thread lines for Star Nodes
        if (motionPreset === "star-nodes" && starCanvasRef.current && wrapperRef.current) {
          const canvas = starCanvasRef.current;
          const wrapRect = wrapperRef.current.getBoundingClientRect();
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const targetW = Math.max(1, Math.floor(wrapRect.width * dpr));
          const targetH = Math.max(1, Math.floor(wrapRect.height * dpr));
          if (canvas.width !== targetW || canvas.height !== targetH) {
            canvas.width = targetW;
            canvas.height = targetH;
          }
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, wrapRect.width, wrapRect.height);

            const points: Array<{ x: number; y: number; active: boolean; current: boolean }> = [];
            for (let wIdx = 0; wIdx < activeLine.words.length; wIdx += 1) {
              const word = activeLine.words[wIdx]!;
              // Constellation geometry contains only words already sung; never draw a
              // teaser node or edge toward a future word.
              if (adjustedMs < word.startMs) continue;
              const el = wordRefs.current.get(`${activeLine.id}:${wIdx}`);
              if (!el) continue;
              const r = el.getBoundingClientRect();
              points.push({
                x: r.left - wrapRect.left + r.width * 0.5,
                y: r.top - wrapRect.top - 4,
                active: adjustedMs >= word.startMs,
                current: adjustedMs >= word.startMs && adjustedMs <= word.endMs,
              });
            }

            // Sequential constellation edges connecting sung words in real time
            for (let i = 0; i < points.length - 1; i += 1) {
              const a = points[i]!;
              const b = points[i + 1]!;
              if (!a.active && !b.active) continue;
              const lit = a.active && b.active;
              ctx.strokeStyle = lit
                ? `rgba(232, 240, 255, ${(0.72 + bass * 0.25).toFixed(3)})`
                : "rgba(241, 164, 183, 0.26)";
              ctx.lineWidth = lit ? 1.5 + bass * 0.65 : 0.9;
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.lineTo(b.x, b.y);
              ctx.stroke();
            }

            // Star nodes + crosshair target reticle on active word
            for (const pt of points) {
              if (!pt.active) continue;
              const r = pt.current ? 4.2 + bass * 2.0 : 2.6;
              ctx.fillStyle = pt.current
                ? "rgba(255, 255, 255, 0.98)"
                : "rgba(255, 220, 226, 0.88)";
              ctx.beginPath();
              ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
              ctx.fill();

              if (pt.current) {
                const ringR = 14 + bass * 4.5;
                const crossLen = 24 + bass * 6;
                ctx.strokeStyle = "rgba(255, 255, 255, 0.82)";
                ctx.lineWidth = 1.2;
                ctx.beginPath();
                ctx.arc(pt.x, pt.y, ringR, 0, Math.PI * 2);
                ctx.stroke();

                ctx.strokeStyle = "rgba(255, 255, 255, 0.58)";
                ctx.lineWidth = 1.0;
                ctx.beginPath();
                ctx.moveTo(pt.x - crossLen, pt.y);
                ctx.lineTo(pt.x + crossLen, pt.y);
                ctx.moveTo(pt.x, pt.y - crossLen);
                ctx.lineTo(pt.x, pt.y + crossLen);
                ctx.stroke();

                ctx.fillStyle = "rgba(241, 164, 183, 0.34)";
                ctx.beginPath();
                ctx.arc(pt.x, pt.y, r * 2.8, 0, Math.PI * 2);
                ctx.fill();
              }
            }
          }
        }
      } else if (motionPreset === "star-nodes" && starCanvasRef.current) {
        // No active lyric line means silence, a pause, or a gap between songs.
        // Clear the constellation instead of leaving the previous word suspended.
        const canvas = starCanvasRef.current;
        const context = canvas.getContext("2d");
        if (context) context.clearRect(0, 0, canvas.width, canvas.height);
      }

      const useLowPowerInterval = reducedMotion || motionPreset === "minimal-lyrics";
      if (clockAnchor.playing && !suspended && !useLowPowerInterval) {
        rafId = requestAnimationFrame(updateVisualFrame);
      }
    };

    const useLowPowerInterval = reducedMotion || motionPreset === "minimal-lyrics";
    let lowPowerId: number | null = null;
    const stopId = window.setTimeout(() => {
      updateVisualFrame(performance.now());
      if (clockAnchor.playing && !suspended && useLowPowerInterval) {
        lowPowerId = window.setInterval(() => {
          updateVisualFrame(performance.now());
        }, 250);
      }
    }, 0);

    return () => {
      disposed = true;
      window.clearTimeout(stopId);
      if (lowPowerId !== null) window.clearInterval(lowPowerId);
      cancelAnimationFrame(rafId);
    };
  }, [
    parsed,
    motionPreset,
    clockAnchor,
    getPlaybackMs,
    beatReactive,
    motionIntensity,
    sizeScale,
    alignment,
    starNodeSpacing,
    reducedMotion,
    suspended,
    desktopOneByOne,
  ]);

  // Smoothly auto-center active line whenever line changes
  useEffect(() => {
    if (activeIndex < 0) return;
    const lineEl = lineRefs.current.get(activeIndex);
    if (!lineEl || typeof lineEl.scrollIntoView !== "function") return;
    lineEl.scrollIntoView({
      behavior: reducedMotion ? "auto" : "smooth",
      block: "center",
    });
  }, [activeIndex, reducedMotion, fullscreen]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reducedMotion || motionPreset !== "cinematic-3d") return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    setParallax({ x: nx, y: ny });
  };

  if (desktopOneByOne) {
    const waitingForVocal = activeIndex < 0 || inInterlude;
    const activeLine: LyricLine | undefined = waitingForVocal
      ? undefined
      : activeIndex >= 0
        ? parsed.lines[activeIndex]
        : parsed.lines[0];
    const safePosX = Math.max(8, Math.min(92, posX));
    const safePosY = Math.max(12, Math.min(88, posY));
    const safeScale = Math.max(0.6, Math.min(2.4, scaleMultiplier));

    return (
      <div
        ref={wrapperRef}
        style={{ "--atmos-highlight": accentHex ?? "var(--atmos-highlight)", "--atmos-accent": accentHex ?? "var(--atmos-accent)" } as CSSProperties}
        data-lyrics-stage="true"
        className="relative h-full w-full overflow-hidden"
      >
        <LyricsEffectLayer
          motionPreset={motionPreset}
          motionIntensity={motionIntensity}
          reducedMotion={reducedMotion}
          suspended={suspended}
        />
        {motionPreset === "star-nodes" && (
          <canvas
            ref={starCanvasRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20 h-full w-full"
          />
        )}
        <div
          style={{
            left: `${safePosX}%`,
            top: `${safePosY}%`,
            transform: `translate(-${safePosX}%, -${safePosY}%)`,
            transformOrigin: `${safePosX}% ${safePosY}%`,
          }}
          className={cn(
            "absolute z-10 w-max max-w-[min(90vw,70rem)] px-6",
            alignment === "left"
              ? "text-left"
              : alignment === "right"
                ? "text-right"
                : "text-center",
          )}
        >
        <div
          ref={stageRef}
          className={cn(
            "flex flex-col justify-center will-change-transform",
            alignment === "left"
              ? "items-start"
              : alignment === "right"
                ? "items-end"
                : "items-center",
          )}
        >
          {(inInterlude || waitingForVocal) && (
            <div ref={interludeRef} className="mb-6 flex items-center gap-3.5">
              {[0, 1, 2].map((dot) => (
                <span
                  key={dot}
                  className="h-3.5 w-3.5 rounded-full bg-[var(--atmos-highlight)] shadow-[0_0_16px_rgba(var(--atmos-accent-rgb),0.65)] animate-pulse"
                  style={{ animationDelay: `${dot * 240}ms` }}
                />
              ))}
            </div>
          )}

          {activeLine && (
            <div
              key={activeLine.id}
              data-lyrics-drag-surface="true"
              style={{ fontSize: `clamp(${40 * safeScale}px, ${4 * safeScale}vw, ${52 * safeScale}px)` }}
              className={cn(
                "text-[40px] leading-[1.18] font-bold tracking-[-0.03em] text-white drop-shadow-[0_8px_32px_rgba(0,0,0,0.55)] transition-all duration-500 sm:text-[52px]",
                motionBlurEnabled && clockAnchor.playing && !reducedMotion &&
                  (motionPreset === "lens-fisheye" ? "atmos-motion-blur-y" : "atmos-motion-blur-lyric-x"),
              )}
            >
              {activeIndex >= 0 && activeLine.words.length > 0 ? (
                <div className="relative">
                  {motionPreset === "lens-fisheye" && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute left-1/2 top-1/2 z-0 h-[132px] w-[min(78vw,460px)] -translate-x-1/2 -translate-y-1/2 rounded-[999px] border border-white/15 bg-[radial-gradient(ellipse_at_center,rgba(255,255,255,0.12)_0%,rgba(var(--atmos-accent-rgb),0.08)_46%,transparent_76%)] shadow-[0_0_54px_rgba(var(--atmos-accent-rgb),0.22),inset_0_1px_18px_rgba(255,255,255,0.14)]"
                    />
                  )}
                  <p
                    className={cn(
                      "relative z-10 m-0 leading-[1.2]",
                      motionPreset === "paper-comic" && "atmos-lyric-paper-comic",
                      motionPreset === "lens-fisheye" &&
                        "h-[340px] w-[min(82vw,520px)] overflow-visible sm:h-[380px]",
                    )}
                  >
                    {activeLine.words.map((word, wIdx) => (
                      <span
                        key={`${activeLine.id}-dk-${wIdx}`}
                        ref={(el) => {
                          const key = `${activeLine.id}:${wIdx}`;
                          if (el) wordRefs.current.set(key, el);
                          else wordRefs.current.delete(key);
                        }}
                        style={{ opacity: 0, visibility: "hidden", transition: "opacity 180ms ease" }}
                        className={cn(
                          "will-change-transform",
                          motionPreset === "lens-fisheye"
                            ? "absolute left-1/2 top-1/2 whitespace-nowrap text-center"
                            : "inline-block whitespace-pre-wrap",
                          motionPreset === "paper-comic"
                            ? "atmos-lyric-paper-word"
                            : wordSweep
                              ? "atmos-lyric-word-sweep"
                              : "atmos-lyric-word-lit",
                        )}
                      >
                        {motionPreset === "lens-fisheye" ? word.text.trim() : word.text}
                      </span>
                    ))}
                  </p>
                </div>
              ) : (
                <p className="m-0">{activeLine.text}</p>
              )}
              {activeLine.translation && (
                <p
                  style={{ fontSize: `${18 * safeScale}px` }}
                  className="mt-3 font-medium text-[var(--atmos-highlight)]/90"
                >
                  {activeLine.translation}
                </p>
              )}
            </div>
          )}

        </div>
        </div>
      </div>
    );
  }

  if (motionPreset === "spotlight-stage" && parsed.synced) {
    return (
      <SpotlightView
        parsed={parsed}
        activeIndex={activeIndex}
        inInterlude={inInterlude}
        interludeRef={interludeRef}
        wordRefs={wordRefs}
        wordSweep={wordSweep}
        sizeScale={sizeScale}
        alignment={alignment}
        scaleMultiplier={scaleMultiplier}
        reducedMotion={reducedMotion}
        fullscreen={fullscreen}
      />
    );
  }

  return (
    <div
      ref={wrapperRef}
      style={{ "--atmos-highlight": accentHex ?? "var(--atmos-highlight)", "--atmos-accent": accentHex ?? "var(--atmos-accent)" } as CSSProperties}
      className={cn(
        "relative w-full overflow-hidden",
        fullscreen ? "h-full max-w-4xl mx-auto" : "h-[430px]",
      )}
    >
      <LyricsEffectLayer
        motionPreset={motionPreset}
        motionIntensity={motionIntensity}
        reducedMotion={reducedMotion}
        suspended={suspended}
      />
      {motionPreset === "star-nodes" && (
        <canvas
          ref={starCanvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 h-full w-full"
        />
      )}
      <div
        ref={stageRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={() => setParallax({ x: 0, y: 0 })}
        style={{
          perspective: motionPreset === "cinematic-3d" ? "960px" : undefined,
        }}
        className={cn(
          "relative z-10 h-full w-full overflow-y-auto px-6 py-24 scroll-smooth",
          alignment === "center"
            ? "text-center"
            : alignment === "right"
              ? "text-right"
              : "text-left",
        )}
      >
      {inInterlude && (
        <div
          ref={interludeRef}
          className={cn(
            "mb-6 flex items-center gap-2.5",
            alignment === "center"
              ? "justify-center"
              : alignment === "right"
                ? "justify-end"
                : "justify-start",
          )}
        >
          {[0, 1, 2].map((dot) => (
            <span
              key={dot}
              className="h-2.5 w-2.5 rounded-full bg-[var(--atmos-highlight)] transition-transform duration-500 animate-pulse"
              style={{ animationDelay: `${dot * 220}ms`, opacity: 0.72 }}
            />
          ))}
        </div>
      )}

      <div
        className="space-y-6 transition-transform duration-300 ease-out"
        style={{
          fontSize:
            scaleMultiplier !== 1 ? `${(scaleMultiplier * 100).toFixed(0)}%` : undefined,
          ...(motionPreset === "cinematic-3d" && !reducedMotion
            ? {
                transformStyle: "preserve-3d",
                transform: `rotateY(${(parallax.x * 4.5).toFixed(2)}deg) rotateX(${(-parallax.y * 3.5).toFixed(2)}deg)`,
              }
            : {}),
        }}
      >
        {parsed.lines.map((line, index) => {
          const distance = activeIndex >= 0 ? Math.abs(index - activeIndex) : 0;
          const isActive = parsed.synced ? index === activeIndex : false;
          const isPast = parsed.synced ? activeIndex >= 0 && index < activeIndex : false;

          const blurPx =
            !parsed.synced || !blurDepth || isActive || reducedMotion
              ? 0
              : Math.min(4.2, distance * 1.15);

          const opacity = !parsed.synced
            ? 0.88
            : isActive
              ? 1
              : isPast
                ? Math.max(0.16, 0.36 - distance * 0.05)
                : Math.max(0.22, 0.56 - distance * 0.08);

          const transformStyle = getLineTransform(
            motionPreset,
            index,
            activeIndex,
            motionIntensity,
            reducedMotion,
          );

          return (
            <div
              key={line.id}
              ref={(el) => {
                if (el) lineRefs.current.set(index, el);
                else lineRefs.current.delete(index);
              }}
              style={{
                opacity,
                filter: blurPx > 0 ? `blur(${blurPx}px)` : undefined,
                transform: transformStyle,
                transition: reducedMotion
                  ? undefined
                  : "opacity 360ms cubic-bezier(0.22, 1, 0.36, 1), transform 460ms cubic-bezier(0.22, 1, 0.36, 1), filter 380ms ease",
              }}
              className={cn(
                "font-semibold tracking-[-0.02em] select-text",
                isActive ? SIZE_CLASSES[sizeScale].active : SIZE_CLASSES[sizeScale].inactive,
                motionBlurEnabled && clockAnchor.playing && !reducedMotion && isActive &&
                  (motionPreset === "lens-fisheye" ? "atmos-motion-blur-y" : "atmos-motion-blur-lyric-x"),
              )}
            >
              {isActive && parsed.synced ? (
                <div className="relative">
                  {motionPreset === "lens-fisheye" && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute left-1/2 top-1/2 z-0 h-[104px] w-[min(90%,380px)] -translate-x-1/2 -translate-y-1/2 rounded-[999px] border border-white/15 bg-[radial-gradient(ellipse_at_center,rgba(255,255,255,0.1)_0%,rgba(var(--atmos-accent-rgb),0.06)_50%,transparent_76%)] shadow-[0_0_38px_rgba(var(--atmos-accent-rgb),0.18)]"
                    />
                  )}
                  <p
                    className={cn(
                      "relative z-10 m-0 leading-[1.22]",
                      motionPreset === "paper-comic" && "atmos-lyric-paper-comic",
                      motionPreset === "lens-fisheye" &&
                        "mx-auto h-[260px] w-full overflow-visible",
                    )}
                  >
                    {line.words.map((word, wIdx) => (
                      <span
                        key={`${line.id}-w-${wIdx}`}
                        ref={(el) => {
                          const key = `${line.id}:${wIdx}`;
                          if (el) wordRefs.current.set(key, el);
                          else wordRefs.current.delete(key);
                        }}
                        className={cn(
                          "will-change-transform",
                          motionPreset === "lens-fisheye"
                            ? "absolute left-1/2 top-1/2 whitespace-nowrap text-center"
                            : "inline-block whitespace-pre-wrap",
                          motionPreset === "paper-comic"
                            ? "atmos-lyric-paper-word"
                            : wordSweep
                              ? "atmos-lyric-word-sweep"
                              : "atmos-lyric-word-lit",
                        )}
                      >
                        {motionPreset === "lens-fisheye" ? word.text.trim() : word.text}
                      </span>
                    ))}
                  </p>
                </div>
              ) : (
                <p className="m-0 text-white/90">{line.text}</p>
              )}

              {line.translation && (
                <p
                  className={cn(
                    "mt-1.5 text-[14px] font-normal tracking-normal",
                    isActive ? "text-[var(--atmos-highlight)]/90" : "text-white/45",
                  )}
                >
                  {line.translation}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
    </div>
  );
}

function SpotlightView({
  parsed,
  activeIndex,
  inInterlude,
  interludeRef,
  wordRefs,
  wordSweep,
  sizeScale,
  alignment,
  scaleMultiplier,
  reducedMotion,
  fullscreen,
}: {
  parsed: ParsedLyrics;
  activeIndex: number;
  inInterlude: boolean;
  interludeRef: React.RefObject<HTMLDivElement | null>;
  wordRefs: React.MutableRefObject<Map<string, HTMLSpanElement>>;
  wordSweep: boolean;
  sizeScale: LyricsSizeScale;
  alignment: LyricsAlignment;
  scaleMultiplier: number;
  reducedMotion: boolean;
  fullscreen: boolean;
}) {
  const waitingForVocal = parsed.synced && (activeIndex < 0 || inInterlude);
  const activeLine: LyricLine | undefined = waitingForVocal
    ? undefined
    : activeIndex >= 0
      ? parsed.lines[activeIndex]
      : parsed.lines[0];
  const nextLine: LyricLine | undefined = waitingForVocal
    ? parsed.lines[activeIndex < 0 ? 0 : activeIndex + 1]
    : activeIndex >= 0
      ? parsed.lines[activeIndex + 1]
      : parsed.lines[1];

  return (
    <div
      style={{
        transform: scaleMultiplier !== 1 ? `scale(${scaleMultiplier.toFixed(3)})` : undefined,
      }}
      className={cn(
        "flex flex-col justify-center px-8",
        alignment === "left"
          ? "items-start text-left"
          : alignment === "right"
            ? "items-end text-right"
            : "items-center text-center",
        fullscreen ? "h-full max-w-4xl mx-auto" : "h-[430px]",
      )}
    >
      {inInterlude && (
        <div ref={interludeRef} className="mb-6 flex items-center gap-3">
          {[0, 1, 2].map((dot) => (
            <span
              key={dot}
              className="h-3 w-3 rounded-full bg-[var(--atmos-highlight)] animate-pulse"
              style={{ animationDelay: `${dot * 240}ms` }}
            />
          ))}
        </div>
      )}

      {activeLine && (
        <div
          key={activeLine.id}
          className={cn(
            "font-semibold tracking-[-0.025em] transition-all duration-500",
            sizeScale === "compact"
              ? "text-[26px]"
              : sizeScale === "stage"
                ? "text-[44px]"
                : "text-[34px]",
          )}
        >
          <div className={reducedMotion ? "text-white" : "atmos-lyric-sheen"}>
            {activeIndex >= 0 ? (
              activeLine.words.map((word, wIdx) => (
                <span
                  key={`${activeLine.id}-sp-${wIdx}`}
                  ref={(el) => {
                    const key = `${activeLine.id}:${wIdx}`;
                    if (el) wordRefs.current.set(key, el);
                    else wordRefs.current.delete(key);
                  }}
                  className={cn(
                    "inline-block whitespace-pre-wrap",
                    wordSweep ? "atmos-lyric-word-sweep" : undefined,
                  )}
                >
                  {word.text}
                </span>
              ))
            ) : (
              activeLine.text
            )}
          </div>
          {activeLine.translation && (
            <div className="mt-2.5 text-[16px] font-normal text-[var(--atmos-highlight)]/85">
              {activeLine.translation}
            </div>
          )}
        </div>
      )}

      {nextLine && (
        <div className="mt-7 max-w-2xl text-[17px] font-medium text-white/35 transition-opacity duration-300">
          {nextLine.text}
        </div>
      )}
    </div>
  );
}

function getLineTransform(
  preset: LyricsMotionPreset,
  index: number,
  activeIndex: number,
  intensity: number,
  reducedMotion: boolean,
): string {
  if (reducedMotion || preset === "minimal-lyrics" || activeIndex < 0) return "none";
  const delta = index - activeIndex;
  const absDelta = Math.abs(delta);
  const scaleFactor = Math.max(0.86, 1 - absDelta * 0.025);

  if (index === activeIndex) {
    if (preset === "pulse-kinetic") {
      return `scale(calc(${(1 + 0.04 * intensity).toFixed(3)} + var(--beat-bass, 0) * ${(0.06 * intensity).toFixed(3)}))`;
    }
    if (preset === "cinematic-3d" || preset === "depth-focus") {
      return `translate3d(0, 0, ${(26 * intensity).toFixed(1)}px) scale(1.045)`;
    }
    if (preset === "liquid-motion") {
      return `translate3d(0, -2px, 0) scale(${(1 + 0.04 * intensity).toFixed(3)})`;
    }
    if (preset === "ambient-drift") {
      return `translate3d(0, -2px, 0) scale(1.03)`;
    }
    if (preset === "paper-comic") {
      return `translate3d(0, -3px, 0) scale(${(1 + 0.05 * intensity).toFixed(3)})`;
    }
    if (preset === "wind-sweep") {
      return `translate3d(4px, 0, 0) scale(${(1 + 0.045 * intensity).toFixed(3)})`;
    }
    return `scale(${(1 + 0.045 * intensity).toFixed(3)})`;
  }

  if (preset === "cinematic-3d") {
    const rot = Math.max(-28, Math.min(28, -delta * 7));
    const zDepth = -Math.min(130, absDelta * 26);
    const yShift = delta * 4;
    return `translate3d(0, ${yShift}px, ${zDepth}px) rotateX(${rot}deg) scale(${scaleFactor.toFixed(3)})`;
  }

  if (preset === "ambient-drift" || preset === "cloud-drift") {
    const xDrift = (delta % 2 === 0 ? 1 : -1) * Math.min(22, absDelta * 5 * intensity);
    return `translate3d(${xDrift.toFixed(1)}px, 0, 0) scale(${scaleFactor.toFixed(3)})`;
  }

  if (preset === "wind-sweep") {
    const xBreeze = Math.min(34, delta * 9 * intensity);
    return `translate3d(${xBreeze.toFixed(1)}px, 0, 0) skewX(-3deg) scale(${scaleFactor.toFixed(3)})`;
  }

  if (preset === "paper-comic") {
    const tilt = delta % 2 === 0 ? -0.8 : 0.8;
    return `rotate(${tilt}deg) scale(${scaleFactor.toFixed(3)})`;
  }

  return `scale(${scaleFactor.toFixed(3)})`;
}
