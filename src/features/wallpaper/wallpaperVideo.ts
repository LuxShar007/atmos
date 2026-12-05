export type WallpaperVideoLoopSeconds = 5 | 10 | 15;

export interface WallpaperVideoLoopBounds {
  startSeconds: number;
  endSeconds: number;
}

export function getYouTubeVideoId(value: string): string | null {
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== "https:") return null;
    const host = parsed.hostname.toLowerCase();
    let candidate = "";

    if (host === "youtu.be") {
      candidate = parsed.pathname.split("/").filter(Boolean)[0] ?? "";
    } else if (host === "youtube.com" || host.endsWith(".youtube.com") || host === "youtube-nocookie.com" || host.endsWith(".youtube-nocookie.com")) {
      candidate = parsed.searchParams.get("v") ?? "";
      if (!candidate) {
        const parts = parsed.pathname.split("/").filter(Boolean);
        if (["embed", "shorts", "live"].includes(parts[0] ?? "")) candidate = parts[1] ?? "";
      }
    }

    return /^[a-zA-Z0-9_-]{11}$/.test(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

/**
 * Supports direct HTTPS video assets and official YouTube embed URLs. Provider
 * pages are embedded using the provider player; Atmos never downloads or
 * proxies streamed media or bypasses DRM.
 */
export function isSupportedWallpaperVideoUrl(value: string): boolean {
  const candidate = value.trim();
  if (!candidate) return false;
  if (getYouTubeVideoId(candidate)) return true;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    const blockedHosts = ["spotify.com", "googlevideo.com"];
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

export function createYouTubeLoopEmbedUrl(
  videoId: string,
  startSeconds: number,
  loopSeconds: WallpaperVideoLoopSeconds,
): string {
  const start = Number.isFinite(startSeconds) ? Math.max(0, Math.floor(startSeconds)) : 0;
  const url = new URL("https://www.youtube-nocookie.com/embed/" + videoId);
  url.searchParams.set("autoplay", "1");
  url.searchParams.set("mute", "1");
  url.searchParams.set("controls", "0");
  url.searchParams.set("disablekb", "1");
  url.searchParams.set("loop", "1");
  url.searchParams.set("playlist", videoId);
  url.searchParams.set("playsinline", "1");
  url.searchParams.set("rel", "0");
  url.searchParams.set("start", String(start));
  url.searchParams.set("end", String(start + loopSeconds));
  return url.toString();
}
