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

type RGB = [number, number, number];

function parseHex(hex: string | undefined, fallback: RGB): RGB {
  if (!hex) return fallback;
  const clean = hex.replace("#", "").trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return fallback;
  const value = Number.parseInt(clean, 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function rgba(rgb: RGB, alpha: number): string {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

function mixRgb(a: RGB, b: RGB, amount: number): RGB {
  const t = Math.max(0, Math.min(1, amount));
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

/**
 * One rounded perimeter path with a semicircular lower detour below the
 * top-centre orb. The ray follows this path continuously and never crosses
 * the orb's visible circle.
 */
function createPerimeterPoint(width: number, height: number) {
  const corner = Math.max(8, Math.min(22, Math.min(width, height) * 0.035));
  const orbDetour = Math.max(
    72,
    Math.min(104, width * 0.11, height * 0.17),
  );
  const centerX = width / 2;
  const topY = 1;
  const leftDetourX = centerX - orbDetour;
  const rightDetourX = centerX + orbDetour;
  const straightTopLeft = Math.max(1, leftDetourX - corner);
  const detourArc = Math.PI * orbDetour;
  const straightTopRight = Math.max(1, width - corner - rightDetourX);
  const quarter = Math.PI * corner * 0.5;
  const rightEdge = Math.max(1, height - corner * 2);
  const bottomEdge = Math.max(1, width - corner * 2);
  const leftEdge = rightEdge;
  const total =
    straightTopLeft +
    detourArc +
    straightTopRight +
    quarter +
    rightEdge +
    quarter +
    bottomEdge +
    quarter +
    leftEdge +
    quarter;

  return (normalized: number): [number, number] => {
    let distance = ((normalized % 1) + 1) % 1 * total;

    if (distance <= straightTopLeft) {
      return [corner + distance, topY];
    }
    distance -= straightTopLeft;

    if (distance <= detourArc) {
      const t = distance / detourArc;
      const angle = Math.PI - t * Math.PI;
      return [
        centerX + Math.cos(angle) * orbDetour,
        topY + Math.sin(angle) * orbDetour,
      ];
    }
    distance -= detourArc;

    if (distance <= straightTopRight) {
      return [rightDetourX + distance, topY];
    }
    distance -= straightTopRight;

    if (distance <= quarter) {
      const angle = -Math.PI / 2 + (distance / quarter) * (Math.PI / 2);
      return [
        width - corner + Math.cos(angle) * corner,
        corner + Math.sin(angle) * corner,
      ];
    }
    distance -= quarter;

    if (distance <= rightEdge) {
      return [width - 1, corner + distance];
    }
    distance -= rightEdge;

    if (distance <= quarter) {
      const angle = (distance / quarter) * (Math.PI / 2);
      return [
        width - corner + Math.cos(angle) * corner,
        height - corner + Math.sin(angle) * corner,
      ];
    }
    distance -= quarter;

    if (distance <= bottomEdge) {
      return [width - corner - distance, height - 1];
    }
    distance -= bottomEdge;

    if (distance <= quarter) {
      const angle = Math.PI / 2 + (distance / quarter) * (Math.PI / 2);
      return [
        corner + Math.cos(angle) * corner,
        height - corner + Math.sin(angle) * corner,
      ];
    }
    distance -= quarter;

    if (distance <= leftEdge) {
      return [1, height - corner - distance];
    }
    distance -= leftEdge;

    const angle = Math.PI + Math.min(1, distance / quarter) * (Math.PI / 2);
    return [
      corner + Math.cos(angle) * corner,
      corner + Math.sin(angle) * corner,
    ];
  };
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
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    let disposed = false;
    let rafId = 0;
    let width = 1;
    let height = 1;
    let phase = 0.12;
    let lastTs = performance.now();
    let smoothBass = 0;

    const accent = parseHex(accentHex, [124, 92, 255]);
    const highlight = parseHex(highlightHex, [222, 211, 255]);
    const core = mixRgb(highlight, [255, 255, 255], 0.72);

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener("resize", resize);

    const draw = (ts: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      const bass = getLatestAudioFeatures()?.bass ?? 0;
      smoothBass += (bass - smoothBass) * (1 - Math.exp(-dt * 9));
      if (!reducedMotion && !suspended) {
        phase = (phase + dt * (0.045 + smoothBass * 0.018)) % 1;
      }

      ctx.clearRect(0, 0, width, height);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      const pointAt = createPerimeterPoint(width, height);
      const raySpan = 0.105;
      const segments = 84;
      const points: Array<[number, number]> = [];
      for (let i = 0; i <= segments; i += 1) {
        const p = phase - raySpan + (raySpan * i) / segments;
        points.push(pointAt(p));
      }

      // A single softly illuminated ray. Its width and core respond gently to bass,
      // while the tail fades continuously into the desktop rather than multiplying
      // into several separate ribbons or broad edge glows.
      for (let i = 0; i < segments; i += 1) {
        const progress = (i + 1) / segments;
        const fade = Math.pow(progress, 1.25);
        const [x0, y0] = points[i]!;
        const [x1, y1] = points[i + 1]!;
        ctx.strokeStyle = rgba(accent, (0.10 + 0.34 * fade) * (1 + smoothBass * 0.22));
        ctx.lineWidth = 4.5 + smoothBass * 1.8;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
        ctx.strokeStyle = rgba(core, (0.16 + 0.78 * fade) * (1 + smoothBass * 0.12));
        ctx.lineWidth = 1.7 + smoothBass * 0.75;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      }

      // Solid, rounded leading point; intentionally no large radial flare.
      const [headX, headY] = pointAt(phase);
      const headRadius = 2.7 + smoothBass * 0.8;
      ctx.fillStyle = rgba(core, 0.92);
      ctx.beginPath();
      ctx.arc(headX, headY, headRadius, 0, Math.PI * 2);
      ctx.fill();

      if (!reducedMotion && !suspended) {
        rafId = requestAnimationFrame(draw);
      }
    };

    const startId = window.setTimeout(() => draw(performance.now()), 0);
    return () => {
      disposed = true;
      window.clearTimeout(startId);
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [mode, accentHex, highlightHex, reducedMotion, suspended]);

  if (mode === "off") return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-30 h-full w-full"
    />
  );
}
