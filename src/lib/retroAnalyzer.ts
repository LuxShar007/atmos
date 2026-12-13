export interface RetroArtworkAnalysis {
  meanLuma: number;
  edgeDensity: number;
  centerSubjectStrength: number;
  adaptiveWarpScale: number;
  adaptiveHighlightBoost: number;
  primaryRgb: [number, number, number];
  secondaryRgb: [number, number, number];
}

const DEFAULT_ANALYSIS: RetroArtworkAnalysis = {
  meanLuma: 0.42,
  edgeDensity: 0.25,
  centerSubjectStrength: 0.45,
  adaptiveWarpScale: 1.0,
  adaptiveHighlightBoost: 1.0,
  primaryRgb: [0.965, 0.955, 0.94], // Porcelain white
  secondaryRgb: [0.34, 0.33, 0.36], // Graphite gray
};

const analysisCache = new Map<string, RetroArtworkAnalysis>();

/**
 * Computes adaptive Retro distortion & highlight multipliers from sampled image metrics.
 * Pure, deterministic, and testable across portrait, bright, dark, abstract, landscape, and text artwork.
 */
export function computeAdaptiveRetroFactors(metrics: {
  meanLuma: number;
  edgeDensity: number;
  centerSubjectStrength: number;
  primaryRgb?: [number, number, number];
  secondaryRgb?: [number, number, number];
}): RetroArtworkAnalysis {
  const meanLuma = Math.max(0, Math.min(1, metrics.meanLuma));
  const edgeDensity = Math.max(0, Math.min(1, metrics.edgeDensity));
  const centerSubjectStrength = Math.max(0, Math.min(1, metrics.centerSubjectStrength));

  // Protect faces, subjects, and prominent text when center detail or edge density is high
  const subjectProtection = centerSubjectStrength * 0.42 + edgeDensity * 0.28;
  const adaptiveWarpScale = Math.max(0.38, Math.min(1.25, 1.15 - subjectProtection));

  // Boost iridescent highlights on very dark artwork; keep bright artwork grounded
  const adaptiveHighlightBoost =
    meanLuma < 0.28
      ? 1.22
      : meanLuma > 0.72
        ? 0.84
        : 1.0;

  return {
    meanLuma,
    edgeDensity,
    centerSubjectStrength,
    adaptiveWarpScale: Number(adaptiveWarpScale.toFixed(3)),
    adaptiveHighlightBoost: Number(adaptiveHighlightBoost.toFixed(3)),
    primaryRgb: metrics.primaryRgb ?? DEFAULT_ANALYSIS.primaryRgb,
    secondaryRgb: metrics.secondaryRgb ?? DEFAULT_ANALYSIS.secondaryRgb,
  };
}

/**
 * Analyzes raw RGBA pixel buffers (e.g. 64x64 offscreen downsample) for Retro adaptation.
 */
