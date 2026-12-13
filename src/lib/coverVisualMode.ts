import type { WallpaperCoverStyle, WallpaperShowcaseMode } from "@/types/contracts";

export type CoverVisualMode =
  | "none"
  | "apple-motion"
  | "motion-video"
  | Exclude<WallpaperCoverStyle, "none" | "motion-video">;

export function resolveCoverVisualMode(args: {
  selectedStyle: WallpaperCoverStyle;
  showcaseMode: WallpaperShowcaseMode;
  appleMotionArtworkEnabled: boolean;
  isPlaying: boolean;
}): CoverVisualMode {
  const { selectedStyle, showcaseMode, appleMotionArtworkEnabled, isPlaying } = args;

  // An explicit Off selection is authoritative. Separate video showcase mode
  // remains independent, but album artwork must not reappear through Apple Motion.
  if (selectedStyle === "none") {
    return showcaseMode === "video" ? "motion-video" : "none";
  }

  if (
    selectedStyle === "animated-cover" &&
    appleMotionArtworkEnabled &&
    isPlaying
  ) {
    return "apple-motion";
  }

  if (selectedStyle === "motion-video" || showcaseMode === "video") {
    return "motion-video";
  }

  return selectedStyle;
}
