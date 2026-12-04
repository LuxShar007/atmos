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

  it("renders a 4K backing store from a 1080p logical display at 2x DPI", () => {
    expect(getWallpaperCanvasSize(1920, 1080, 2)).toEqual({
      width: 3840,
      height: 2160,
      dpr: 2,
    });
  });

  it("caps high-density 4K displays to a 3840px maximum backing-store edge", () => {
    expect(getWallpaperCanvasSize(3840, 2160, 2)).toEqual({
      width: 3840,
      height: 2160,
      dpr: 1,
    });
  });

  it("preserves aspect ratio and caps ultrawide output without stretching", () => {
    const result = getWallpaperCanvasSize(3440, 1440, 2);
    expect(result.width).toBe(3840);
    expect(result.height).toBe(1607);
    expect(result.dpr).toBeCloseTo(3840 / 3440);
  });

  it("uses safe fallback dimensions for invalid display metrics", () => {
    expect(getWallpaperCanvasSize(0, Number.NaN, Number.NaN)).toEqual({
      width: 1,
      height: 1,
      dpr: 1,
    });
  });
});
