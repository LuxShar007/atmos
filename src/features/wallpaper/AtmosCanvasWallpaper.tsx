import { useEffect, useRef, useState } from "react";
import { extractPaletteFromDataUrl } from "@/lib/colorExtractor";
import { inferLivingClockMotif } from "./AtmosLivingClock";

type RGB = [number, number, number];

interface Props {
  title?: string | null;
  artist?: string | null;
  album?: string | null;
  artworkDataUrl?: string | null;
  reducedMotion: boolean;
  suspended?: boolean;
}

function parseHex(hex: string | undefined, fallback: RGB): RGB {
  if (!hex) return fallback;
  const value = hex.replace("#", "").trim();
  if (!/^[0-9a-f]{6}$/i.test(value)) return fallback;
  const number = Number.parseInt(value, 16);
  return [(number >> 16) & 255, (number >> 8) & 255, number & 255];
}

function rgba(color: RGB, alpha: number): string {
  return `rgba(${color[0]}, ${color[1]}, ${color[2]}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

function drawCity(ctx: CanvasRenderingContext2D, width: number, height: number, color: RGB, time: number) {
  const horizon = height * 0.86;
  const step = Math.max(30, width / 22);
  ctx.fillStyle = "rgba(2, 4, 12, 0.32)";
  ctx.beginPath();
  ctx.moveTo(0, horizon);
  for (let x = 0; x <= width + step; x += step) {
    const seed = Math.sin(x * 0.019 + 1.2) * 0.5 + Math.cos(x * 0.011) * 0.5;
    const buildingHeight = height * (0.08 + (seed + 1) * 0.11);
    ctx.lineTo(x, horizon - buildingHeight);
    ctx.lineTo(x + step * 0.78, horizon - buildingHeight);
    ctx.lineTo(x + step * 0.78, horizon);
  }
  ctx.lineTo(width, height);
  ctx.lineTo(0, height);
  ctx.closePath();
  ctx.fill();

  for (let x = 12; x < width; x += step) {
    const buildingHeight = height * (0.08 + Math.abs(Math.sin(x * 0.027 + 0.5)) * 0.2);
    for (let row = 0; row < Math.floor(buildingHeight / 19); row++) {
      const flicker = 0.28 + 0.12 * Math.sin(time * 0.001 + x * 0.02 + row);
      ctx.fillStyle = rgba(color, flicker);
      ctx.fillRect(x + 7, horizon - 10 - row * 16, 3, 5);
    }
  }
}

function drawMiniFigure(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  pose: number,
  color: RGB,
  cape: boolean,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(pose * 0.12);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = rgba(color, 0.96);
  ctx.fillStyle = rgba(color, 0.96);
  ctx.lineWidth = Math.max(2, 3.4 * scale);

  if (cape) {
    ctx.beginPath();
    ctx.moveTo(-2 * scale, -8 * scale);
    ctx.quadraticCurveTo(-25 * scale, -15 * scale, -42 * scale, -2 * scale + pose * 2);
    ctx.quadraticCurveTo(-22 * scale, 5 * scale, 2 * scale, 1 * scale);
    ctx.closePath();
    ctx.fillStyle = rgba(color, 0.3);
    ctx.fill();
  }

  ctx.beginPath();
  ctx.arc(0, -17 * scale, 5.2 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, -11 * scale);
  ctx.lineTo(2 * scale, 5 * scale);
  ctx.moveTo(1 * scale, -7 * scale);
  ctx.lineTo(-13 * scale, -15 * scale + Math.sin(pose) * 4 * scale);
  ctx.moveTo(1 * scale, -7 * scale);
  ctx.lineTo(15 * scale, -13 * scale - Math.sin(pose) * 4 * scale);
  ctx.moveTo(2 * scale, 5 * scale);
  ctx.lineTo(-9 * scale, 20 * scale + Math.abs(Math.sin(pose)) * 3 * scale);
  ctx.moveTo(2 * scale, 5 * scale);
  ctx.lineTo(13 * scale, 19 * scale - Math.abs(Math.sin(pose)) * 3 * scale);
  ctx.stroke();
  ctx.restore();
}

function drawFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  motif: ReturnType<typeof inferLivingClockMotif>,
  accent: RGB,
  highlight: RGB,
  time: number,
) {
  ctx.clearRect(0, 0, width, height);
  const phase = (time % 6800) / 6800;
  const reducedPhase = phase * Math.PI * 2;

  const ambient = ctx.createRadialGradient(
    width * 0.5, height * 0.48, 0,
    width * 0.5, height * 0.48, Math.max(width, height) * 0.72,
  );
  ambient.addColorStop(0, rgba(accent, 0.12));
  ambient.addColorStop(1, rgba(accent, 0));
  ctx.fillStyle = ambient;
  ctx.fillRect(0, 0, width, height);

  if (motif === "city-swing" || motif === "heroic-skyline") {
    drawCity(ctx, width, height, accent, time);
    if (motif === "city-swing") {
      const swing = Math.sin(reducedPhase);
      const x = width * (0.5 + swing * 0.29);
      const y = height * (0.37 - Math.cos(reducedPhase) * 0.15);
      const anchorX = swing >= 0 ? width * 0.82 : width * 0.18;
      const anchorY = height * 0.13;
      ctx.save();
      ctx.strokeStyle = rgba(highlight, 0.76);
      ctx.lineWidth = Math.max(1.4, width / 1100);
      ctx.beginPath();
      ctx.moveTo(anchorX, anchorY);
      ctx.quadraticCurveTo((anchorX + x) * 0.5, anchorY + height * 0.04, x, y - 18);
      ctx.stroke();
      ctx.restore();
      drawMiniFigure(ctx, x, y, Math.max(0.8, Math.min(1.35, width / 1200)), reducedPhase, highlight, true);
    } else {
      // An original, abstract flying-hero silhouette; no movie character likeness.
      const x = width * (0.5 + Math.sin(reducedPhase) * 0.22);
      const y = height * (0.38 - Math.sin(reducedPhase * 2) * 0.075);
      drawMiniFigure(ctx, x, y, Math.max(0.95, Math.min(1.5, width / 1050)), reducedPhase + 1.1, highlight, true);
      ctx.strokeStyle = rgba(accent, 0.55);
      ctx.lineWidth = Math.max(2, width / 650);
      ctx.beginPath();
      ctx.arc(x, y, Math.min(width, height) * 0.12, reducedPhase, reducedPhase + Math.PI * 1.25);
      ctx.stroke();
    }
    return;
  }

  if (motif === "stage-pulse") {
    const stageY = height * 0.8;
    const bars = Math.max(28, Math.min(72, Math.floor(width / 25)));
    for (let index = 0; index < bars; index++) {
      const x = (index / (bars - 1)) * width;
      const pulse = Math.abs(Math.sin(index * 0.31 + reducedPhase * 1.8));
      const barHeight = height * (0.035 + pulse * (0.065 + 0.06 * Math.abs(Math.sin(reducedPhase))));
      ctx.fillStyle = rgba(index % 3 === 0 ? highlight : accent, 0.17 + pulse * 0.2);
      ctx.fillRect(x, stageY - barHeight, Math.max(2, width / bars * 0.36), barHeight);
    }
    const dancerY = height * (0.69 + Math.sin(reducedPhase * 2) * 0.018);
    drawMiniFigure(ctx, width * 0.5, dancerY, Math.max(1, Math.min(1.65, width / 900)), reducedPhase * 1.8, highlight, false);
    const floorGlow = ctx.createLinearGradient(0, stageY, 0, height);
    floorGlow.addColorStop(0, rgba(accent, 0.12));
    floorGlow.addColorStop(1, rgba(accent, 0));
    ctx.fillStyle = floorGlow;
    ctx.fillRect(0, stageY, width, height - stageY);
    return;
  }

  // A non-literal dreamscape for tracks without a clear visual theme.
  const cx = width * (0.5 + Math.sin(reducedPhase) * 0.035);
  const cy = height * 0.49;
  const radius = Math.min(width, height) * 0.18;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(reducedPhase * 0.18);
  for (let ring = 0; ring < 4; ring++) {
    ctx.strokeStyle = rgba(ring % 2 ? accent : highlight, 0.2 - ring * 0.027);
    ctx.lineWidth = Math.max(1, width / 1500);
    ctx.beginPath();
    ctx.ellipse(0, 0, radius * (1 + ring * 0.26), radius * (0.28 + ring * 0.06), ring * 0.48, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let particle = 0; particle < 28; particle++) {
    const angle = (particle / 28) * Math.PI * 2 + reducedPhase * (particle % 2 ? 0.18 : -0.14);
    const distance = radius * (0.85 + (particle % 5) * 0.17);
    ctx.fillStyle = rgba(particle % 3 ? accent : highlight, 0.3 + (particle % 4) * 0.1);
    ctx.beginPath();
    ctx.arc(Math.cos(angle) * distance, Math.sin(angle) * distance * 0.48, 2 + (particle % 3), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function AtmosCanvasWallpaper({
  title,
  artist,
  album,
  artworkDataUrl,
  reducedMotion,
  suspended = false,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [palette, setPalette] = useState<string[]>([]);
  const motif = inferLivingClockMotif(title ?? "", artist ?? "", album ?? "");

  useEffect(() => {
    let cancelled = false;
    if (!artworkDataUrl) {
      const id = window.setTimeout(() => setPalette([]), 0);
      return () => {
        cancelled = true;
        window.clearTimeout(id);
      };
    }
    void extractPaletteFromDataUrl(artworkDataUrl).then((colors) => {
      if (!cancelled) setPalette(colors);
    });
    return () => {
      cancelled = true;
    };
  }, [artworkDataUrl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d", { alpha: true });
    if (!canvas || !ctx) return;

    let disposed = false;
    let raf = 0;
    let width = 1;
    let height = 1;
    const accent = parseHex(palette[0], [124, 92, 255]);
    const highlight = parseHex(palette[1], [222, 214, 255]);

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width || window.innerWidth);
      height = Math.max(1, rect.height || window.innerHeight);
      const maxEdgeDpr = 3840 / Math.max(width, height);
      const dpr = Math.min(window.devicePixelRatio || 1, 2, maxEdgeDpr);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
    observer?.observe(canvas);
    window.addEventListener("resize", resize);

    const start = performance.now();
    const render = (now: number) => {
      if (disposed) return;
      drawFrame(ctx, width, height, motif, accent, highlight, reducedMotion ? 0 : now - start);
      if (!reducedMotion && !suspended) raf = requestAnimationFrame(render);
    };
    const startId = window.setTimeout(() => render(performance.now()), 0);

    return () => {
      disposed = true;
      window.clearTimeout(startId);
      cancelAnimationFrame(raf);
      observer?.disconnect();
      window.removeEventListener("resize", resize);
    };
  }, [motif, palette, reducedMotion, suspended]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[5] h-full w-full"
    />
  );
}
