import { extractYouTubeVideoId } from "@/lib/youtube";
import { extractSpotifyTrackId } from "@/lib/spotify";
import type { MediaState, MotionVideoLayoutMode } from "@/types/contracts";

export type ResolvedVideoSourceKind =
  | "direct-video"
  | "youtube-muted-embed"
  | "unavailable";

export interface ResolvedMotionVideoAsset {
  kind: ResolvedVideoSourceKind;
  src: string | null;
  providerLabel: string;
  unavailableReason: string | null;
}

export interface AdaptiveVideoLayoutPlan {
  strategy: "fullscreen-fill" | "dual-layer" | "center-only" | "background-only";
  foregroundScale: number;
  lowResolution: boolean;
  aspectDelta: number;
}

const DIRECT_VIDEO_PATTERN = /\.(mp4|webm|mov|m4v|ogv)(\?.*)?$/i;

export function isDirectVideoUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (
    trimmed.startsWith("blob:") ||
    trimmed.startsWith("data:video/") ||
    trimmed.startsWith("asset:") ||
    trimmed.startsWith("http://asset.localhost") ||
    trimmed.startsWith("https://asset.localhost")
  ) {
    return true;
  }
  return DIRECT_VIDEO_PATTERN.test(trimmed);
}

/**
 * Provider-independent Motion Asset Resolver.
 * Priority:
 * 1. User-selected local/direct video URL
 * 2. Authorized provider motion/preview asset (`media.motionArtworkUrl`)
 * 3. YouTube muted embed URL (`wallpaperYoutubeVideoUrl`)
 * 4. Honest unavailable state (never scrapes Spotify Canvas or rips protected streams)
 */
export function resolveMotionVideoAsset(options: {
  media: MediaState;
  customVideoUrl?: string;
  legacyVideoUrl?: string;
}): ResolvedMotionVideoAsset {
  const custom = (options.customVideoUrl ?? "").trim();
  const legacy = (options.legacyVideoUrl ?? "").trim();

  if (isDirectVideoUrl(custom)) {
    return {
      kind: "direct-video",
      src: custom,
      providerLabel: custom.startsWith("blob:") ? "Local Video" : "Direct Video",
      unavailableReason: null,
    };
  }

  if (options.media.motionArtworkUrl && options.media.motionArtworkUrl.trim().length > 0) {
    return {
      kind: "direct-video",
      src: options.media.motionArtworkUrl.trim(),
      providerLabel: "Authorized Provider Motion",
      unavailableReason: null,
    };
  }

  const candidateUrl = custom || legacy;
  if (isDirectVideoUrl(candidateUrl)) {
    return {
      kind: "direct-video",
      src: candidateUrl,
      providerLabel: "Direct Video",
      unavailableReason: null,
    };
  }

  const ytId = extractYouTubeVideoId(candidateUrl);
  if (ytId) {
    const embedUrl = new URL(`https://www.youtube-nocookie.com/embed/${ytId}`);
    embedUrl.searchParams.set("autoplay", "1");
    embedUrl.searchParams.set("mute", "1");
    embedUrl.searchParams.set("controls", "1");
    embedUrl.searchParams.set("loop", "1");
    embedUrl.searchParams.set("playlist", ytId);
    embedUrl.searchParams.set("playsinline", "1");
    embedUrl.searchParams.set("rel", "0");
    return {
      kind: "youtube-muted-embed",
      src: embedUrl.toString(),
      providerLabel: "YouTube (Muted)",
      unavailableReason: null,
    };
  }

  if (extractSpotifyTrackId(candidateUrl)) {
    return {
      kind: "unavailable",
      src: null,
      providerLabel: "Spotify",
      unavailableReason:
        "No authorized Spotify Canvas video stream is available. Choose a local MP4/WebM or supported YouTube source; Atmos will keep its ambient scene visible.",
    };
  }

  return {
    kind: "unavailable",
    src: null,
    providerLabel: "No video selected",
    unavailableReason: "Choose a local MP4/WebM or supported YouTube video. Atmos will keep its ambient scene visible until then.",
  };
}

/**
 * Computes the adaptive video layout for landscape, portrait (9:16), square (1:1),
 * and very low-resolution video sources.
 */
export function computeAdaptiveVideoLayout(options: {
  videoWidth: number;
  videoHeight: number;
  displayWidth: number;
  displayHeight: number;
  layoutMode: MotionVideoLayoutMode;
  foregroundScale: number;
}): AdaptiveVideoLayoutPlan {
  const vw = Math.max(1, options.videoWidth);
  const vh = Math.max(1, options.videoHeight);
  const dw = Math.max(1, options.displayWidth);
  const dh = Math.max(1, options.displayHeight);

  const videoAspect = vw / vh;
  const displayAspect = dw / dh;
  const aspectDelta = Math.abs(videoAspect - displayAspect);
  const lowResolution = vw < 480 || vh < 360;
  const veryLowResolution = vw < 320 || vh < 240;

  if (options.layoutMode === "fullscreen-fill") {
    return {
      strategy: "fullscreen-fill",
      foregroundScale: 1,
      lowResolution,
      aspectDelta: Number(aspectDelta.toFixed(3)),
    };
  }

  if (options.layoutMode === "center-video") {
    return {
      strategy: "center-only",
      foregroundScale: lowResolution ? Math.min(1, options.foregroundScale) : options.foregroundScale,
      lowResolution,
      aspectDelta: Number(aspectDelta.toFixed(3)),
    };
  }

  if (veryLowResolution) {
    return {
      strategy: "background-only",
      foregroundScale: 1,
      lowResolution: true,
      aspectDelta: Number(aspectDelta.toFixed(3)),
    };
  }

  if (options.layoutMode === "adaptive-blur-fill") {
    return {
      strategy: "dual-layer",
      foregroundScale: lowResolution ? Math.min(0.85, options.foregroundScale) : options.foregroundScale,
      lowResolution,
      aspectDelta: Number(aspectDelta.toFixed(3)),
    };
  }

  // "auto" mode: edge-to-edge when both are landscape (or aspect closely matches) & resolution is crisp; dual-layer otherwise
  const bothLandscape = videoAspect >= 1.35 && displayAspect >= 1.35;
  if ((bothLandscape && aspectDelta < 0.65 || aspectDelta < 0.24) && !lowResolution) {
    return {
      strategy: "fullscreen-fill",
      foregroundScale: 1,
      lowResolution: false,
      aspectDelta: Number(aspectDelta.toFixed(3)),
    };
  }

  return {
    strategy: "dual-layer",
    foregroundScale: lowResolution ? Math.min(0.85, options.foregroundScale) : options.foregroundScale,
    lowResolution,
    aspectDelta: Number(aspectDelta.toFixed(3)),
  };
}
