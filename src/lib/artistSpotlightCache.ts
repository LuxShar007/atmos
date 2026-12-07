export interface ArtistSpotlightInfo {
  artist: string;
  summary: string | null;
  genreOrIdentity: string | null;
  highlightNote: string | null;
  portraitUrl: string | null;
  source: "wikipedia" | "fallback";
  fetchedAt: number;
}

const CACHE_KEY = "atmos.artist-spotlight.cache.v1";
const CACHE_TTL_MS = 14 * 24 * 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 40;

const memoryCache = new Map<string, ArtistSpotlightInfo>();

function normalizeArtistKey(artist: string): string {
  return artist.trim().toLowerCase().replace(/\s+/g, " ");
}

function readPersistedCache(): Record<string, ArtistSpotlightInfo> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, ArtistSpotlightInfo>)
      : {};
  } catch {
    return {};
  }
}

function writePersistedCache(map: Record<string, ArtistSpotlightInfo>): void {
  if (typeof window === "undefined") return;
  try {
    const entries = Object.entries(map)
      .sort((a, b) => b[1].fetchedAt - a[1].fetchedAt)
      .slice(0, MAX_CACHE_ENTRIES);
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // ignore storage quota errors
  }
}

function trimToSingleConciseSentence(text: string): string | null {
  const cleaned = text.replace(/\([^)]*\)/g, "").replace(/\s+/g, " ").trim();
  if (!cleaned) return null;
  const firstSentence = cleaned.split(/(?<=[.!?])\s+/)[0]?.trim() ?? cleaned;
  if (firstSentence.length <= 118) return firstSentence;
  return `${firstSentence.slice(0, 115).trimEnd()}…`;
}

function extractVerifiedHighlight(text: string): string | null {
  const sentences = text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const keywordRe =
    /\b(grammy|billboard|award|awards|won|platinum|diamond|oscar|brit|mtv|chart|tour|number-one|acclaimed)\b/i;
  const hit = sentences.slice(1).find((s) => keywordRe.test(s));
  if (!hit) return null;
  return hit.length > 135 ? `${hit.slice(0, 132).trimEnd()}…` : hit;
}

export function getCachedArtistSpotlight(artist: string): ArtistSpotlightInfo | null {
  const key = normalizeArtistKey(artist);
  if (!key) return null;
  const mem = memoryCache.get(key);
  if (mem && Date.now() - mem.fetchedAt < CACHE_TTL_MS) {
    return mem;
  }
  const disk = readPersistedCache()[key];
  if (disk && Date.now() - disk.fetchedAt < CACHE_TTL_MS) {
    memoryCache.set(key, disk);
    return disk;
  }
  return null;
}

/**
 * Fetches concise verified artist summary & portrait from Wikipedia REST API
 * when online lookup is permitted, caching locally so track changes never spam APIs.
 * Never fabricates awards, dates, or biographies when unavailable.
 */
export async function fetchVerifiedArtistSpotlight(
  artist: string,
  options?: { allowOnlineLookup?: boolean; signal?: AbortSignal },
): Promise<ArtistSpotlightInfo> {
  const cleanArtist = artist.split(/[,&•]/)[0]?.trim() || artist.trim();
  const fallback: ArtistSpotlightInfo = {
    artist: cleanArtist,
    summary: null,
    genreOrIdentity: null,
    highlightNote: null,
    portraitUrl: null,
    source: "fallback",
    fetchedAt: Date.now(),
  };

  if (!cleanArtist) return fallback;

  const cached = getCachedArtistSpotlight(cleanArtist);
  if (cached) return cached;

  if (options?.allowOnlineLookup === false || typeof fetch !== "function") {
    return fallback;
  }

  try {
    const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(cleanArtist)}`;
    const resp = await fetch(url, {
      signal: options?.signal,
      headers: { Accept: "application/json" },
    });
    if (!resp.ok) return fallback;

    const data = (await resp.json()) as {
      type?: string;
      description?: string;
      extract?: string;
      thumbnail?: { source?: string };
    };

    if (data.type === "disambiguation") {
      return fallback;
    }

    const summary = data.extract ? trimToSingleConciseSentence(data.extract) : null;
    const highlightNote = data.extract ? extractVerifiedHighlight(data.extract) : null;
    const genreOrIdentity =
      typeof data.description === "string" && data.description.trim().length > 0
        ? data.description.trim()
        : null;
    const portraitUrl =
      typeof data.thumbnail?.source === "string" && data.thumbnail.source.startsWith("https://")
        ? data.thumbnail.source
        : null;

    const info: ArtistSpotlightInfo = {
      artist: cleanArtist,
      summary,
      genreOrIdentity,
      highlightNote,
      portraitUrl,
      source: summary || genreOrIdentity ? "wikipedia" : "fallback",
      fetchedAt: Date.now(),
    };

    const key = normalizeArtistKey(cleanArtist);
    memoryCache.set(key, info);
    const persisted = readPersistedCache();
    persisted[key] = info;
    writePersistedCache(persisted);
    return info;
  } catch {
    return fallback;
  }
}

export type ArtistSpotlightSide = "left" | "right";
const SPOTLIGHT_SIDE_KEY = "atmos.artistSpotlight.side.v1";

export function readArtistSpotlightSide(): ArtistSpotlightSide {
  if (typeof window === "undefined") return "left";
  try {
    const raw = window.localStorage.getItem(SPOTLIGHT_SIDE_KEY);
    return raw === "right" ? "right" : "left";
  } catch {
    return "left";
  }
}

export function writeArtistSpotlightSide(side: ArtistSpotlightSide): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SPOTLIGHT_SIDE_KEY, side);
  } catch {
    // ignore storage quota errors
  }
}
