import { useEffect, useRef, useState } from "react";
import type { QualityProfile } from "@/types/contracts";
import { getLatestAudioFeatures } from "@/lib/audioFeatureBus";

type ExperienceMode = "auto" | "listening" | "focus" | "cinema" | "night";
type ParticleStyle = "dust" | "snow" | "rain" | "fireflies" | "stars";

interface AtmosWallpaperEffectsProps {
  enabled: boolean;
  aura: boolean;
  cinematic: boolean;
  particles: boolean;
  particleStyle: string;
  qualityProfile: QualityProfile;
  reducedMotion: boolean;
  suspended: boolean;
  playing: boolean;
  adaptive: boolean;
  experienceMode: string;
  accentHex: string;
  highlightHex: string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  phase: number;
  alpha: number;
}

function resolveMode(adaptive: boolean, selected: string, playing: boolean, date: Date): ExperienceMode {
  if (!adaptive && selected === "auto") return "focus";
  if (selected !== "auto") return selected as ExperienceMode;
  if (playing) return "listening";
  const hour = date.getHours();
  if (hour >= 7 && hour < 17) return "focus";
  if (hour >= 17 && hour < 22) return "cinema";
  return "night";
}

export function AtmosWallpaperEffects({
  enabled, aura, cinematic, particles, particleStyle, qualityProfile, reducedMotion,
  suspended, playing, adaptive, experienceMode, accentHex, highlightHex,
}: AtmosWallpaperEffectsProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const effectsRef = useRef<HTMLDivElement | null>(null);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (suspended) return;
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, [suspended]);

  const mode = resolveMode(adaptive, experienceMode, playing, now);
  const particleCount = qualityProfile === "power-saver" ? 24 : qualityProfile === "high-performance" ? 72 : 44;
  const particleKind = particleStyle as ParticleStyle;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !enabled || !particles || mode === "focus" || reducedMotion || suspended || document.visibilityState === "hidden") return;
    const context = canvas.getContext("2d", { alpha: true });
    if (!context) return;
    let disposed = false;
    let raf = 0;
    let timer = 0;
    let lastFrame = 0;
    let width = 1;
    let height = 1;
    const dprCap = qualityProfile === "high-performance" ? 1.25 : 1.0;
    const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
    observer?.observe(canvas);
    const makeParticle = (): Particle => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: particleKind === "rain" ? -0.3 : (Math.random() - 0.5) * 0.18,
      vy: particleKind === "rain" ? 2.2 + Math.random() * 2.5 : particleKind === "snow" ? 0.2 + Math.random() * 0.5 : 0.08 + Math.random() * 0.25,
      radius: particleKind === "stars" ? 0.6 + Math.random() * 1.1 : 0.7 + Math.random() * 1.8,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.15 + Math.random() * 0.42,
    });
    const dots = Array.from({ length: particleCount }, makeParticle);
    const frameInterval = qualityProfile === "power-saver" ? 1000 / 18 : qualityProfile === "high-performance" ? 1000 / 30 : 1000 / 24;
    const schedule = () => {
      if (disposed || document.visibilityState === "hidden") return;
      timer = window.setTimeout(() => { raf = requestAnimationFrame(tick); }, frameInterval);
    };
    const tick = (timestamp: number) => {
      if (disposed) return;
      if (timestamp - lastFrame >= 1000 / 30) {
        const dt = Math.min(2, (timestamp - (lastFrame || timestamp - 33)) / 33);
        lastFrame = timestamp;
        context.clearRect(0, 0, width, height);
        for (const dot of dots) {
          dot.phase += 0.012 * dt;
          dot.x += dot.vx * dt * (particleKind === "rain" ? 3 : 1);
          dot.y += dot.vy * dt;
          if (dot.y > height + 8) { dot.y = -8; dot.x = Math.random() * width; }
          if (dot.x < -8) dot.x = width + 8;
          if (dot.x > width + 8) dot.x = -8;
          const alpha = dot.alpha * (particleKind === "fireflies" ? (0.35 + (Math.sin(dot.phase) + 1) * 0.32) : 1);
          context.globalAlpha = alpha;
          if (particleKind === "rain") {
            context.strokeStyle = "rgba(205,220,255,.7)";
            context.lineWidth = 0.7;
            context.beginPath();
            context.moveTo(dot.x, dot.y);
            context.lineTo(dot.x - 2, dot.y - 7 - dot.radius * 2);
            context.stroke();
          } else {
            context.fillStyle = particleKind === "fireflies" ? highlightHex : "rgba(226,230,255,.9)";
            context.beginPath();
            context.arc(dot.x, dot.y, dot.radius, 0, Math.PI * 2);
            context.fill();
          }
        }
        context.globalAlpha = 1;
      }
      schedule();
    };
    const onVisibility = () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(raf);
      if (document.visibilityState !== "hidden" && !disposed) raf = requestAnimationFrame(tick);
    };
    document.addEventListener("visibilitychange", onVisibility);
    raf = requestAnimationFrame(tick);
    return () => {
      disposed = true;
      window.clearTimeout(timer);
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVisibility);
      observer?.disconnect();
      context.clearRect(0, 0, width, height);
      canvas.width = 1;
      canvas.height = 1;
    };
  }, [enabled, particles, reducedMotion, suspended, particleCount, particleKind, mode, qualityProfile, highlightHex]);

  useEffect(() => {
    const element = effectsRef.current;
    if (!element) return;
    if (!enabled || !aura || !playing || reducedMotion || suspended) {
      element.style.setProperty("--atmos-aura-audio-opacity", "0.72");
      element.style.setProperty("--atmos-aura-audio-saturation", "1");
      return;
    }
    let disposed = false;
    let timer = 0;
    const sample = () => {
      if (disposed) return;
      const features = getLatestAudioFeatures();
      const bass = Math.max(0, Math.min(1, features?.bass ?? 0));
      const mid = Math.max(0, Math.min(1, features?.mid ?? 0));
      element.style.setProperty("--atmos-aura-audio-opacity", (0.58 + bass * 0.22 + mid * 0.08).toFixed(3));
      element.style.setProperty("--atmos-aura-audio-saturation", (1 + bass * 0.22).toFixed(3));
      timer = window.setTimeout(sample, 100);
    };
    sample();
    return () => { disposed = true; window.clearTimeout(timer); };
  }, [enabled, aura, playing, reducedMotion, suspended]);

  const modeOverlay = mode === "night" ? "rgba(5,7,18,.16)" : mode === "focus" ? "rgba(5,8,18,.035)" : "transparent";
  const effectiveCinema = cinematic || mode === "cinema";
  return (
    <div ref={effectsRef} className="pointer-events-none absolute inset-0 z-[5] overflow-hidden" style={{ ["--atmos-aura-accent" as string]: accentHex, ["--atmos-aura-highlight" as string]: highlightHex }}>
      {aura && <div className={"absolute inset-[-4%] atmos-aura-layer" + (reducedMotion || suspended ? " atmos-aura-static" : "")} />}
      {effectiveCinema && <div className="absolute inset-0 atmos-cinema-vignette" />}
      {effectiveCinema && !reducedMotion && !suspended && <div className="absolute inset-[-25%] atmos-cinema-sweep" />}
      {modeOverlay !== "transparent" && <div className="absolute inset-0" style={{ background: modeOverlay }} />}
      {particles && !reducedMotion && !suspended && mode !== "focus" && <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />}
    </div>
  );
}
