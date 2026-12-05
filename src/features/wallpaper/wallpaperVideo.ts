export type WallpaperVideoLoopSeconds = 5 | 10 | 15;

export interface WallpaperVideoLoopBounds {
  startSeconds: number;
  endSeconds: number;
}

/**
 * Accept direct, secure video file URLs only. Provider pages and streaming
 * service URLs are deliberately rejected: Atmos does not download, scrape, or
 * bypass DRM for music-video content.
 */
export function isSupportedWallpaperVideoUrl(value: string): boolean {
  const candidate = value.trim();
  if (!candidate) return false;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "https:") return false;

    const host = parsed.hostname.toLowerCase();
    const blockedHosts = ["youtube.com", "youtu.be", "spotify.com", "googlevideo.com"];
    if (blockedHosts.some((blocked) => host === blocked || host.endsWith("." + blocked))) {
      return false;
    }

    return /\.(mp4|webm|m4v|mov)$/i.test(parsed.pathname);
  } catch {
    return false;
  }
}

export function getWallpaperVideoLoopBounds(
  durationSeconds: number,
  requestedStartSeconds: number,
  requestedLoopSeconds: WallpaperVideoLoopSeconds,
): WallpaperVideoLoopBounds {
  const duration = Number.isFinite(durationSeconds) ? Math.max(0, durationSeconds) : 0;
  const requestedStart = Number.isFinite(requestedStartSeconds)
    ? Math.max(0, requestedStartSeconds)
    : 0;
  const startSeconds = duration > 0
    ? Math.min(requestedStart, Math.max(0, duration - 0.25))
    : requestedStart;
  const endSeconds = duration > 0
    ? Math.min(duration, startSeconds + requestedLoopSeconds)
    : startSeconds + requestedLoopSeconds;

  return { startSeconds, endSeconds };
}
