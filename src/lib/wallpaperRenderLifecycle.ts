import type { WallpaperCoverStyle } from "@/types/contracts";

export interface WallpaperRenderLoopState {
  imageReady: boolean;
  crossfade: number;
  suspended: boolean;
  reducedMotion: boolean;
  staticOverride: boolean;
  styleMode: WallpaperCoverStyle;
  retroMotionIntensity: number;
  retroLiquidSpeed: number;
}

/**
 * Decides whether the wallpaper renderer needs another animation frame.
 * Image loading is event-driven (onload requests the first drawable frame),
 * and static/suspended/reduced-motion states must never spin a RAF loop.
 */
export function shouldContinueWallpaperRenderLoop(
  state: WallpaperRenderLoopState,
): boolean {
  if (
    !state.imageReady ||
    state.suspended ||
    state.reducedMotion ||
    state.staticOverride
  ) {
    return false;
  }

  if (state.crossfade < 1) {
    return true;
  }

  if (
    state.styleMode === "moving-cover" ||
    state.styleMode === "animated-cover"
  ) {
    return true;
  }

  return (
    state.styleMode === "retro" &&
    state.retroMotionIntensity > 0.01 &&
    state.retroLiquidSpeed > 0.01
  );
}
