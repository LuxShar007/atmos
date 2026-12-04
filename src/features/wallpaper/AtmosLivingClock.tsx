import { useEffect, useRef, useState } from "react";
import { getLatestAudioFeatures } from "@/lib/audioFeatureBus";
import { extractPaletteFromDataUrl } from "@/lib/colorExtractor";

export type LivingClockMotif = "city-swing" | "heroic-skyline" | "stage-pulse" | "dreamscape";

export function inferLivingClockMotif(title = "", artist = "", album = ""): LivingClockMotif {
  const metadata = (title + " " + artist + " " + album).toLocaleLowerCase();
  if (/(spider|swing|web|manhattan|city lights|skyline)/.test(metadata)) return "city-swing";
  if (/(avenger|superhero|hero|comic|marvel|dc comics|cinematic|soundtrack|motion picture)/.test(metadata)) return "heroic-skyline";
  if (/(the weeknd|hip.?hop|rap|dance|club|disco|funk|live performance)/.test(metadata)) return "stage-pulse";
  return "dreamscape";
}

type RGB = [number, number, number];
const parseHex = (hex: string | undefined, fallback: RGB): RGB => {
  if (!hex) return fallback;
  const clean = hex.replace("#", "").trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return fallback;
  const n = Number.parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const rgba = (c: RGB, a: number) => "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + Math.max(0, Math.min(1, a)).toFixed(3) + ")";

function drawFigure(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, sway: number, color: RGB) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(sway);
  ctx.strokeStyle = rgba(color, 0.94); ctx.fillStyle = rgba(color, 0.92);
  ctx.lineWidth = Math.max(2, 3 * scale); ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.beginPath(); ctx.arc(0, -18 * scale, 5 * scale, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, -12 * scale); ctx.lineTo(1 * scale, 8 * scale);
  ctx.lineTo(-8 * scale, 20 * scale); ctx.moveTo(1 * scale, 8 * scale); ctx.lineTo(11 * scale, 19 * scale);
  ctx.moveTo(0, -6 * scale); ctx.lineTo(-15 * scale, -14 * scale);
  ctx.moveTo(0, -6 * scale); ctx.lineTo(17 * scale, -16 * scale); ctx.stroke();
  ctx.restore();
}

function drawCity(ctx: CanvasRenderingContext2D, w: number, h: number, accent: RGB, glow: RGB, time: number) {
  const horizon = h * 0.9; const step = Math.max(22, w / 34);
  ctx.fillStyle = "rgba(4,6,15,0.48)"; ctx.beginPath(); ctx.moveTo(0, horizon);
  for (let x = 0; x <= w + step; x += step) {
    const seed = Math.sin(x * 0.021 + 2.7) * 0.5 + Math.cos(x * 0.009) * 0.5;
    const bh = h * (0.08 + (seed + 1) * 0.085);
    ctx.lineTo(x, horizon - bh); ctx.lineTo(x + step * 0.78, horizon - bh); ctx.lineTo(x + step * 0.78, horizon);
  }
  ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fill();
  for (let x = 8; x < w; x += step) {
    const bh = h * (0.08 + Math.abs(Math.sin(x * 0.031 + 0.7)) * 0.16);
    for (let row = 0; row < Math.floor(bh / 17); row++) {
      ctx.fillStyle = rgba(row % 2 ? accent : glow, 0.4 + 0.2 * Math.sin(time * 0.001 + x * 0.02 + row));
      ctx.fillRect(x + 6, horizon - 9 - row * 15, 3, 5);
    }
  }
}

