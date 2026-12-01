export function formatDurationSeconds(totalSeconds: number | null): string {
  if (totalSeconds === null || !Number.isFinite(totalSeconds) || totalSeconds < 0) {
    return "--:--";
  }
  const rounded = Math.floor(totalSeconds);
  const hours = Math.floor(rounded / 3600);
  const minutes = Math.floor((rounded % 3600) / 60);
  const seconds = rounded % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function formatFriendlyAppName(appId: string): string {
  if (!appId) return "Unknown source";
  const cleaned = appId.replace(/\.exe$/i, "");
  const segments = cleaned.split(/[\\!._]/).filter(Boolean);
  const tail = segments[segments.length - 1] ?? cleaned;
  if (tail.toLowerCase().includes("spotify")) return "Spotify";
  if (tail.toLowerCase().includes("chrome")) return "Google Chrome";
  if (tail.toLowerCase().includes("msedge") || tail.toLowerCase().includes("edge")) {
    return "Microsoft Edge";
  }
  if (tail.toLowerCase().includes("firefox")) return "Firefox";
  if (tail.toLowerCase().includes("vlc")) return "VLC Media Player";
  if (tail.toLowerCase().includes("applemusic")) return "Apple Music";
  return tail.charAt(0).toUpperCase() + tail.slice(1);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
