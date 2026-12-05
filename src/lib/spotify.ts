const SPOTIFY_TRACK_ID_PATTERN = /^[A-Za-z0-9]{22}$/;

export function extractSpotifyTrackId(rawUrl: string): string | null {
  const value = rawUrl.trim();
  if (!value || value.length > 2048) return null;

  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    if (host !== "open.spotify.com") return null;

    const match = url.pathname.match(/^\/(?:embed\/)?track\/([A-Za-z0-9]{22})\/?$/);
    const candidate = match?.[1] ?? null;
    return candidate && SPOTIFY_TRACK_ID_PATTERN.test(candidate) ? candidate : null;
  } catch {
    return null;
  }
}
