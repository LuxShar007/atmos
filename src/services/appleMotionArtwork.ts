/**
 * Best-effort resolver for Apple's original editorial motion artwork.
 *
 * Apple does not document the editorialVideo catalogue field or its web-player
 * bearer token. This integration is therefore optional and may stop working
 * when Apple changes its web player. It never generates replacement artwork.
 */

export interface AppleMotionArtworkTrack {
  title: string;
  artist: string;
  album?: string | null;
  storefront?: string;
}

export interface AppleMotionArtworkAsset {
  provider: "apple-music-original";
  albumId: string;
  previewUrl: string | null;
  hlsUrl: string | null;
  mp4Url: string | null;
  matchedAlbum: string;
  matchedArtist: string;
}

interface AppleCatalogSong {
  id: string;
  type: string;
  attributes?: {
    name?: string;
    artistName?: string;
    albumName?: string;
    editorialVideo?: unknown;
  };
  relationships?: {
    albums?: { data?: Array<{ id: string }> };
  };
}

interface AppleCatalogAlbum {
  id: string;
  attributes?: {
    name?: string;
    artistName?: string;
    artwork?: { url?: string };
    editorialVideo?: unknown;
  };
}

interface AppleCatalogApiResponse {
  data?: Array<AppleCatalogSong | AppleCatalogAlbum>;
  results?: {
    songs?: {
      data?: AppleCatalogSong[];
    };
  };
}

const TOKEN_CACHE_MS = 20 * 60 * 1000;
const RESULT_CACHE_MS = 24 * 60 * 60 * 1000;
const tokenCache: { value: string | null; expiresAt: number } = {
  value: null,
  expiresAt: 0,
};
const resultCache = new Map<string, { value: AppleMotionArtworkAsset | null; expiresAt: number }>();

