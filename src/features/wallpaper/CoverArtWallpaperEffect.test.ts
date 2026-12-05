import { describe, expect, it } from "vitest";
import type { WallpaperCoverStyle } from "@/types/contracts";
import {
  getWallpaperCanvasSize,
  getWallpaperFrameInterval,
  wallpaperStyleToShaderMode,
} from "./wallpaperShaderUtils";

describe("CoverArtWallpaperEffect", () => {
  it.each([
    ["default-cover", 0],
    ["moving-cover", 1],
    ["animated-cover", 2],
    ["oil-paint", 3],
    ["crumpled-paper", 4],
    ["canvas", 5],
  ] as const)("maps %s to its distinct shader mode", (style, expectedMode) => {
    expect(wallpaperStyleToShaderMode(style as WallpaperCoverStyle)).toBe(expectedMode);
  });

  it.each([[30, 1000 / 30], [60, 1000 / 60], [120, 1000 / 120], [144, 1000 / 144]])(
    "uses the configured %i FPS wallpaper frame cadence",
    (fps, expectedInterval) => {
      expect(getWallpaperFrameInterval(fps)).toBeCloseTo(expectedInterval);
    },
  );

  it("clamps invalid and out-of-range frame rates safely", () => {
    expect(getWallpaperFrameInterval(Number.NaN)).toBeCloseTo(1000 / 60);
    expect(getWallpaperFrameInterval(10)).toBeCloseTo(1000 / 30);
    expect(getWallpaperFrameInterval(360)).toBeCloseTo(1000 / 240);
  });

  it("keeps an exact 1920x1080 viewport at native scale without changing its ratio", () => {
    expect(getWallpaperCanvasSize(1920, 1080, 1)).toEqual({
      width: 1920,
      height: 1080,
      dpr: 1,
    });
  });

  it("keeps a 1080p backing store on a 2x-DPI 1920x1080 desktop", () => {
    expect(getWallpaperCanvasSize(1920, 1080, 2)).toEqual({
      width: 1920,
      height: 1080,
      dpr: 1,
    });
  });

  it("keeps 4K monitor wallpaper output at the default 1920x1080 render size", () => {
    expect(getWallpaperCanvasSize(3840, 2160, 2)).toEqual({
      width: 1920,
      height: 1080,
      dpr: 0.5,
    });
  });

  it("preserves ultrawide aspect ratio while keeping the 1920px long-edge budget", () => {
    const result = getWallpaperCanvasSize(3440, 1440, 2);
    expect(result.width).toBe(1920);
    expect(result.height).toBe(802);
    expect(result.dpr).toBeCloseTo(1920 / 3440);
  });

  it("uses safe fallback dimensions for invalid display metrics", () => {
    expect(getWallpaperCanvasSize(0, Number.NaN, Number.NaN)).toEqual({
      width: 1,
      height: 1,
      dpr: 1,
    });
  });
});
