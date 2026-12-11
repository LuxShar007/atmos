import type { AliveMotionSource, QualityProfile } from "@/types/contracts";

export type ResolvedAliveBackend =
  | "native-video"
  | "custom-video"
  | "atmos-motion"
  | "static"
  | "none";

export interface AliveSourceResolution {
  backend: ResolvedAliveBackend;
  videoUrl: string | null;
  reason: string;
}

export function isValidMotionVideoUrl(raw: string | null | undefined): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  return /^(https:\/\/|blob:|asset:\/\/|http:\/\/asset\.localhost\/|https:\/\/asset\.localhost\/|data:video\/)/i.test(
    trimmed,
  );
}

export function resolveAliveMotionSource(input: {
  sourceMode?: AliveMotionSource;
  nativeMotionUrl?: string | null;
  customVideoUrl?: string | null;
  artworkDataUrl: string | null;
  videoFailed?: boolean;
  reducedMotion?: boolean;
}): AliveSourceResolution {
  const mode = input.sourceMode ?? "auto";
  const hasNative = !input.videoFailed && isValidMotionVideoUrl(input.nativeMotionUrl);
  const hasCustom = !input.videoFailed && isValidMotionVideoUrl(input.customVideoUrl);

  if (input.reducedMotion) {
    if (input.artworkDataUrl) {
      return {
        backend: "static",
        videoUrl: null,
        reason: "Reduced motion is enabled; displaying crisp static cover art.",
      };
    }
    return { backend: "none", videoUrl: null, reason: "No artwork available." };
  }

  if (mode === "native") {
    if (hasNative) {
      return {
        backend: "native-video",
        videoUrl: input.nativeMotionUrl!.trim(),
        reason: "Playing authorized native motion artwork.",
      };
    }
    if (input.artworkDataUrl) {
      return {
        backend: "atmos-motion",
        videoUrl: null,
        reason: "Native motion artwork unavailable for this track; using Atmos Motion Engine.",
      };
    }
    return { backend: "none", videoUrl: null, reason: "Waiting for album artwork." };
  }

  if (mode === "custom") {
    if (hasCustom) {
      return {
        backend: "custom-video",
        videoUrl: input.customVideoUrl!.trim(),
        reason: "Playing custom looping motion artwork.",
      };
    }
    if (input.artworkDataUrl) {
      return {
        backend: "atmos-motion",
        videoUrl: null,
        reason: "Custom video unavailable or failed to decode; using Atmos Motion Engine.",
      };
    }
    return { backend: "none", videoUrl: null, reason: "Select a custom video or play a track." };
  }

  if (mode === "auto" && hasNative) {
    return {
      backend: "native-video",
      videoUrl: input.nativeMotionUrl!.trim(),
      reason: "Playing authorized native motion artwork.",
    };
  }

  if (input.artworkDataUrl) {
    return {
      backend: "atmos-motion",
      videoUrl: null,
      reason: "Atmos Motion Engine animating album artwork.",
    };
  }

  return { backend: "none", videoUrl: null, reason: "Waiting for album artwork." };
}

export function getAliveRenderLimits(
  qualityProfile: QualityProfile,
  requestedFps = 60,
): {
  maxWidth: number;
  maxHeight: number;
  targetFps: number;
} {
  const requested = Number.isFinite(requestedFps)
    ? Math.max(24, Math.min(240, Math.round(requestedFps)))
    : 60;

  switch (qualityProfile) {
    case "power-saver":
      return {
        maxWidth: 1280,
        maxHeight: 720,
        targetFps: Math.min(requested, 30),
      };
    case "balanced":
      return {
        maxWidth: 1920,
        maxHeight: 1080,
        targetFps: Math.min(requested, 60),
      };
    case "high-performance":
      // High-refresh shader work is kept at 1080p to avoid making every
      // 4K pixel run the oil/retro shader hundreds of times per second.
      if (requested > 90) {
        return {
          maxWidth: 1920,
          maxHeight: 1080,
          targetFps: Math.min(requested, 144),
        };
      }
      return {
        maxWidth: 3840,
        maxHeight: 2160,
        targetFps: Math.min(requested, 60),
      };
    case "auto":
    default:
      return {
        maxWidth: requested > 90 ? 1920 : 2560,
        maxHeight: requested > 90 ? 1080 : 1440,
        targetFps: Math.min(requested, 90),
      };
  }
} {
  switch (qualityProfile) {
    case "power-saver":
      return { maxWidth: 1280, maxHeight: 720, targetFps: 24 };
    case "high-performance":
      return { maxWidth: 3840, maxHeight: 2160, targetFps: 60 };
    case "balanced":
    case "auto":
    default:
      return { maxWidth: 3840, maxHeight: 2160, targetFps: 45 };
  }
}
