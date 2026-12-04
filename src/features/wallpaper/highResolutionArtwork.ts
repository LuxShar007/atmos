export interface ItunesAlbumArtworkResult {
  artistName?: string;
  collectionName?: string;
  artworkUrl100?: string;
}

const artworkCache = new Map<string, string | null>();
const MAX_ARTWORK_BYTES = 15 * 1024 * 1024;
const MIN_SOURCE_EDGE = 3_000;

export function normalizeArtworkMatch(value: string): string {
  return value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

export function findExactAlbumArtworkUrl(
  results: ItunesAlbumArtworkResult[],
  artist: string,
  album: string,
): string | null {
  const expectedArtist = normalizeArtworkMatch(artist);
  const expectedAlbum = normalizeArtworkMatch(album);
  if (!expectedArtist || !expectedAlbum) return null;

  const match = results.find((result) => {
    return (
      normalizeArtworkMatch(result.artistName ?? "") === expectedArtist &&
      normalizeArtworkMatch(result.collectionName ?? "") === expectedAlbum &&
      Boolean(result.artworkUrl100)
    );
  });

  const artworkUrl = match?.artworkUrl100;
  if (!artworkUrl) return null;

  try {
    const url = new URL(artworkUrl);
    const host = url.hostname.toLowerCase();
    if (url.protocol !== "https:" || (host !== "mzstatic.com" && !host.endsWith(".mzstatic.com"))) return null;
    // Apple returns a 100px artwork URL. Its image CDN serves larger variants
    // from the same asset path; request up to 3000px and validate the actual file.
    const upgraded = url.href
      .replace(/100x100bb(?=\.)/i, "3000x3000bb")
      .replace(/100x100-75(?=\.)/i, "3000x3000-75");
    if (upgraded === url.href) return null;
    return upgraded;
  } catch {
    return null;
  }
}

function imageWidth(dataUrl: string, signal: AbortSignal): Promise<number> {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve(0);
      return;
    }
    const image = new Image();
    const cleanup = () => {
      image.onload = null;
      image.onerror = null;
      signal.removeEventListener("abort", onAbort);
    };
    const onAbort = () => {
      cleanup();
      resolve(0);
    };
    image.onload = () => {
      const width = image.naturalWidth || 0;
      cleanup();
      resolve(width);
    };
    image.onerror = () => {
      cleanup();
      resolve(0);
    };
    signal.addEventListener("abort", onAbort, { once: true });
    image.src = dataUrl;
  });
}

function blobToDataUrl(blob: Blob, signal: AbortSignal): Promise<string | null> {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve(null);
      return;
    }
    const reader = new FileReader();
    const cleanup = () => signal.removeEventListener("abort", onAbort);
    const onAbort = () => {
      reader.abort();
      cleanup();
      resolve(null);
    };
    reader.onload = () => {
      cleanup();
      resolve(typeof reader.result === "string" ? reader.result : null);
    };
    reader.onerror = () => {
      cleanup();
      resolve(null);
    };
    reader.onabort = () => {
      cleanup();
      resolve(null);
    };
    signal.addEventListener("abort", onAbort, { once: true });
    reader.readAsDataURL(blob);
  });
}

export async function resolveHighResolutionArtwork(args: {
  artist: string;
  album: string;
  sourceDataUrl: string | null;
  signal: AbortSignal;
}): Promise<string | null> {
  const { artist, album, sourceDataUrl, signal } = args;
  if (!artist.trim() || !album.trim() || signal.aborted) return null;

  if (sourceDataUrl) {
    const width = await imageWidth(sourceDataUrl, signal);
    if (width >= MIN_SOURCE_EDGE || signal.aborted) return null;
  }

  const cacheKey = normalizeArtworkMatch(artist) + "::" + normalizeArtworkMatch(album);
  if (artworkCache.has(cacheKey)) {
    return artworkCache.get(cacheKey) ?? null;
  }

  try {
    const query = new URLSearchParams({
      term: artist + " " + album,
      entity: "album",
      media: "music",
      limit: "10",
    });
    const searchResponse = await fetch("https://itunes.apple.com/search?" + query.toString(), {
      signal,
      headers: { Accept: "application/json" },
    });
    if (!searchResponse.ok) throw new Error("Album artwork search failed.");
    const payload = (await searchResponse.json()) as { results?: ItunesAlbumArtworkResult[] };
    const artworkUrl = findExactAlbumArtworkUrl(payload.results ?? [], artist, album);
    if (signal.aborted) return null;
    if (!artworkUrl) {
      artworkCache.set(cacheKey, null);
      return null;
    }

    const imageResponse = await fetch(artworkUrl, { signal });
    if (!imageResponse.ok) throw new Error("High-resolution artwork was unavailable.");
    const contentLength = Number(imageResponse.headers.get("content-length") ?? "0");
    if (contentLength > MAX_ARTWORK_BYTES) {
      throw new Error("Artwork image exceeded the size limit.");
    }
    const blob = await imageResponse.blob();
    if (blob.size === 0 || blob.size > MAX_ARTWORK_BYTES) {
      throw new Error("Artwork image was empty or too large.");
    }
    const dataUrl = await blobToDataUrl(blob, signal);
    if (!dataUrl || signal.aborted) return null;
    const width = await imageWidth(dataUrl, signal);
    if (width < MIN_SOURCE_EDGE || signal.aborted) {
      artworkCache.set(cacheKey, null);
      return null;
    }

    artworkCache.set(cacheKey, dataUrl);
    return dataUrl;
  } catch {
    // Network, CORS and CDN failures are transient: preserve the original art
    // without permanently poisoning the in-memory cache for this album.
    return null;
  }
}
