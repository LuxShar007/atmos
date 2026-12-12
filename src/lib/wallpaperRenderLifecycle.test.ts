import { describe, expect, it } from "vitest";
import { shouldContinueWallpaperRenderLoop } from "./wallpaperRenderLifecycle";

const movingState = {
  imageReady: true,
  crossfade: 1,
  suspended: false,
  reducedMotion: false,
  staticOverride: false,
  styleMode: "moving-cover" as const,
  retroMotionIntensity: 0.5,
  retroLiquidSpeed: 0.8,
};

describe("wallpaper render-loop lifecycle", () => {
  it("does not spin requestAnimationFrame while a wallpaper image is loading", () => {
    expect(
      shouldContinueWallpaperRenderLoop({
        ...movingState,
        imageReady: false,
      }),
    ).toBe(false);
  });

  it("keeps moving-cover and animated-cover scenes alive when active", () => {
    expect(shouldContinueWallpaperRenderLoop(movingState)).toBe(true);
    expect(
      shouldContinueWallpaperRenderLoop({
        ...movingState,
        styleMode: "animated-cover",
      }),
    ).toBe(true);
  });

  it("continues during an active crossfade", () => {
    expect(
      shouldContinueWallpaperRenderLoop({
        ...movingState,
        styleMode: "oil-paint",
        crossfade: 0.4,
      }),
    ).toBe(true);
  });

  it("keeps Retro animation alive only when both motion controls are active", () => {
    expect(
      shouldContinueWallpaperRenderLoop({
        ...movingState,
        styleMode: "retro",
      }),
    ).toBe(true);
    expect(
      shouldContinueWallpaperRenderLoop({
        ...movingState,
        styleMode: "retro",
        retroMotionIntensity: 0,
      }),
    ).toBe(false);
    expect(
      shouldContinueWallpaperRenderLoop({
        ...movingState,
        styleMode: "retro",
        retroLiquidSpeed: 0,
      }),
    ).toBe(false);
  });

  it.each([
    ["suspended", { suspended: true }],
    ["reduced motion", { reducedMotion: true }],
    ["static override", { staticOverride: true }],
  ])("stops the loop for %s", (_label, patch) => {
    expect(
      shouldContinueWallpaperRenderLoop({
        ...movingState,
        ...patch,
      }),
    ).toBe(false);
  });

  it("stops the loop after a crossfade is snapped for reduced motion", () => {
    expect(
      shouldContinueWallpaperRenderLoop({
        ...movingState,
        styleMode: "oil-paint",
        crossfade: 1,
        reducedMotion: true,
      }),
    ).toBe(false);
  });
});
