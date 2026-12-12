import { CoverArtWallpaperEffect } from "@/features/wallpaper/CoverArtWallpaperEffect";
import type { AppSettings } from "@/types/contracts";

interface DesktopWallpaperBackgroundProps {
  imageUrl: string;
  settings: AppSettings;
  suspended?: boolean;
}

/**
 * Desktop wallpaper selections are their own image source. Keep the 4K
 * selection mounted while changing its visual treatment; the media artwork
 * source is only used by the non-desktop Wall Mode.
 */
export function DesktopWallpaperBackground({
  imageUrl,
  settings,
  suspended = false,
}: DesktopWallpaperBackgroundProps) {
  const styleMode = settings.wallpaperCoverStyle ?? "none";
  const canApplyImageEffect = styleMode !== "none" && styleMode !== "motion-video";

  if (!canApplyImageEffect) {
    return (
      <img
        data-desktop-wallpaper="true"
        data-wallpaper-style={styleMode}
        src={imageUrl}
        alt=""
        draggable={false}
        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
      />
    );
  }

  return (
    <CoverArtWallpaperEffect
      artworkDataUrl={imageUrl}
      styleMode={styleMode}
      reducedMotion={settings.reducedMotion}
      suspended={suspended}
      motionBlurEnabled={settings.motionBlurEnabled}
      motionBlurIntensity={settings.motionBlurIntensity}
      qualityProfile={settings.qualityProfile}
      depthEnabled={settings.wallpaperDepthEnabled}
      motionDirection={settings.wallpaperMotionDirection}
      accentColor={settings.wallpaperAccentColor}
      aliveSourceMode={settings.aliveMotionSource ?? "auto"}
      aliveIntensity={settings.aliveMotionIntensity ?? 0.75}
      aliveSpeed={settings.aliveMotionSpeed ?? 0.85}
      aliveCustomVideoUrl={settings.aliveCustomVideoUrl ?? ""}
      oilPaintIntensity={settings.oilPaintIntensity ?? 0.78}
      oilPaintScale={settings.oilPaintScale ?? 1}
      retroDistortionIntensity={settings.retroDistortionIntensity}
      retroContourDensity={settings.retroContourDensity}
      retroLiquidSpeed={settings.retroLiquidSpeed}
      retroHighlightIntensity={settings.retroHighlightIntensity}
      retroColorIntensity={settings.retroColorIntensity}
      retroBackgroundDarkness={settings.retroBackgroundDarkness}
      retroGrainIntensity={settings.retroGrainIntensity}
      retroMotionIntensity={settings.retroMotionIntensity}
    />
  );
}
