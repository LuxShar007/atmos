import { useCallback, useEffect, useRef, useState } from "react";
import {
  createYouTubeLoopEmbedUrl,
  getWallpaperVideoLoopBounds,
  getYouTubeVideoId,
  isSupportedWallpaperVideoUrl,
  type WallpaperVideoLoopSeconds,
} from "./wallpaperVideo";

interface WallpaperVideoBackgroundProps {
  src?: string;
  poster?: string | null;
  startSeconds?: number;
  loopSeconds?: WallpaperVideoLoopSeconds;
  suspended?: boolean;
  reducedMotion?: boolean;
}

export function WallpaperVideoBackground({
  src = "",
  poster = null,
  startSeconds = 0,
  loopSeconds = 10,
  suspended = false,
  reducedMotion = false,
}: WallpaperVideoBackgroundProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const failed = failedSource === src;
  const youtubeId = getYouTubeVideoId(src);
  const supported = isSupportedWallpaperVideoUrl(src);

  const syncPlayback = useCallback(async () => {
    const video = videoRef.current;
    if (!video || !supported || failed) return;
    if (suspended || reducedMotion || document.visibilityState === "hidden") {
      video.pause();
      return;
    }

    try {
      await video.play();
    } catch {
      // Muted autoplay may be blocked by OS/browser policy; poster remains visible.
    }
  }, [failed, supported, suspended, reducedMotion]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !supported || failed) return;
    if (suspended || reducedMotion || document.visibilityState === "hidden") {
      video.pause();
      return;
    }
    void syncPlayback();
  }, [src, supported, failed, suspended, reducedMotion, syncPlayback]);

  useEffect(() => {
    const onVisibilityChange = () => void syncPlayback();
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [syncPlayback]);

  const seekToSegmentStart = () => {
    const video = videoRef.current;
    if (!video || !Number.isFinite(video.duration) || video.duration <= 0) return;
    const bounds = getWallpaperVideoLoopBounds(video.duration, startSeconds, loopSeconds);
    if (Math.abs(video.currentTime - bounds.startSeconds) > 0.2) {
      video.currentTime = bounds.startSeconds;
    }
    void syncPlayback();
  };

  const loopSegment = () => {
    const video = videoRef.current;
    if (!video || !Number.isFinite(video.duration) || video.duration <= 0) return;
    const bounds = getWallpaperVideoLoopBounds(video.duration, startSeconds, loopSeconds);
    if (video.currentTime >= bounds.endSeconds - 0.08) {
      video.currentTime = bounds.startSeconds;
      if (!suspended) void syncPlayback();
    }
  };

  if (youtubeId && supported && !failed) {
    const embedUrl = createYouTubeLoopEmbedUrl(youtubeId, startSeconds, loopSeconds);
    if (suspended || reducedMotion) {
      return (
        <div className="pointer-events-none absolute inset-0 z-[1] overflow-hidden bg-[#09090b]">
          {poster && <img src={poster} alt="" className="absolute inset-0 h-full w-full object-cover" />}
          <div className="absolute inset-0 bg-black/25" />
        </div>
      );
    }
    return (
      <div className="absolute inset-0 z-[1] overflow-hidden bg-black">
        {poster && (
          <img
            src={poster}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
          />
        )}
        <iframe
          title="Atmos official music video"
          src={embedUrl}
          className="absolute inset-0 h-full w-full border-0"
          allow="autoplay; encrypted-media; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      </div>
    );
  }

  if (!supported || failed) {
    return (
      <div className="pointer-events-none absolute inset-0 z-[1] overflow-hidden bg-[#09090b]">
        {poster && (
          <img src={poster} alt="" className="absolute inset-0 h-full w-full object-cover opacity-75" />
        )}
        <div className="absolute inset-0 bg-black/35" />
        {!poster && (
          <div className="absolute inset-0 flex items-center justify-center text-center text-sm text-white/55">
            Add a direct HTTPS video file or official YouTube URL in Widgets → Desktop Wallpaper
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="pointer-events-none absolute inset-0 z-[1] overflow-hidden bg-[#09090b]">
      {poster && <img src={poster} alt="" className="absolute inset-0 h-full w-full object-cover" />}
      <video
        ref={videoRef}
        src={src}
        poster={poster ?? undefined}
        autoPlay={!suspended && !reducedMotion}
        muted
        playsInline
        preload="auto"
        onLoadedMetadata={seekToSegmentStart}
        onCanPlay={() => void syncPlayback()}
        onTimeUpdate={loopSegment}
        onError={() => setFailedSource(src)}
        className="absolute inset-0 h-full w-full object-cover"
      />
      <div className="absolute inset-0 bg-black/10" />
    </div>
  );
}