export function analyzeRgbaBufferForRetro(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): RetroArtworkAnalysis {
  if (width < 3 || height < 3 || data.length < width * height * 4) {
    return DEFAULT_ANALYSIS;
  }

  let lumaSum = 0;
  let saturationSum = 0;
  let edgeSum = 0;
  let centerEdgeSum = 0;
  let centerPixels = 0;
  let totalPixels = 0;

  let bestPrimaryScore = -1;
  let primaryRgb: [number, number, number] = DEFAULT_ANALYSIS.primaryRgb;
  let bestSecondaryScore = -1;
  let secondaryRgb: [number, number, number] = DEFAULT_ANALYSIS.secondaryRgb;

  const lumaAt = (x: number, y: number): number => {
    const idx = (y * width + x) * 4;
    return (
      (0.299 * data[idx]! + 0.587 * data[idx + 1]! + 0.114 * data[idx + 2]!) /
      255
    );
  };

  const xMin = Math.floor(width * 0.25);
  const xMax = Math.ceil(width * 0.75);
  const yMin = Math.floor(height * 0.2);
  const yMax = Math.ceil(height * 0.8);

  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const idx = (y * width + x) * 4;
      const r = data[idx]! / 255;
      const g = data[idx + 1]! / 255;
      const b = data[idx + 2]! / 255;
      const l = 0.299 * r + 0.587 * g + 0.114 * b;
      lumaSum += l;
      totalPixels += 1;

      const gx = Math.abs(lumaAt(x + 1, y) - lumaAt(x - 1, y));
      const gy = Math.abs(lumaAt(x, y + 1) - lumaAt(x, y - 1));
      const edge = Math.min(1, Math.hypot(gx, gy) * 2.2);
      edgeSum += edge;

      if (x >= xMin && x <= xMax && y >= yMin && y <= yMax) {
        centerEdgeSum += edge;
        centerPixels += 1;
      }

      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
      saturationSum += sat;
      const score = sat * (0.35 + l * 0.65);

      if (score > bestPrimaryScore) {
        bestPrimaryScore = score;
        primaryRgb = [r, g, b];
      } else if (
        score > bestSecondaryScore &&
        Math.abs(r - primaryRgb[0]) + Math.abs(g - primaryRgb[1]) + Math.abs(b - primaryRgb[2]) > 0.35
      ) {
        bestSecondaryScore = score;
        secondaryRgb = [r, g, b];
      }
    }
  }

  const meanLuma = totalPixels > 0 ? lumaSum / totalPixels : DEFAULT_ANALYSIS.meanLuma;
  const meanSaturation = totalPixels > 0 ? saturationSum / totalPixels : 0;
  const edgeDensity = totalPixels > 0 ? Math.min(1, (edgeSum / totalPixels) * 1.8) : 0.25;
  const centerSubjectStrength =
    centerPixels > 0 ? Math.min(1, (centerEdgeSum / centerPixels) * 2.1) : 0.45;

  // Near-monochrome cover art should read as an intentional black-and-white
  // Notorious treatment: white primary highlights and graphite secondary.
  // A colourful accent extracted from a noisy pixel is not a good substitute.
  if (meanSaturation < 0.12) {
    primaryRgb = [0.965, 0.955, 0.94];
    secondaryRgb = [0.34, 0.33, 0.36];
  }

  return computeAdaptiveRetroFactors({
    meanLuma,
    edgeDensity,
    centerSubjectStrength,
    primaryRgb,
    secondaryRgb,
  });
}

/**
 * Non-destructively analyzes a loaded HTMLImageElement on a 64x64 offscreen canvas
 * and caches the result per artwork URL so repeated frames cost 0ms.
 */
export function getOrAnalyzeImageForRetro(
  cacheKey: string,
  img: HTMLImageElement,
): RetroArtworkAnalysis {
  const cached = analysisCache.get(cacheKey);
  if (cached) return cached;

  if (typeof document === "undefined") {
    return DEFAULT_ANALYSIS;
  }

  try {
    const size = 64;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return DEFAULT_ANALYSIS;
    ctx.drawImage(img, 0, 0, size, size);
    const imgData = ctx.getImageData(0, 0, size, size);
    const result = analyzeRgbaBufferForRetro(imgData.data, size, size);
    if (analysisCache.size > 24) {
      const firstKey = analysisCache.keys().next().value;
      if (firstKey) analysisCache.delete(firstKey);
    }
    analysisCache.set(cacheKey, result);
    return result;
  } catch {
    return DEFAULT_ANALYSIS;
  }
}

export const RETRO_DEFAULTS = {
  retroDistortionIntensity: 0.72,
  retroContourDensity: 1.0,
  retroLiquidSpeed: 0.8,
  retroHighlightIntensity: 0.85,
  retroColorIntensity: 0.9,
  retroBackgroundDarkness: 0.78,
  retroGrainIntensity: 0.32,
  retroMotionIntensity: 0.75,
} as const;
