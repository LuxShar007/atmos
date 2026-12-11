import { useEffect, useMemo, useRef, useState } from "react";
import {
  computeAdaptiveVideoLayout,
  resolveMotionVideoAsset,
} from "@/lib/motionVideoResolver";
import type {
  MediaState,
  MotionVideoLayoutMode,
  QualityProfile,
} from "@/types/contracts";

interface MotionVideoBackgroundProps {
  media: MediaState;
  customVideoUrl?: string;
  legacyVideoUrl?: string;
  layoutMode?: MotionVideoLayoutMode;
  blurPx?: number;
  foregroundScale?: number;
  brightness?: number;
  saturation?: number;
  colorMatch?: number;
  accentColor?: string;
  qualityProfile?: QualityProfile;
  reducedMotion?: boolean;
  suspended?: boolean;
  showStatus?: boolean;
}

export function MotionVideoBackground({
  media,
  customVideoUrl,
  legacyVideoUrl,
  layoutMode = "auto",
  blurPx = 18,
  foregroundScale = 0.84,
  brightness = 0.72,
  saturation = 1.12,
  colorMatch = 0.35,
  accentColor = "#A56BFF",
  qualityProfile = "balanced",
  reducedMotion = false,
  suspended = false,
  showStatus = false,
}: MotionVideoBackgroundProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const bgVideoRef = useRef<HTMLVideoElement | null>(null);
  const fgVideoRef = useRef<HTMLVideoElement | null>(null);

  const [videoDims, setVideoDims] = useState<{ w: number; h: number }>({ w: 1920, h: 1080 });
  const [viewportDims, setViewportDims] = useState<{ w: number; h: number }>({
    w: typeof window !== "undefined" ? window.innerWidth || 1920 : 1920,
    h: typeof window !== "undefined" ? window.innerHeight || 1080 : 1080,
  });
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const resolved = useMemo(
    () =>
      resolveMotionVideoAsset({
        media,
        customVideoUrl,
        legacyVideoUrl,
      }),
    [media, customVideoUrl, legacyVideoUrl],
  );

  const activeSrc = resolved.src && failedSrc !== resolved.src ? resolved.src : null;
  const statusMessage =
    resolved.kind === "unavailable"
      ? resolved.unavailableReason
      : resolved.src && failedSrc === resolved.src
        ? "This video source could not be loaded. Check the URL or choose another MP4/WebM file."
        : null;
  const isPlaying = media.activeSession?.playbackStatus !== "paused";
  const shouldPlay = !suspended && !reducedMotion && isPlaying;

  useEffect(() => {
    const updateSize = () => {
      const el = containerRef.current;
      setViewportDims({
        w: el?.clientWidth || window.innerWidth || 1920,
        h: el?.clientHeight || window.innerHeight || 1080,
      });
    };
    updateSize();
    window.addEventListener("resize", updateSize);
    return () => window.removeEventListener("resize", updateSize);
  }, []);

  // Synchronize play/pause state & release decoders cleanly on unmount or source change
  useEffect(() => {
    const bg = bgVideoRef.current;
    const fg = fgVideoRef.current;
    for (const v of [bg, fg]) {
      if (!v) continue;
      if (shouldPlay) {
        void Promise.resolve(v.play()).catch(() => {});
      } else if (typeof v.pause === "function") {
        v.pause();
      }
    }
  }, [shouldPlay, activeSrc]);

  useEffect(() => {
    const bg = bgVideoRef.current;
    const fg = fgVideoRef.current;
    return () => {
      for (const v of [bg, fg]) {
        if (!v) continue;
        v.pause();
        v.removeAttribute("src");
        v.load();
      }
    };
  }, [activeSrc]);

  const layout = useMemo(
    () =>
      computeAdaptiveVideoLayout({
        videoWidth: videoDims.w,
        videoHeight: videoDims.h,
        displayWidth: viewportDims.w,
        displayHeight: viewportDims.h,
        layoutMode,
        foregroundScale,
      }),
    [videoDims, viewportDims, layoutMode, foregroundScale],
  );

  // Keep the existing Atmos scene visible when a live-video source is missing or fails.
  // Never substitute the current track's album artwork as a wallpaper.
  if (!activeSrc || resolved.kind === "unavailable") {
    if (!showStatus || !statusMessage) return null;
    return (
      <div
        role="status"
        className="pointer-events-none absolute bottom-7 right-7 z-10 max-w-sm rounded-lg border border-white/10 bg-black/70 px-3.5 py-2.5 text-[10px] leading-relaxed text-white/70 shadow-xl"
      >
        {statusMessage}
      </div>
    );
  }

  if (resolved.kind === "youtube-muted-embed") {
    if (suspended) return null;
    return (
      <div ref={containerRef} className="pointer-events-none absolute inset-0 z-[1] overflow-hidden bg-[#09090B]">
        <iframe
          title="Atmos motion video background"
          src={activeSrc}
          className="h-full w-full scale-[1.06] border-0 opacity-85"
          allow="autoplay; encrypted-media; picture-in-picture"
          referrerPolicy="strict-origin-when-cross-origin"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/60 via-black/20 to-black/35" />
      </div>
    );
  }

  const effectiveBlurPx = qualityProfile === "power-saver" ? Math.min(8, blurPx) : blurPx;

  return (
    <div
      ref={containerRef}
      data-layout-strategy={layout.strategy}
      className="pointer-events-none absolute inset-0 z-[1] overflow-hidden bg-[#09090B]"
    >
      {/* Background layer (used for fullscreen-fill, dual-layer, and background-only) */}
      {layout.strategy !== "center-only" && (
        <video
          ref={bgVideoRef}
          key={`bg-${activeSrc}`}
          src={activeSrc}
          muted
          loop
          playsInline
          autoPlay={shouldPlay}
          onLoadedMetadata={(e) => {
            const v = e.currentTarget;
            if (v.videoWidth > 0 && v.videoHeight > 0) {
              setVideoDims({ w: v.videoWidth, h: v.videoHeight });
            }
          }}
          onError={() => setFailedSrc(activeSrc)}
          style={{
            filter:
              layout.strategy === "fullscreen-fill"
                ? `brightness(${Math.max(0.55, brightness)}) saturate(${saturation})`
                : `blur(${effectiveBlurPx}px) brightness(${brightness}) saturate(${saturation})`,
          }}
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ${
            layout.strategy === "fullscreen-fill" ? "" : "scale-110"
          }`}
        />
      )}

      {/* Artwork/accent colour grade tint */}
      {colorMatch > 0.02 && (
        <div
          aria-hidden="true"
          style={{
            backgroundColor: accentColor,
            opacity: colorMatch * 0.24,
            mixBlendMode: "soft-light",
          }}
          className="pointer-events-none absolute inset-0"
        />
      )}

      {/* Foreground sharp aspect-preserved layer for portrait/square/center modes */}
      {(layout.strategy === "dual-layer" || layout.strategy === "center-only") && (
        <div className="absolute inset-0 flex items-center justify-center p-6">
          <video
            ref={fgVideoRef}
            key={`fg-${activeSrc}`}
            src={activeSrc}
            muted
            loop
            playsInline
            autoPlay={shouldPlay}
            onError={() => setFailedSrc(activeSrc)}
            style={{
              transform: `scale(${layout.foregroundScale})`,
            }}
            className="max-h-full max-w-full rounded-2xl object-contain shadow-[0_24px_80px_rgba(0,0,0,0.65)] transition-transform duration-300"
          />
        </div>
      )}

      {/* Controlled contrast scrim so Atmos lyrics stay sharp over bright or dark scenes */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-black/15 to-black/30" />
    </div>
  );
}
