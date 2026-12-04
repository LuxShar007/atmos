import { useEffect, useState } from "react";
import type { MediaState } from "@/types/contracts";
import { normalizeArtworkMatch, resolveHighResolutionArtwork } from "./highResolutionArtwork";

interface ResolvedArtwork {
  key: string;
  dataUrl: string | null;
}

export function useHighResolutionArtwork(media: MediaState | null | undefined): string | null {
  const artist = media?.activeSession?.artist ?? "";
  const album = media?.activeSession?.album ?? "";
  const sourceDataUrl = media?.artworkDataUrl ?? null;
  const key = normalizeArtworkMatch(artist) + "::" + normalizeArtworkMatch(album);

  const [resolved, setResolved] = useState<ResolvedArtwork>({ key: "", dataUrl: null });

  useEffect(() => {
    if (!artist.trim() || !album.trim()) return;
    const controller = new AbortController();

    void resolveHighResolutionArtwork({
      artist,
      album,
      sourceDataUrl,
      signal: controller.signal,
    }).then((dataUrl) => {
      if (dataUrl && !controller.signal.aborted) {
        setResolved({ key, dataUrl });
      }
    });

    return () => controller.abort();
  }, [artist, album, sourceDataUrl, key]);

  return resolved.key === key && resolved.dataUrl ? resolved.dataUrl : sourceDataUrl;
}
