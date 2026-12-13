import { useEffect, useRef } from "react";
import { getLatestAudioFeatures } from "@/lib/audioFeatureBus";
import { getAliveRenderLimits } from "@/lib/aliveMotion";
import { getRenderSurfaceSize } from "@/lib/coverArtSizing";
import type { QualityProfile } from "@/types/contracts";

interface AsciiCoverArtEffectProps {
  artworkDataUrl: string | null;
  reducedMotion?: boolean;
  suspended?: boolean;
  qualityProfile?: QualityProfile;
  targetFps?: number;
  accentColor?: string;
}

const DENSITY_RAMP = " .,:-~=+*#%@";

function parseHexColor(hex: string): [number, number, number] {
  const clean = hex.trim().replace(/^#/, "");
  if (!/^[\da-fA-F]{6}$/.test(clean)) return [232, 142, 170];
  const value = Number.parseInt(clean, 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

/**
 * Converts the active album artwork into a live ASCII character field.
 * Image sampling is downscaled to the glyph grid before the text pass, so
 * the renderer never reads back full-resolution album artwork each frame.
 */
export function AsciiCoverArtEffect({
  artworkDataUrl,
  reducedMotion = false,
  suspended = false,
  qualityProfile = "auto",
  targetFps = 60,
  accentColor = "#E88EAA",
}: AsciiCoverArtEffectProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const display = canvas?.getContext("2d", { alpha: false });
    if (!canvas || !display || !artworkDataUrl) return;

    const source = new Image();
    source.decoding = "async";
    let disposed = false;
    let ready = false;
    let rafId = 0;
    let lastFrameMs = 0;
    let sampleCanvas: HTMLCanvasElement | null = null;
    let sampleContext: CanvasRenderingContext2D | null = null;
    let columns = 0;
    let rows = 0;
    let cellWidth = 0;
    let cellHeight = 0;
    let width = 0;
    let height = 0;
    const [accentR, accentG, accentB] = parseHexColor(accentColor);
    const limits = getAliveRenderLimits(qualityProfile, targetFps);

    const resize = () => {
      if (disposed) return;
      const parent = canvas.parentElement;
      const cssWidth = parent?.clientWidth || window.innerWidth || 1280;
      const cssHeight = parent?.clientHeight || window.innerHeight || 720;
      const renderSize = getRenderSurfaceSize(
        cssWidth,
        cssHeight,
        Math.min(window.devicePixelRatio || 1, 2),
        limits.maxWidth,
        limits.maxHeight,
      );
      width = renderSize.width;
      height = renderSize.height;
      canvas.width = width;
      canvas.height = height;

      // Monospace glyphs are taller than they are wide. The 0.52 correction
      // keeps the original cover proportions from becoming vertically stretched.
      columns = Math.max(72, Math.min(132, Math.round(width / 11)));
      rows = Math.max(28, Math.round(columns * (height / Math.max(1, width)) * 0.52));
      cellWidth = width / columns;
      cellHeight = height / rows;

      sampleCanvas = document.createElement("canvas");
      sampleCanvas.width = columns;
      sampleCanvas.height = rows;
      sampleContext = sampleCanvas.getContext("2d", { willReadFrequently: true });
      if (ready) {
        cancelAnimationFrame(rafId);
        draw(performance.now(), true);
      }
    };

    const draw = (nowMs: number, force = false) => {
      if (disposed || !ready || !sampleCanvas || !sampleContext) return;
      // Character rasterization is CPU-bound; cap this one Canvas2D effect at
      // 60 Hz so it cannot starve the rest of the 120/144 Hz desktop UI.
      const minFrameMs = 1000 / Math.min(60, limits.targetFps);
      if (!force && lastFrameMs > 0 && nowMs - lastFrameMs < minFrameMs) {
        if (!reducedMotion && !suspended) rafId = requestAnimationFrame(draw);
        return;
      }
      lastFrameMs = nowMs;

      const time = reducedMotion ? 0 : nowMs / 1000;
      const audio = reducedMotion || suspended ? null : getLatestAudioFeatures();
      const bass = audio?.bass ?? 0;
      const driftX = Math.sin(time * 0.31) * 0.004 + bass * 0.003;
      const driftY = Math.cos(time * 0.24) * 0.003;
      // The glyph grid is intentionally shorter than a pixel grid. Monospace
      // glyphs are roughly half as wide as they are tall, so sampling directly
      // into this grid compensates for that character-cell aspect ratio.
      const zoom = 1.012 + bass * 0.012;
      const drawWidth = columns * zoom;
      const drawHeight = rows * zoom;

      sampleContext.fillStyle = "#08070d";
      sampleContext.fillRect(0, 0, columns, rows);
      sampleContext.drawImage(
        source,
        (columns - drawWidth) * 0.5 - driftX * columns,
        (rows - drawHeight) * 0.5 - driftY * rows,
        drawWidth,
        drawHeight,
      );

      const frame = sampleContext.getImageData(0, 0, columns, rows);
      const pixels = frame.data;
      display.fillStyle = "#08070d";
      display.fillRect(0, 0, width, height);
      display.textAlign = "center";
      display.textBaseline = "middle";
      display.font = `${Math.max(7, cellHeight * 1.06)}px "Cascadia Mono", Consolas, "SFMono-Regular", monospace`;

      for (let y = 0; y < rows; y += 1) {
        for (let x = 0; x < columns; x += 1) {
          const offset = (y * columns + x) * 4;
          const r = pixels[offset] ?? 0;
          const g = pixels[offset + 1] ?? 0;
          const b = pixels[offset + 2] ?? 0;
          const luminance = clamp01((0.2126 * r + 0.7152 * g + 0.0722 * b) / 255);
          const wave = reducedMotion ? 0 : Math.sin(time * 1.6 + x * 0.065 + y * 0.035) * 0.055;
          const audioLift = Math.min(0.16, bass * 0.16) * (0.35 + luminance * 0.65);
          const mapped = clamp01(luminance + wave + audioLift);
          const glyphIndex = Math.min(
            DENSITY_RAMP.length - 1,
            Math.round(mapped * (DENSITY_RAMP.length - 1)),
          );
          const glyph = DENSITY_RAMP[glyphIndex] ?? " ";
          if (glyph === " ") continue;

          const tint = clamp01(0.16 + luminance * 0.28 + bass * 0.08);
          const colorR = Math.round(r * (1 - tint) + accentR * tint);
          const colorG = Math.round(g * (1 - tint) + accentG * tint);
          const colorB = Math.round(b * (1 - tint) + accentB * tint);
          const brightness = 0.58 + mapped * 0.52;
          display.fillStyle = `rgb(${Math.min(255, Math.round(colorR * brightness))} ${Math.min(255, Math.round(colorG * brightness))} ${Math.min(255, Math.round(colorB * brightness))})`;
          display.fillText(glyph, (x + 0.5) * cellWidth, (y + 0.52) * cellHeight, cellWidth * 1.25);
        }
      }

      if (!reducedMotion && !suspended) {
        rafId = requestAnimationFrame(draw);
      }
    };

    source.onload = () => {
      if (disposed) return;
      ready = true;
      resize();
      draw(performance.now(), true);
    };
    source.onerror = () => {
      if (disposed) return;
      display.fillStyle = "#08070d";
      display.fillRect(0, 0, canvas.width, canvas.height);
      display.fillStyle = "rgba(232,142,170,.7)";
      display.textAlign = "center";
      display.textBaseline = "middle";
      display.font = "14px monospace";
      display.fillText("ASCII ART UNAVAILABLE", canvas.width / 2, canvas.height / 2);
    };
    source.src = artworkDataUrl;

    const resizeObserver =
      typeof ResizeObserver !== "undefined" && canvas.parentElement
        ? new ResizeObserver(resize)
        : null;
    if (canvas.parentElement) resizeObserver?.observe(canvas.parentElement);
    window.addEventListener("resize", resize);

    return () => {
      disposed = true;
      source.onload = null;
      source.onerror = null;
      cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      window.removeEventListener("resize", resize);
      sampleCanvas = null;
      sampleContext = null;
    };
  }, [artworkDataUrl, reducedMotion, suspended, qualityProfile, targetFps, accentColor]);

  return (
    <canvas
      ref={canvasRef}
      data-cover-style="ascii"
      data-renderer="downsampled-canvas-ascii"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[1] h-full w-full"
    />
  );
}
