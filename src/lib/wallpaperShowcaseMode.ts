import type { WallpaperShowcaseMode } from "@/types/contracts";

/**
 * Only lyric and explicitly configured video showcases are supported in the
 * desktop stage. Legacy Cover Art / Vinyl values are normalized away so old
 * saved preferences cannot re-introduce an unprocessed album cover.
 */
export type EffectiveWallpaperShowcase = "none" | "lyrics" | "video";

export function resolveWallpaperShowcaseMode(
  storedMode: WallpaperShowcaseMode | null | undefined,
  lyricsEnabled: boolean,
): EffectiveWallpaperShowcase {
  if (storedMode === "lyrics" || storedMode === "video") return storedMode;
  return lyricsEnabled ? "lyrics" : "none";
}
