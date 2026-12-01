import { useEffect, useRef } from "react";
import { getLatestAudioFeatures } from "@/lib/audioFeatureBus";
import type { ScreenEdgeLightMode } from "@/types/contracts";

interface ScreenEdgeLightProps {
  mode: ScreenEdgeLightMode;
  accentHex?: string;
  highlightHex?: string;
  reducedMotion: boolean;
  suspended?: boolean;
}

function hexToRgba(hex: string | undefined, alpha: number, fallback: string): string {
  if (!hex) return fallback;
  const clean = hex.replace("#", "").trim();
  if (clean.length !== 6) return fallback;
  const n = Number.parseInt(clean, 16);
  if (Number.isNaN(n)) return fallback;
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
}

export function ScreenEdgeLight({
  mode,
  accentHex,
  highlightHex,
  reducedMotion,
  suspended = false,
}: ScreenEdgeLightProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (mode === "off") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let disposed = false;
    let width = 0;
    let height = 0;

    const resize = () => {
      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);
      canvas.width = width;
      canvas.height = height;
    };
    resize();
    window.addEventListener("resize", resize);

    let phase = 0;
    let lastTs = performance.now();

    const drawPerimeterPoint = (norm: number): [number, number] => {
      const p = ((norm % 1) + 1) % 1;
      const perimeter = 2 * (width + height);
      let d = p * perimeter;
      if (d <= width) return [d, 0];
      d -= width;
      if (d <= height) return [width, d];
      d -= height;
      if (d <= width) return [width - d, height];
      d -= width;
      return [0, height - d];
    };

    const renderFrame = (ts: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;

      const audio = getLatestAudioFeatures();
      const bass = audio ? audio.bass : 0;
      const mid = audio ? audio.mid : 0;

      ctx.clearRect(0, 0, width, height);

      const effectiveMode = reducedMotion && mode === "beat-orbit" ? "steady" : mode;
      const baseAlpha = effectiveMode === "steady" ? 0.34 + bass * 0.25 : 0.18 + bass * 0.18;
      const edgeBand = 38 + bass * 28;

      // Soft steady perimeter aura around all 4 screen edges
      const topGrad = ctx.createLinearGradient(0, 0, 0, edgeBand);
      topGrad.addColorStop(0, hexToRgba(accentHex, baseAlpha, `rgba(124, 92, 255, ${baseAlpha})`));
      topGrad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = topGrad;
      ctx.fillRect(0, 0, width, edgeBand);

      const botGrad = ctx.createLinearGradient(0, height, 0, height - edgeBand);
      botGrad.addColorStop(0, hexToRgba(accentHex, baseAlpha, `rgba(124, 92, 255, ${baseAlpha})`));
      botGrad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = botGrad;
      ctx.fillRect(0, height - edgeBand, width, edgeBand);

      const leftGrad = ctx.createLinearGradient(0, 0, edgeBand, 0);
      leftGrad.addColorStop(0, hexToRgba(highlightHex, baseAlpha * 0.85, `rgba(184, 169, 255, ${baseAlpha})`));
      leftGrad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = leftGrad;
      ctx.fillRect(0, 0, edgeBand, height);

      const rightGrad = ctx.createLinearGradient(width, 0, width - edgeBand, 0);
      rightGrad.addColorStop(0, hexToRgba(highlightHex, baseAlpha * 0.85, `rgba(184, 169, 255, ${baseAlpha})`));
      rightGrad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = rightGrad;
      ctx.fillRect(width - edgeBand, 0, edgeBand, height);

      // Beat-reactive revolving perimeter beam
      if (effectiveMode === "beat-orbit") {
        const speed = 0.14 + bass * 0.34 + mid * 0.16;
        phase = (phase + dt * speed) % 1;

        for (const offset of [0, 0.5]) {
          const [bx, by] = drawPerimeterPoint(phase + offset);
          const radius = Math.max(width, height) * (0.18 + bass * 0.1);
          const col = offset === 0 ? highlightHex : accentHex;
          const beam = ctx.createRadialGradient(bx, by, 4, bx, by, radius);
          beam.addColorStop(0, hexToRgba(col, 0.72 + bass * 0.25, "rgba(220, 232, 255, 0.8)"));
          beam.addColorStop(0.4, hexToRgba(accentHex, 0.28 + bass * 0.2, "rgba(124, 92, 255, 0.35)"));
          beam.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = beam;
          ctx.fillRect(bx - radius, by - radius, radius * 2, radius * 2);
        }
      }

      if (!reducedMotion && !suspended && (effectiveMode === "beat-orbit" || bass > 0.01)) {
        rafId = requestAnimationFrame(renderFrame);
      } else if (!reducedMotion && !suspended) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    const startId = window.setTimeout(() => renderFrame(performance.now()), 0);
    return () => {
      disposed = true;
      window.clearTimeout(startId);
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [mode, accentHex, highlightHex, reducedMotion, suspended]);

  if (mode === "off") {
    return null;
  }

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-30 h-full w-full"
    />
  );
}
