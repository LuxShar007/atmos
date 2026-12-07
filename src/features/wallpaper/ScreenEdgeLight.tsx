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

function parseHex(hex: string | undefined, fallback: [number, number, number]): [number, number, number] {
  if (!hex) return fallback;
  const clean = hex.replace("#", "").trim();
  if (clean.length !== 6) return fallback;
  const n = Number.parseInt(clean, 16);
  if (Number.isNaN(n)) return fallback;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgba(rgb: [number, number, number], alpha: number): string {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

function mixRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number,
): [number, number, number] {
  const k = Math.max(0, Math.min(1, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
  ];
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

    const accentRgb = parseHex(accentHex, [124, 92, 255]);
    const highlightRgb = parseHex(highlightHex, [214, 198, 255]);
    const coreRgb = mixRgb(highlightRgb, [255, 252, 248], 0.72);
    const coolRgb = mixRgb(accentRgb, [96, 210, 255], 0.35);

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      if (typeof ctx.setTransform === "function") {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };
    resize();
    window.addEventListener("resize", resize);

    let phase = 0;
    let counterPhase = 0.25;
    let smoothBass = 0;
    let smoothMid = 0;
    let smoothHigh = 0;
    let lastTs = performance.now();

    const perimeterPoint = (norm: number): [number, number] => {
      const p = ((norm % 1) + 1) % 1;
      const r = Math.min(20, Math.min(width, height) * 0.04);
      const flatW = Math.max(1, width - r * 2);
      const flatH = Math.max(1, height - r * 2);
      const cornerLen = Math.PI * 0.5 * r;
      const total = 2 * (flatW + flatH) + 4 * cornerLen;
      let d = p * total;

      // Top edge
      if (d <= flatW) return [r + d, 1];
      d -= flatW;
      // Top-right corner
      if (d <= cornerLen) {
        const a = -Math.PI / 2 + (d / cornerLen) * (Math.PI / 2);
        return [width - r + Math.cos(a) * r, r + Math.sin(a) * r];
      }
      d -= cornerLen;
      // Right edge
      if (d <= flatH) return [width - 1, r + d];
      d -= flatH;
      // Bottom-right corner
      if (d <= cornerLen) {
        const a = (d / cornerLen) * (Math.PI / 2);
        return [width - r + Math.cos(a) * r, height - r + Math.sin(a) * r];
      }
      d -= cornerLen;
      // Bottom edge
      if (d <= flatW) return [width - r - d, height - 1];
      d -= flatW;
      // Bottom-left corner
      if (d <= cornerLen) {
        const a = Math.PI / 2 + (d / cornerLen) * (Math.PI / 2);
        return [r + Math.cos(a) * r, height - r + Math.sin(a) * r];
      }
      d -= cornerLen;
      // Left edge
      if (d <= flatH) return [1, height - r - d];
      d -= flatH;
      // Top-left corner
      const a = Math.PI + Math.min(1, d / Math.max(1, cornerLen)) * (Math.PI / 2);
      return [r + Math.cos(a) * r, r + Math.sin(a) * r];
    };

    const drawRibbon = (
      headPhase: number,
      span: number,
      steps: number,
      bloomColor: [number, number, number],
      filamentColor: [number, number, number],
      outerWidth: number,
      midWidth: number,
      coreWidth: number,
      intensity: number,
      showHeadFlare: boolean,
    ) => {
      for (let i = steps; i >= 1; i -= 1) {
        const t = i / steps; // 1 = tail, 0 = head
        const fade = Math.pow(1 - t, 1.85) * intensity;
        if (fade < 0.015) continue;

        const p0 = headPhase - t * span;
        const p1 = headPhase - ((i - 1) / steps) * span;
        const [x0, y0] = perimeterPoint(p0);
        const [x1, y1] = perimeterPoint(p1);

        // 1) Wide volumetric atmospheric bloom
        ctx.strokeStyle = rgba(bloomColor, fade * 0.34);
        ctx.lineWidth = outerWidth * (1 - t * 0.65);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();

        // 2) Luminous chromatic energy filament
        ctx.strokeStyle = rgba(filamentColor, fade * 0.72);
        ctx.lineWidth = midWidth * (1 - t * 0.55);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();

        // 3) Hot white-tinted optical laser core
        ctx.strokeStyle = rgba(coreRgb, Math.min(1, fade * 0.96));
        ctx.lineWidth = Math.max(1.2, coreWidth * (1 - t * 0.65));
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      }

      if (showHeadFlare) {
        const [hx, hy] = perimeterPoint(headPhase);
        const radius = Math.max(width, height) * (0.14 + smoothBass * 0.1);
        const beam = ctx.createRadialGradient(hx, hy, 1.5, hx, hy, radius);
        beam.addColorStop(0, rgba(coreRgb, Math.min(0.95, 0.72 + smoothBass * 0.25)));
        beam.addColorStop(0.18, rgba(filamentColor, 0.42 + smoothBass * 0.24));
        beam.addColorStop(0.55, rgba(bloomColor, 0.14 + smoothBass * 0.12));
        beam.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = beam;
        ctx.fillRect(hx - radius, hy - radius, radius * 2, radius * 2);
      }
    };

    const renderFrame = (ts: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      const audio = getLatestAudioFeatures();
      const rawBass = audio ? audio.bass : 0;
      const rawMid = audio ? audio.mid : 0;
      const rawHigh = audio ? audio.high : 0;
      const smoothFactor = 1 - Math.exp(-dt * 12);
      smoothBass += (rawBass - smoothBass) * smoothFactor;
      smoothMid += (rawMid - smoothMid) * smoothFactor;
      smoothHigh += (rawHigh - smoothHigh) * smoothFactor;

      ctx.clearRect(0, 0, width, height);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      const effectiveMode = reducedMotion && mode === "beat-orbit" ? "steady" : mode;
      const breath = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(ts * 0.0018);
      const baseAlpha =
        effectiveMode === "steady"
          ? 0.42 + breath * 0.18 + smoothBass * 0.34
          : 0.24 + smoothBass * 0.36;
      const edgeBand = 64 + breath * 14 + smoothBass * 54;

      // Ambient perimeter halo along all four screen edges
      const topGrad = ctx.createLinearGradient(0, 0, 0, edgeBand);
      topGrad.addColorStop(0, rgba(accentRgb, baseAlpha));
      topGrad.addColorStop(0.45, rgba(highlightRgb, baseAlpha * 0.35));
      topGrad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = topGrad;
      ctx.fillRect(0, 0, width, edgeBand);

      const botGrad = ctx.createLinearGradient(0, height, 0, height - edgeBand);
      botGrad.addColorStop(0, rgba(accentRgb, baseAlpha));
      botGrad.addColorStop(0.45, rgba(highlightRgb, baseAlpha * 0.35));
      botGrad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = botGrad;
      ctx.fillRect(0, height - edgeBand, width, edgeBand);

      const leftGrad = ctx.createLinearGradient(0, 0, edgeBand, 0);
      leftGrad.addColorStop(0, rgba(highlightRgb, baseAlpha * 0.88));
      leftGrad.addColorStop(0.5, rgba(accentRgb, baseAlpha * 0.28));
      leftGrad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = leftGrad;
      ctx.fillRect(0, 0, edgeBand, height);

      const rightGrad = ctx.createLinearGradient(width, 0, width - edgeBand, 0);
      rightGrad.addColorStop(0, rgba(highlightRgb, baseAlpha * 0.88));
      rightGrad.addColorStop(0.5, rgba(accentRgb, baseAlpha * 0.28));
      rightGrad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = rightGrad;
      ctx.fillRect(width - edgeBand, 0, edgeBand, height);

      // Additive luminous plasma overlay
      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      if (effectiveMode === "steady") {
        // Luminous Lumn-style multi-pass rounded perimeter glow + bright white/tinted core
        const r = Math.min(24, Math.min(width, height) * 0.035);
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(2, 2, Math.max(1, width - 4), Math.max(1, height - 4), r);
        ctx.shadowColor = rgba(highlightRgb, 0.85);
        ctx.shadowBlur = 22 + breath * 10 + smoothBass * 18;
        ctx.strokeStyle = rgba(highlightRgb, 0.48 + breath * 0.22 + smoothBass * 0.3);
        ctx.lineWidth = 4.5 + smoothBass * 3.0;
        ctx.stroke();

        ctx.shadowBlur = 8;
        ctx.shadowColor = rgba(coreRgb, 0.9);
        ctx.strokeStyle = rgba(coreRgb, 0.65 + breath * 0.2);
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.restore();

        if (!reducedMotion) {
          phase = (phase + dt * 0.055) % 1;
          drawRibbon(
            phase,
            0.28,
            24,
            accentRgb,
            highlightRgb,
            24 + breath * 8,
            7,
            2.2,
            0.62 + breath * 0.22 + smoothBass * 0.25,
            true,
          );
          drawRibbon(
            (phase + 0.5) % 1,
            0.28,
            24,
            coolRgb,
            highlightRgb,
            24 + breath * 8,
            7,
            2.2,
            0.55 + breath * 0.2 + smoothBass * 0.25,
            true,
          );
        }
      } else {
        // Volumetric multi-orbit light ribbons reacting continuously to bass, mids & highs
        const speed = 0.21 + smoothBass * 0.42 + smoothMid * 0.18;
        phase = (phase + dt * speed) % 1;
        counterPhase = (counterPhase - dt * (0.11 + smoothHigh * 0.24) + 1) % 1;

        const bloomW = 36 + smoothBass * 28;
        const midW = 11 + smoothBass * 8;
        const coreW = 3.2 + smoothBass * 2.6;
        const lum = 0.86 + smoothBass * 0.35;

        // Primary opposing twin optical comets
        drawRibbon(phase, 0.32, 34, accentRgb, highlightRgb, bloomW, midW, coreW, lum, true);
        drawRibbon(
          (phase + 0.5) % 1,
          0.32,
          34,
          mixRgb(accentRgb, highlightRgb, 0.45),
          coreRgb,
          bloomW,
          midW,
          coreW,
          lum,
          true,
        );

        // Counter-orbiting shimmering treble filament
        drawRibbon(
          counterPhase,
          0.18,
          20,
          coolRgb,
          highlightRgb,
          22 + smoothHigh * 22,
          6 + smoothHigh * 5,
          2.0 + smoothHigh * 1.4,
          0.5 + smoothHigh * 0.45,
          false,
        );
      }

      ctx.restore();

      if (!reducedMotion && !suspended) {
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
