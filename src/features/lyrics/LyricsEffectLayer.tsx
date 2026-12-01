import { useEffect, useRef } from "react";
import { getLatestAudioFeatures } from "@/lib/audioFeatureBus";
import type { LyricsMotionPreset } from "@/types/contracts";

interface LyricsEffectLayerProps {
  motionPreset: LyricsMotionPreset;
  motionIntensity: number;
  reducedMotion: boolean;
  suspended?: boolean;
}

interface StarNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  phase: number;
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
  const needsCanvas = motionPreset === "star-nodes" || motionPreset === "wind-sweep";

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

    const nodeCount = 34;
    const nodes: StarNode[] = Array.from({ length: nodeCount }, (_, i) => ({
      x: ((i * 73) % 100) / 100,
      y: ((i * 41 + 19) % 100) / 100,
      vx: (((i % 5) - 2) * 0.00018 + 0.00008) * (i % 2 === 0 ? 1 : -1),
      vy: (((i % 3) - 1) * 0.00014 + 0.00006) * (i % 3 === 0 ? -1 : 1),
      radius: 1.5 + (i % 3) * 0.9,
      phase: i * 0.7,
    }));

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
      const bass = audio ? audio.bass : 0;
      const mid = audio ? audio.mid : 0;
      const energy = 1 + (bass * 0.65 + mid * 0.35) * motionIntensity;

      ctx.clearRect(0, 0, width, height);

      if (motionPreset === "star-nodes") {
        const linkDist = Math.min(185, Math.max(115, width * 0.22));
        for (const n of nodes) {
          if (!reducedMotion) {
            n.x += n.vx * dt * energy;
            n.y += n.vy * dt * energy;
            if (n.x < 0.02 || n.x > 0.98) n.vx *= -1;
            if (n.y < 0.04 || n.y > 0.96) n.vy *= -1;
          }
        }

        // Join nearby star nodes with glowing constellation edges
        for (let i = 0; i < nodes.length; i += 1) {
          const a = nodes[i]!;
          const ax = a.x * width;
          const ay = a.y * height;
          for (let j = i + 1; j < nodes.length; j += 1) {
            const b = nodes[j]!;
            const bx = b.x * width;
            const by = b.y * height;
            const dist = Math.hypot(bx - ax, by - ay);
            if (dist < linkDist) {
              const strength = (1 - dist / linkDist) * (0.28 + bass * 0.35);
              ctx.strokeStyle = `rgba(196, 181, 253, ${strength.toFixed(3)})`;
              ctx.lineWidth = 0.9 + bass * 0.8;
              ctx.beginPath();
              ctx.moveTo(ax, ay);
              ctx.lineTo(bx, by);
              ctx.stroke();
            }
          }
        }

        // Draw glowing star nodes
        for (const n of nodes) {
          const px = n.x * width;
          const py = n.y * height;
          const pulse = reducedMotion ? 1 : 0.8 + 0.3 * Math.sin(ts * 0.0024 + n.phase);
          const r = n.radius * pulse * (1 + bass * 0.35);

          ctx.fillStyle = "rgba(255, 255, 255, 0.88)";
          ctx.beginPath();
          ctx.arc(px, py, r, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = "rgba(167, 139, 250, 0.22)";
          ctx.beginPath();
          ctx.arc(px, py, r * 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (motionPreset === "wind-sweep") {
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
            reducedMotion ? "" : "atmos-cloud-puff"
          }`}
        />
        <div
          className={`absolute right-4 top-1/3 h-64 w-96 rounded-full bg-[rgba(var(--atmos-accent-rgb),0.14)] blur-3xl ${
            reducedMotion ? "" : "atmos-cloud-puff"
          }`}
          style={{ animationDelay: "-3.2s" }}
        />
        <div
          className={`absolute bottom-16 left-1/3 h-48 w-72 rounded-full bg-white/[0.05] blur-3xl ${
            reducedMotion ? "" : "atmos-cloud-puff"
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
