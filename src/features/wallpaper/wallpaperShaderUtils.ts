import type { WallpaperCoverStyle } from "@/types/contracts";

export function getWallpaperFrameInterval(targetFps: number): number {
  const safeFps = Number.isFinite(targetFps) && targetFps > 0 ? targetFps : 60;
  return 1000 / Math.min(240, Math.max(30, safeFps));
}

export function wallpaperStyleToShaderMode(mode: WallpaperCoverStyle): number {
  switch (mode) {
    case "default-cover":
      return 0;
    case "moving-cover":
      return 1;
    case "animated-cover":
      return 2;
    case "oil-paint":
      return 3;
    case "crumpled-paper":
      return 4;
    case "canvas":
      return 5;
    default:
      return 0;
  }
}

export function getWallpaperCanvasSize(
  cssWidth: number,
  cssHeight: number,
  deviceDpr: number,
  maximumEdge = 1920,
): { width: number; height: number; dpr: number } {
  const width = Number.isFinite(cssWidth) && cssWidth > 0 ? cssWidth : 1;
  const height = Number.isFinite(cssHeight) && cssHeight > 0 ? cssHeight : 1;
  const safeDpr = Number.isFinite(deviceDpr) && deviceDpr > 0 ? deviceDpr : 1;
  const safeMaximumEdge = Number.isFinite(maximumEdge) && maximumEdge > 0 ? maximumEdge : 1920;
  const pixelBudgetDpr = safeMaximumEdge / Math.max(width, height);
  const dpr = Math.min(safeDpr, 2, pixelBudgetDpr);

  return {
    width: Math.max(1, Math.floor(width * dpr)),
    height: Math.max(1, Math.floor(height * dpr)),
    dpr,
  };
}
