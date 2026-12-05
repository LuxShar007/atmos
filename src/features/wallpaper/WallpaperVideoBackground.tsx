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
          allow="autoplay; encrypted-media; picture-in-picture; web-share; fullscreen"
          loading="eager"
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
        <div className="absolute inset-0 flex items-center justify-center px-8 text-center">
          <div className="max-w-xl rounded-2xl border border-white/15 bg-black/55 px-6 py-5 text-white shadow-2xl backdrop-blur-xl">
            <div className="text-sm font-semibold">
              {!src.trim() ? "Video wallpaper needs a video source" : failed ? "This video could not be played" : "Unsupported video source"}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-white/70">
              {!src.trim()
                ? "Atmos receives the current track, playback state and album artwork from Spotify or Apple Music, but not their protected music-video stream. Add an official YouTube link or a direct HTTPS MP4/WebM file in Widgets → Desktop Wallpaper."
                : "Check that the link is publicly playable, uses HTTPS, and points to an official YouTube video or a direct MP4/WebM file."}
            </p>
          </div>
        </div>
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
