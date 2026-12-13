import { useEffect, useRef } from "react";
import { getLatestAudioFeatures } from "@/lib/audioFeatureBus";
import type { LyricsMotionPreset } from "@/types/contracts";

interface LyricsEffectLayerProps {
  motionPreset: LyricsMotionPreset;
  motionIntensity: number;
  reducedMotion: boolean;
  suspended?: boolean;
}

interface WindStreak {
  x: number;
  y: number;
  length: number;
  speed: number;
  alpha: number;
  thickness: number;
}

export function LyricsEffectLayer({
  motionPreset,
  motionIntensity,
  reducedMotion,
  suspended = false,
}: LyricsEffectLayerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const needsCanvas = motionPreset === "wind-sweep";

  useEffect(() => {
    if (!needsCanvas) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let disposed = false;
    let width = 0;
    let height = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
    observer?.observe(canvas);

    const streakCount = 26;
    const streaks: WindStreak[] = Array.from({ length: streakCount }, (_, i) => ({
      x: ((i * 53) % 100) / 100,
      y: ((i * 29 + 11) % 100) / 100,
      length: 55 + (i % 5) * 32,
      speed: 0.0022 + (i % 4) * 0.0009,
      alpha: 0.14 + (i % 4) * 0.07,
      thickness: 1 + (i % 2) * 0.8,
    }));

    let lastTs = performance.now();

    const renderFrame = (ts: number) => {
      if (disposed) return;
      const dt = Math.min(48, Math.max(0, ts - lastTs));
      lastTs = ts;
      const audio = getLatestAudioFeatures();
      const mid = audio ? audio.mid : 0;
      const bass = audio ? audio.bass : 0;
      const energy = 1 + (bass * 0.65 + mid * 0.35) * motionIntensity;

      ctx.clearRect(0, 0, width, height);

      if (motionPreset === "wind-sweep") {
        for (const s of streaks) {
          if (!reducedMotion) {
            s.x += s.speed * (dt / 16) * energy * 0.35;
            s.y += Math.sin(ts * 0.0015 + s.x * 8) * 0.00025 * dt;
            if (s.x > 1.15) {
              s.x = -0.25;
            }
          }

          const sx = s.x * width;
          const sy = s.y * height;
          const grad = ctx.createLinearGradient(sx - s.length, sy, sx, sy);
          grad.addColorStop(0, "rgba(255, 255, 255, 0)");
          grad.addColorStop(0.65, `rgba(196, 181, 253, ${(s.alpha * (1 + mid * 0.6)).toFixed(3)})`);
          grad.addColorStop(1, "rgba(255, 255, 255, 0)");

          ctx.strokeStyle = grad;
          ctx.lineWidth = s.thickness;
          ctx.beginPath();
          ctx.moveTo(sx - s.length, sy + 5);
          ctx.quadraticCurveTo(sx - s.length * 0.45, sy - 6, sx, sy);
          ctx.stroke();
        }
      }

      if (!reducedMotion && !suspended) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    const startId = window.setTimeout(() => {
      renderFrame(performance.now());
    }, 0);

    return () => {
      disposed = true;
      window.clearTimeout(startId);
      cancelAnimationFrame(rafId);
      observer?.disconnect();
    };
  }, [motionPreset, motionIntensity, needsCanvas, reducedMotion, suspended]);

  if (motionPreset === "cloud-drift") {
    return (
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className={`absolute -left-16 top-1/4 h-56 w-80 rounded-full bg-white/[0.06] blur-3xl ${
            reducedMotion || suspended ? "" : "atmos-cloud-puff"
          }`}
        />
        <div
          className={`absolute right-4 top-1/3 h-64 w-96 rounded-full bg-[rgba(var(--atmos-accent-rgb),0.14)] blur-3xl ${
            reducedMotion || suspended ? "" : "atmos-cloud-puff"
          }`}
          style={{ animationDelay: "-3.2s" }}
        />
        <div
          className={`absolute bottom-16 left-1/3 h-48 w-72 rounded-full bg-white/[0.05] blur-3xl ${
            reducedMotion || suspended ? "" : "atmos-cloud-puff"
          }`}
          style={{ animationDelay: "-5.6s" }}
        />
      </div>
    );
  }

  if (motionPreset === "paper-comic") {
    return (
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            "radial-gradient(rgba(255,255,255,0.18) 1px, transparent 1px)",
          backgroundSize: "18px 18px",
        }}
      />
    );
  }

  if (!needsCanvas) {
    return null;
  }

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}