function normalize(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function scoreMatch(track: AppleMotionArtworkTrack, song: AppleCatalogSong): number {
  const title = normalize(song.attributes?.name ?? "");
  const artist = normalize(song.attributes?.artistName ?? "");
  const album = normalize(song.attributes?.albumName ?? "");
  const wantedTitle = normalize(track.title);
  const wantedArtist = normalize(track.artist);
  const wantedAlbum = normalize(track.album ?? "");

  if (!title || !artist || !wantedTitle || !wantedArtist) return -1;
  if (title !== wantedTitle && !title.includes(wantedTitle) && !wantedTitle.includes(title)) return -1;
  if (artist !== wantedArtist && !artist.includes(wantedArtist) && !wantedArtist.includes(artist)) return -1;

  let score = title === wantedTitle ? 5 : 2;
  score += artist === wantedArtist ? 5 : 2;
  if (wantedAlbum && album) {
    if (album === wantedAlbum) score += 6;
    else if (album.includes(wantedAlbum) || wantedAlbum.includes(album)) score += 3;
    else score -= 3;
  }
  return score;
}

async function fetchText(url: string, headers?: HeadersInit): Promise<string> {
  const response = await fetch(url, {
    headers,
    credentials: "omit",
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Apple Music request failed (${response.status}).`);
  return response.text();
}

async function getAppleWebToken(forceRefresh = false): Promise<string> {
  if (!forceRefresh && tokenCache.value && tokenCache.expiresAt > Date.now()) {
    return tokenCache.value;
  }

  const html = await fetchText("https://music.apple.com/");
  const scriptPaths = Array.from(
    html.matchAll(/<script[^>]+src=["']([^"']+\.js(?:\?[^"']*)?)["']/gi),
    (match) => match[1],
  ).filter((scriptPath): scriptPath is string => Boolean(scriptPath));
  const scriptUrls = scriptPaths.map((scriptPath) =>
    new URL(scriptPath, "https://music.apple.com").toString(),
  );

  // The token is embedded in Apple's public web-player JavaScript. Limit the
  // number of bundles inspected to keep this opt-in lookup lightweight.
  for (const scriptUrl of scriptUrls.slice(0, 16)) {
    try {
      const script = await fetchText(scriptUrl);
      const candidates = [
        /\beyJ[a-zA-Z0-9_-]{30,}\.[a-zA-Z0-9_-]{20,}\.[a-zA-Z0-9_-]{20,}\b/g,
        /["'](?:token|developerToken)["']\s*:\s*["'](eyJ[^"']+)["']/g,
      ];
      for (const pattern of candidates) {
        const match = pattern.exec(script);
        const token = match?.[1] ?? match?.[0];
        if (token?.startsWith("eyJ")) {
          tokenCache.value = token;
          tokenCache.expiresAt = Date.now() + TOKEN_CACHE_MS;
          return token;
        }
      }
    } catch {
      // A single bundle can fail independently; continue checking the others.
    }
  }

  throw new Error("Apple Music's web-player token could not be resolved. Try again later.");
}

function collectVideoUrls(value: unknown, output: string[] = []): string[] {
  if (!value || typeof value !== "object") return output;
  if (Array.isArray(value)) {
    for (const item of value) collectVideoUrls(item, output);
    return output;
  }
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    if (typeof child === "string" && /^https:\/\//i.test(child) && /video|hls|motion|m3u8|mp4/i.test(key + child)) {
      output.push(child);
    } else if (child && typeof child === "object") {
      collectVideoUrls(child, output);
    }
  }
  return output;
}

function extractMotionAsset(
  album: AppleCatalogAlbum,
  song: AppleCatalogSong,
): AppleMotionArtworkAsset | null {
  const editorial = album.attributes?.editorialVideo ?? song.attributes?.editorialVideo;
  if (!editorial) return null;

  const urls = [...new Set(collectVideoUrls(editorial))];
  const directMp4Url = urls.find((url) => /\.mp4(?:\?|$)/i.test(url)) ?? null;
  const hlsUrl = urls.find((url) => /\.m3u8(?:\?|$)/i.test(url)) ?? null;
  // Apple's motion CDN exposes progressive MP4 siblings for its HLS manifests.
  // Keep the HLS URL too, but prefer the MP4 sibling for Chromium/Tauri playback.
  const mp4Url = directMp4Url ?? hlsUrl?.replace(/\.m3u8(?=$|\?)/i, "-.mp4") ?? null;
  const previewUrl = album.attributes?.artwork?.url?.replace("{w}", "1200").replace("{h}", "1200") ?? null;

  if (!mp4Url && !hlsUrl) return null;
  return {
    provider: "apple-music-original",
    albumId: album.id,
    previewUrl,
    hlsUrl,
    mp4Url,
    matchedAlbum: album.attributes?.name ?? song.attributes?.albumName ?? "",
    matchedArtist: album.attributes?.artistName ?? song.attributes?.artistName ?? "",
  };
}

/**
 * Finds the exact Apple-provided editorial video for the currently playing
 * track. A null result means the catalogue has no confirmed motion artwork.
 */
export async function resolveAppleOriginalMotionArtwork(
  track: AppleMotionArtworkTrack,
): Promise<AppleMotionArtworkAsset | null> {
  const title = track.title.trim();
  const artist = track.artist.trim();
  if (!title || !artist) return null;

  const storefront = (track.storefront || "us").toLowerCase();
  const cacheKey = [storefront, normalize(title), normalize(artist), normalize(track.album ?? "")].join("|");
  const cached = resultCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  const term = encodeURIComponent([title, artist, track.album ?? ""].filter(Boolean).join(" "));
  let token = await getAppleWebToken();
  const headers = { Authorization: `Bearer ${token}` };
  const searchUrl = `https://amp-api.music.apple.com/v1/catalog/${storefront}/search?types=songs&limit=10&term=${term}&extend=editorialVideo`;

  const requestJson = async (url: string): Promise<AppleCatalogApiResponse> => {
    let response = await fetch(url, { headers, credentials: "omit", cache: "no-store" });
    if (response.status === 401 || response.status === 403) {
      token = await getAppleWebToken(true);
      response = await fetch(url, {
        headers: { ...headers, Authorization: `Bearer ${token}` },
        credentials: "omit",
        cache: "no-store",
      });
    }
    if (!response.ok) throw new Error(`Apple Music catalogue lookup failed (${response.status}).`);

    const payload: unknown = await response.json();
    if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
      throw new Error("Apple Music returned an invalid catalogue response.");
    }
    return payload as AppleCatalogApiResponse;
  };

  const search = await requestJson(searchUrl);
  const songs = search.results?.songs?.data ?? [];
  const ranked = songs
    .map((song) => ({ song, score: scoreMatch(track, song) }))
    .filter((item) => item.score >= 0)
    .sort((a, b) => b.score - a.score);

  for (const { song } of ranked.slice(0, 3)) {
    // Search responses may omit the album relationship. Resolve the song
    // resource explicitly with include=albums before requesting its album.
    const songDetailResponse = await requestJson(
      `https://amp-api.music.apple.com/v1/catalog/${storefront}/songs/${song.id}?include=albums&extend=editorialVideo`,
    );
    const detailedSong = (songDetailResponse.data?.[0] ?? song) as AppleCatalogSong;
    const directEditorial = detailedSong.attributes?.editorialVideo;
    const albumId = detailedSong.relationships?.albums?.data?.[0]?.id ?? song.relationships?.albums?.data?.[0]?.id;
    let album: AppleCatalogAlbum | null = null;

    if (albumId) {
      const albumResponse = await requestJson(
        `https://amp-api.music.apple.com/v1/catalog/${storefront}/albums/${albumId}?extend=editorialVideo`,
      );
      album = (albumResponse.data?.[0] ?? null) as AppleCatalogAlbum | null;
    }

    const source = album ?? {
      id: albumId ?? song.id,
      attributes: { name: song.attributes?.albumName, artistName: song.attributes?.artistName, editorialVideo: directEditorial },
    };
    const asset = extractMotionAsset(source, detailedSong);
    if (asset) {
      resultCache.set(cacheKey, { value: asset, expiresAt: Date.now() + RESULT_CACHE_MS });
      return asset;
    }
  }

  resultCache.set(cacheKey, { value: null, expiresAt: Date.now() + RESULT_CACHE_MS });
  return null;
}

/** Clear in-memory lookups (useful when the user changes storefront). */
export function clearAppleMotionArtworkCache(): void {
  resultCache.clear();
  tokenCache.value = null;
  tokenCache.expiresAt = 0;
}
