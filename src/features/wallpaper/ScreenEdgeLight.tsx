import { useEffect, useRef } from "react";
import { getLatestAudioFeatures } from "@/lib/audioFeatureBus";
import type { CompanionScreenBounds } from "@/services/tauriBridge";
import type { ScreenEdgeLightMode } from "@/types/contracts";

interface ScreenEdgeLightProps {
  mode: ScreenEdgeLightMode;
  targetFps?: number;
  direction?: "clockwise" | "anticlockwise";
  customRgbColor?: string;
  orbBypass?: CompanionScreenBounds | null;
  accentHex?: string;
  highlightHex?: string;
  reducedMotion: boolean;
  suspended?: boolean;
}

function parseHex(
  hex: string | undefined,
  fallback: [number, number, number],
): [number, number, number] {
  if (!hex) return fallback;
  const clean = hex.replace("#", "").trim();
  if (clean.length !== 6) return fallback;
  const n = Number.parseInt(clean, 16);
  if (Number.isNaN(n)) return fallback;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hue = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 60) {
    r = c;
    g = x;
  } else if (hue < 120) {
    r = x;
    g = c;
  } else if (hue < 180) {
    g = c;
    b = x;
  } else if (hue < 240) {
    g = x;
    b = c;
  } else if (hue < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }
  return [
    Math.round((r + m) * 255),
    Math.round((g + m) * 255),
    Math.round((b + m) * 255),
  ];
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
  targetFps = 60,
  direction = "clockwise",
  customRgbColor,
  orbBypass,
  accentHex,
  highlightHex,
  reducedMotion,
  suspended = false,
}: ScreenEdgeLightProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const orbRef = useRef<CompanionScreenBounds | null>(orbBypass ?? null);
  useEffect(() => {
    orbRef.current = orbBypass ?? null;
  }, [orbBypass]);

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
    let frameIntervalMs = 1000 / Math.max(30, Math.min(120, targetFps));

    const isSpectrum = customRgbColor === "spectrum";
    const baseAccent = parseHex(
      !isSpectrum && customRgbColor ? customRgbColor : accentHex,
      [168, 85, 247],
    );
    const highlightRgb = parseHex(
      !isSpectrum && customRgbColor ? customRgbColor : highlightHex,
      [214, 198, 255],
    );
    const coreRgb = mixRgb(highlightRgb, [255, 252, 248], 0.72);
    const coolRgb = mixRgb(baseAccent, highlightRgb, 0.28);

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.0);
      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      const maxFpsForSurface = width * height >= 4_000_000 ? 60 : 120;
      frameIntervalMs = 1000 / Math.max(30, Math.min(maxFpsForSurface, targetFps));
      if (typeof ctx.setTransform === "function") {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };
    resize();
    window.addEventListener("resize", resize);

    let phase = 0;
    let counterPhase = 0.35;
    let smoothBass = 0;
    let smoothMid = 0;
    let smoothHigh = 0;
    let lastTs = performance.now();
    let lastDrawTs = 0;

    const basePerimeterPoint = (norm: number): [number, number, number, number] => {
      const p = ((norm % 1) + 1) % 1;
      const r = Math.min(20, Math.min(width, height) * 0.04);
      const flatW = Math.max(1, width - r * 2);
      const flatH = Math.max(1, height - r * 2);
      const cornerLen = Math.PI * 0.5 * r;
      const total = 2 * (flatW + flatH) + 4 * cornerLen;
      let d = p * total;

      // Returns [x, y, inwardNormalX, inwardNormalY]
      if (d <= flatW) return [r + d, 2, 0, 1];
      d -= flatW;
      if (d <= cornerLen) {
        const a = -Math.PI / 2 + (d / cornerLen) * (Math.PI / 2);
        return [
          width - r + Math.cos(a) * r,
          r + Math.sin(a) * r,
          -Math.cos(a),
          -Math.sin(a),
        ];
      }
      d -= cornerLen;
      if (d <= flatH) return [width - 2, r + d, -1, 0];
      d -= flatH;
      if (d <= cornerLen) {
        const a = (d / cornerLen) * (Math.PI / 2);
        return [
          width - r + Math.cos(a) * r,
          height - r + Math.sin(a) * r,
          -Math.cos(a),
          -Math.sin(a),
        ];
      }
      d -= cornerLen;
      if (d <= flatW) return [width - r - d, height - 2, 0, -1];
      d -= flatW;
      if (d <= cornerLen) {
        const a = Math.PI / 2 + (d / cornerLen) * (Math.PI / 2);
        return [
          r + Math.cos(a) * r,
          height - r + Math.sin(a) * r,
          -Math.cos(a),
          -Math.sin(a),
        ];
      }
      d -= cornerLen;
      if (d <= flatH) return [2, height - r - d, 1, 0];
      d -= flatH;
      const a = Math.PI + Math.min(1, d / Math.max(1, cornerLen)) * (Math.PI / 2);
      return [
        r + Math.cos(a) * r,
        r + Math.sin(a) * r,
        -Math.cos(a),
        -Math.sin(a),
      ];
    };

    const fluidPerimeterPoint = (norm: number, ts: number, bass: number): [number, number] => {
      const [bx, by, nx, ny] = basePerimeterPoint(norm);
      let x = bx;
      let y = by;

      // Liquid harmonic wave along the inward normal, amplified by beat energy
      if (!reducedMotion) {
        const wave =
          Math.sin(norm * Math.PI * 16 - ts * 0.0045) * (1.1 + bass * 4.5) +
          Math.cos(norm * Math.PI * 8 + ts * 0.0028) * (0.6 + bass * 2.2);
        x += nx * Math.max(0, wave);
        y += ny * Math.max(0, wave);
      }

      // Semicircle bypass around the Atmos Orb wherever it sits on screen
      const orb = orbRef.current;
      if (orb && orb.visible && orb.radius > 4) {
        const avoidR = orb.radius + 20;
        const dx = x - orb.cx;
        const dy = y - orb.cy;
        const dist = Math.hypot(dx, dy);
        if (dist < avoidR) {
          // Smooth semicircular deflection pushed inward away from the screen edge
          const push = Math.sqrt(Math.max(0, avoidR * avoidR - dist * dist * 0.15));
          const blend = 0.5 * (1 + Math.cos((dist / avoidR) * Math.PI));
          const dirX = Math.abs(nx) > 0.25 ? nx : dx >= 0 ? 0.35 : -0.35;
          const dirY = Math.abs(ny) > 0.25 ? ny : dy >= 0 ? 0.35 : -0.35;
          const len = Math.max(0.001, Math.hypot(dirX, dirY));
          x += (dirX / len) * push * blend;
          y += (dirY / len) * push * blend;
        }
      }

      return [x, y];
    };

    const colorAt = (
      norm: number,
      ts: number,
      fallbackA: [number, number, number],
      fallbackB: [number, number, number],
    ): [number, number, number] => {
      if (!isSpectrum) return mixRgb(fallbackA, fallbackB, 0.5);
      return hslToRgb(norm * 360 + ts * 0.08, 0.92, 0.64);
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
      ts: number,
      dirSign: number,
    ) => {
      for (let i = steps; i >= 1; i -= 1) {
        const t = i / steps;
        const fade = Math.pow(1 - t, 1.75) * intensity;
        if (fade < 0.015) continue;

        const p0 = headPhase - dirSign * t * span;
        const p1 = headPhase - dirSign * ((i - 1) / steps) * span;
        const [x0, y0] = fluidPerimeterPoint(p0, ts, smoothBass);
        const [x1, y1] = fluidPerimeterPoint(p1, ts, smoothBass);
        const segBloom = isSpectrum ? colorAt(p0, ts, bloomColor, filamentColor) : bloomColor;
        const segFil = isSpectrum
          ? mixRgb(segBloom, [255, 255, 255], 0.35)
          : filamentColor;

        ctx.strokeStyle = rgba(segBloom, fade * 0.36);
        ctx.lineWidth = outerWidth * (1 - t * 0.62);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();

        ctx.strokeStyle = rgba(segFil, fade * 0.76);
        ctx.lineWidth = midWidth * (1 - t * 0.52);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();

        ctx.strokeStyle = rgba(coreRgb, Math.min(1, fade * 0.96));
        ctx.lineWidth = Math.max(1.2, coreWidth * (1 - t * 0.62));
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      }

      if (showHeadFlare) {
        const [hx, hy] = fluidPerimeterPoint(headPhase, ts, smoothBass);
        const headFil = isSpectrum ? colorAt(headPhase, ts, filamentColor, bloomColor) : filamentColor;
        const radius = Math.max(width, height) * (0.12 + smoothBass * 0.09);
        const beam = ctx.createRadialGradient(hx, hy, 1.5, hx, hy, radius);
        beam.addColorStop(0, rgba(coreRgb, Math.min(0.95, 0.72 + smoothBass * 0.25)));
        beam.addColorStop(0.18, rgba(headFil, 0.44 + smoothBass * 0.24));
        beam.addColorStop(0.55, rgba(baseAccent, 0.14 + smoothBass * 0.12));
        beam.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = beam;
        ctx.fillRect(hx - radius, hy - radius, radius * 2, radius * 2);
      }
    };

    const renderFrame = (ts: number) => {
      if (disposed) return;
      if (!reducedMotion && !suspended && lastDrawTs > 0 && ts - lastDrawTs < frameIntervalMs) {
        rafId = requestAnimationFrame(renderFrame);
        return;
      }
      lastDrawTs = ts;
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
      const dirSign = direction === "anticlockwise" ? -1 : 1;
      const breath = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(ts * 0.0018);
      const baseAlpha =
        effectiveMode === "steady"
          ? 0.36 + breath * 0.16 + smoothBass * 0.34
          : 0.22 + smoothBass * 0.36;
      const edgeBand = 58 + breath * 12 + smoothBass * 48;

      const activeAccent = isSpectrum ? hslToRgb(ts * 0.06, 0.9, 0.58) : baseAccent;
      const activeHighlight = isSpectrum ? hslToRgb(ts * 0.06 + 110, 0.92, 0.72) : highlightRgb;

      // Ambient perimeter halo
      const topGrad = ctx.createLinearGradient(0, 0, 0, edgeBand);
      topGrad.addColorStop(0, rgba(activeAccent, baseAlpha));
      topGrad.addColorStop(0.45, rgba(activeHighlight, baseAlpha * 0.35));
      topGrad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = topGrad;
      ctx.fillRect(0, 0, width, edgeBand);

      const botGrad = ctx.createLinearGradient(0, height, 0, height - edgeBand);
      botGrad.addColorStop(0, rgba(activeAccent, baseAlpha));
      botGrad.addColorStop(0.45, rgba(activeHighlight, baseAlpha * 0.35));
      botGrad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = botGrad;
      ctx.fillRect(0, height - edgeBand, width, edgeBand);

      const leftGrad = ctx.createLinearGradient(0, 0, edgeBand, 0);
      leftGrad.addColorStop(0, rgba(activeHighlight, baseAlpha * 0.85));
      leftGrad.addColorStop(0.5, rgba(activeAccent, baseAlpha * 0.28));
      leftGrad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = leftGrad;
      ctx.fillRect(0, 0, edgeBand, height);

      const rightGrad = ctx.createLinearGradient(width, 0, width - edgeBand, 0);
      rightGrad.addColorStop(0, rgba(activeHighlight, baseAlpha * 0.85));
      rightGrad.addColorStop(0.5, rgba(activeAccent, baseAlpha * 0.28));
      rightGrad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = rightGrad;
      ctx.fillRect(width - edgeBand, 0, edgeBand, height);

      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      if (effectiveMode === "steady") {
        // Continuous liquid perimeter line with Orb semicircle bypass
        const segments = 140;
        ctx.save();
        ctx.beginPath();
        for (let i = 0; i <= segments; i += 1) {
          const [px, py] = fluidPerimeterPoint(i / segments, ts, smoothBass);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.shadowColor = rgba(activeHighlight, 0.85);
        ctx.shadowBlur = 20 + breath * 10 + smoothBass * 18;
        ctx.strokeStyle = rgba(activeHighlight, 0.5 + breath * 0.22 + smoothBass * 0.3);
        ctx.lineWidth = 4.0 + smoothBass * 3.0;
        ctx.stroke();

        ctx.shadowBlur = 8;
        ctx.shadowColor = rgba(coreRgb, 0.9);
        ctx.strokeStyle = rgba(coreRgb, 0.65 + breath * 0.2);
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();

        if (!reducedMotion) {
          phase = (phase + dirSign * dt * 0.08 + 1) % 1;
          drawRibbon(
            phase,
            0.34,
            32,
            activeAccent,
            activeHighlight,
            24 + breath * 8,
            7,
            2.2,
            0.64 + breath * 0.22 + smoothBass * 0.25,
            true,
            ts,
            dirSign,
          );
        }
      } else {
        // Liquid beat-reactive fluid line racing clockwise or anticlockwise
        const speed = 0.24 + smoothBass * 0.45 + smoothMid * 0.2;
        phase = (phase + dirSign * dt * speed + 1) % 1;
        counterPhase = (counterPhase + dirSign * dt * (0.14 + smoothHigh * 0.24) + 1) % 1;

        const bloomW = 34 + smoothBass * 28;
        const midW = 10 + smoothBass * 8;
        const coreW = 3.0 + smoothBass * 2.6;
        const lum = 0.88 + smoothBass * 0.35;

        drawRibbon(
          phase,
          0.38,
          44,
          activeAccent,
          activeHighlight,
          bloomW,
          midW,
          coreW,
          lum,
          true,
          ts,
          dirSign,
        );
        drawRibbon(
          (phase + 0.5) % 1,
          0.36,
          42,
          mixRgb(activeAccent, activeHighlight, 0.45),
          coreRgb,
          bloomW,
          midW,
          coreW,
          lum,
          true,
          ts,
          dirSign,
        );
        drawRibbon(
          counterPhase,
          0.2,
          24,
          coolRgb,
          activeHighlight,
          20 + smoothHigh * 20,
          5.5 + smoothHigh * 5,
          1.8 + smoothHigh * 1.4,
          0.52 + smoothHigh * 0.45,
          false,
          ts,
          dirSign,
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
  }, [mode, targetFps, direction, customRgbColor, accentHex, highlightHex, reducedMotion, suspended]);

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