function drawFrame(ctx: CanvasRenderingContext2D, w: number, h: number, motif: LivingClockMotif, accent: RGB, glow: RGB, t: number, bass: number, mid: number) {
  ctx.clearRect(0, 0, w, h);
  if (motif === "city-swing" || motif === "heroic-skyline") {
    drawCity(ctx, w, h, accent, glow, t);
    const p = 0.5 + 0.5 * Math.sin(t * 0.00022);
    const x = w * (0.18 + p * 0.64); const y = h * (0.22 + Math.sin(p * Math.PI) * 0.2);
    const anchorX = p < 0.5 ? w * 0.18 : w * 0.82;
    ctx.strokeStyle = rgba(glow, 0.55); ctx.lineWidth = 1.35;
    ctx.beginPath(); ctx.moveTo(anchorX, h * 0.12); ctx.quadraticCurveTo(x, y - h * 0.08, x, y - 18); ctx.stroke();
    if (motif === "city-swing") drawFigure(ctx, x, y, Math.max(0.72, Math.min(1.05, w / 1500)), Math.sin(p * Math.PI * 2) * 0.32, glow);
    else {
      ctx.save(); ctx.translate(w * 0.5, h * 0.48); ctx.rotate(t * 0.00012);
      ctx.strokeStyle = rgba(glow, 0.55); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(0, 0, 62 + bass * 12, 28 + bass * 6, -0.38, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, 0, 34, 76 + bass * 10, 0.42, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
    return;
  }
  if (motif === "stage-pulse") {
    const base = h * 0.88; const bars = Math.max(36, Math.min(96, Math.floor(w / 18)));
    for (let i = 0; i < bars; i++) {
      const x = i / Math.max(1, bars - 1) * w; const wave = Math.abs(Math.sin(i * 0.31 + t * 0.0022));
      const height = 7 + wave * (h * 0.1 + bass * h * 0.12);
      ctx.fillStyle = rgba(i % 3 ? accent : glow, 0.15 + wave * 0.23);
      ctx.fillRect(x, base - height, Math.max(2, w / bars * 0.28), height);
    }
    drawFigure(ctx, w * 0.5, h * 0.68 + Math.sin(t * 0.004) * (4 + bass * 8), Math.max(0.9, Math.min(1.3, w / 1200)), Math.sin(t * 0.0032) * 0.4, glow);
    return;
  }
  const cx = w * 0.5, cy = h * 0.54, r = Math.min(w, h) * (0.13 + bass * 0.012);
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(t * 0.00008);
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = rgba(i % 2 ? glow : accent, 0.18 + mid * 0.08); ctx.lineWidth = i ? 1.2 : 2;
    ctx.beginPath(); ctx.ellipse(0, 0, r * (1 + i * 0.34), r * (0.35 + i * 0.1), i * 0.72, 0, Math.PI * 2); ctx.stroke();
  }
  for (let i = 0; i < 18; i++) {
    const a = i / 18 * Math.PI * 2 + t * 0.00018 * (i % 2 ? -1 : 1);
    ctx.fillStyle = rgba(i % 3 ? accent : glow, 0.35 + bass * 0.12);
    ctx.beginPath(); ctx.arc(Math.cos(a) * r * 1.3, Math.sin(a) * r * 0.55, 2.2 + (i % 3), 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

interface Props {
  title?: string | null; artist?: string | null; album?: string | null;
  artworkDataUrl?: string | null; accentHex?: string; highlightHex?: string;
  reducedMotion: boolean; suspended?: boolean;
}

export function AtmosLivingClock({ title, artist, album, artworkDataUrl, accentHex, highlightHex, reducedMotion, suspended = false }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [palette, setPalette] = useState<string[]>([]);
  const motif = inferLivingClockMotif(title ?? "", artist ?? "", album ?? "");

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);
  useEffect(() => {
    let cancelled = false;
    if (!artworkDataUrl) {
      const resetId = window.setTimeout(() => setPalette([]), 0);
      return () => {
        cancelled = true;
        window.clearTimeout(resetId);
      };
    }
    void extractPaletteFromDataUrl(artworkDataUrl).then((colors) => {
      if (!cancelled) setPalette(colors);
    });
    return () => { cancelled = true; };
  }, [artworkDataUrl]);

  useEffect(() => {
    const canvas = canvasRef.current; const ctx = canvas?.getContext("2d", { alpha: true });
    if (!canvas || !ctx) return;
    let disposed = false; let raf = 0; let w = 1; let h = 1;
    const accent = parseHex(palette[0] ?? accentHex, [124, 92, 255]);
    const glow = parseHex(palette[1] ?? highlightHex, [220, 210, 255]);
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = Math.max(1, window.innerWidth); h = Math.max(1, window.innerHeight);
      canvas.width = Math.max(1, Math.floor(w * dpr)); canvas.height = Math.max(1, Math.floor(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize(); window.addEventListener("resize", resize);
    const render = (time: number) => {
      if (disposed) return;
      const audio = getLatestAudioFeatures();
      drawFrame(ctx, w, h, motif, accent, glow, time, audio?.bass ?? 0, audio?.mid ?? 0);
      if (!reducedMotion && !suspended) raf = requestAnimationFrame(render);
    };
    const start = window.setTimeout(() => render(performance.now()), 0);
    return () => { disposed = true; window.clearTimeout(start); cancelAnimationFrame(raf); window.removeEventListener("resize", resize); };
  }, [motif, palette, accentHex, highlightHex, reducedMotion, suspended]);

  const hh = String(now.getHours()).padStart(2, "0"), mm = String(now.getMinutes()).padStart(2, "0");
  return (
    <div className="pointer-events-none absolute inset-0 z-[12] overflow-hidden">
      <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 h-full w-full" />
      <time dateTime={now.toISOString()} className="absolute bottom-[6.5%] right-[6.5%] font-sans text-[clamp(36px,5.7vw,80px)] font-extralight leading-none tracking-[-0.055em] tabular-nums text-white drop-shadow-[0_5px_25px_rgba(0,0,0,0.55)]">{hh}:{mm}</time>
    </div>
  );
}
