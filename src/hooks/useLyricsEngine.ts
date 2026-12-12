import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { subscribeLyricsUpdated } from "@/lib/lyricsBus";
import { parseLrcContent, type ParsedLyrics } from "@/lib/lrcParser";
import * as bridge from "@/services/tauriBridge";
import type { MediaState, TrackLyricsRecord } from "@/types/contracts";

export interface LyricsClockAnchor {
  baseMs: number;
  capturedAtMs: number;
  playing: boolean;
  playbackRate: number;
  trackKey: string;
}

export function estimatePlaybackMs(
  anchor: LyricsClockAnchor,
  nowMs: number,
  durationSecs: number | null | undefined,
): number {
  if (!anchor.playing || anchor.capturedAtMs === 0) return anchor.baseMs;
  const rate =
    Number.isFinite(anchor.playbackRate) && anchor.playbackRate > 0
      ? Math.min(4, Math.max(0.25, anchor.playbackRate))
      : 1;
  const elapsed = Math.max(0, nowMs - anchor.capturedAtMs) * rate;
  const est = anchor.baseMs + elapsed;
  return durationSecs && durationSecs > 0 ? Math.min(durationSecs * 1000, est) : est;
}

/**
 * Reconciles an incoming OS media timeline snapshot against the running clock anchor.
 * - Track change resets the anchor immediately.
 * - Seek (drift >= 1500ms) re-anchors immediately.
 * - Intermittent stale/duplicate position reports while playing are ignored so lyrics never snap backward.
 * - Pause preserves the estimated position if the OS reports a stale pre-pause timestamp.
 */
export function reconcileLyricsClockAnchor(
  prev: LyricsClockAnchor,
  nextPosMs: number,
  isPlaying: boolean,
  playbackRate: number,
  trackKey: string,
  nowMs: number,
  durationSecs: number | null | undefined,
): LyricsClockAnchor {
  const safeRate =
    Number.isFinite(playbackRate) && playbackRate > 0
      ? Math.min(4, Math.max(0.25, playbackRate))
      : 1;

  if (prev.trackKey !== trackKey || prev.capturedAtMs === 0) {
    return {
      baseMs: nextPosMs,
      capturedAtMs: nowMs,
      playing: isPlaying,
      playbackRate: safeRate,
      trackKey,
    };
  }

  const estimatedPrevMs = estimatePlaybackMs(prev, nowMs, durationSecs);
  const driftMs = Math.abs(nextPosMs - estimatedPrevMs);

  // Transitioning from playing -> paused: keep estimated position if OS position is stale
  if (prev.playing && !isPlaying) {
    const useEstimated = Math.abs(nextPosMs - prev.baseMs) < 100 && driftMs < 1500;
    return {
      baseMs: useEstimated ? Math.round(estimatedPrevMs) : nextPosMs,
      capturedAtMs: nowMs,
      playing: false,
      playbackRate: safeRate,
      trackKey,
    };
  }

  // Transitioning from paused -> playing or playback rate changed
  if (prev.playing !== isPlaying || Math.abs(prev.playbackRate - safeRate) > 0.01) {
    return {
      baseMs: nextPosMs,
      capturedAtMs: nowMs,
      playing: isPlaying,
      playbackRate: safeRate,
      trackKey,
    };
  }

  // Steady playing state
  if (isPlaying) {
    // Seek detected (>= 1.5s jump)
    if (driftMs >= 1500) {
      return {
        baseMs: nextPosMs,
        capturedAtMs: nowMs,
        playing: true,
        playbackRate: safeRate,
        trackKey,
      };
    }
    // Stale duplicate report (OS hasn't updated Position yet)
    if (nextPosMs <= prev.baseMs + 50 && driftMs < 1500) {
      return prev;
    }
    // Moderate drift correction
    if (driftMs >= 220) {
      return {
        baseMs: nextPosMs,
        capturedAtMs: nowMs,
        playing: true,
        playbackRate: safeRate,
        trackKey,
      };
    }
    return prev;
  }

  // Steady paused state: only update if user scrubbed while paused
  if (Math.abs(nextPosMs - prev.baseMs) >= 100) {
    return {
      baseMs: nextPosMs,
      capturedAtMs: nowMs,
      playing: false,
      playbackRate: safeRate,
      trackKey,
    };
  }
  return prev;
}

export interface UseLyricsEngineResult {
  record: TrackLyricsRecord | null;
  parsed: ParsedLyrics | null;
  loading: boolean;
  statusMessage: string | null;
  clockAnchor: LyricsClockAnchor;
  getPlaybackMs: () => number;
  lookupOnline: () => Promise<void>;
  saveLyrics: (rawLrc: string, offsetMs?: number) => Promise<void>;
  setOffsetMs: (nextOffsetMs: number) => Promise<void>;
  deleteCurrentLyrics: () => Promise<void>;
  reloadFromDisk: () => Promise<void>;
}

export function useLyricsEngine(media: MediaState): UseLyricsEngineResult {
  const session = media.activeSession;
  const title = session?.title ?? "";
  const artist = session?.artist ?? "";
  const album = session?.album ?? "";
  const durationSecs = media.durationSecs;
  const positionSecs = media.positionSecs ?? 0;
  const playbackRate = media.playbackRate ?? 1;
  const isPlaying = session?.playbackStatus === "playing";
  const trackKey = `${session?.sessionId ?? ""}::${title}::${artist}`;

  const [record, setRecord] = useState<TrackLyricsRecord | null>(null);
  const [resolvedTrackKey, setResolvedTrackKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const fetchSequenceRef = useRef(0);
  const currentTrackKeyRef = useRef(trackKey);

  // Keep asynchronous IPC callbacks aligned with the committed media session.
  // A layout effect updates the ref before the browser can paint or a stale
  // response can commit after a track-switch render.
  useLayoutEffect(() => {
    currentTrackKeyRef.current = trackKey;
  }, [trackKey]);

  const anchorRef = useRef<LyricsClockAnchor>({
    baseMs: 0,
    capturedAtMs: 0,
    playing: false,
    playbackRate: 1,
    trackKey: "",
  });

  // Update interpolation anchor whenever backend GSMTC reports updated timeline, rate, track, or playback toggle
  const [clockAnchor, setClockAnchor] = useState<LyricsClockAnchor>({
    baseMs: Math.round(positionSecs * 1000),
    capturedAtMs: 0,
    playing: isPlaying,
    playbackRate,
    trackKey,
  });

  useEffect(() => {
    const next = reconcileLyricsClockAnchor(
      anchorRef.current,
      Math.round(positionSecs * 1000),
      isPlaying,
      playbackRate,
      trackKey,
      performance.now(),
      durationSecs,
    );
    if (next === anchorRef.current) return;
    anchorRef.current = next;
    const id = window.setTimeout(() => setClockAnchor(next), 0);
    return () => window.clearTimeout(id);
  }, [positionSecs, isPlaying, playbackRate, trackKey, durationSecs]);

  const getPlaybackMs = useCallback(() => {
    return estimatePlaybackMs(anchorRef.current, performance.now(), durationSecs);
  }, [durationSecs]);

  const fetchTrack = useCallback(
    async (forceOnline: boolean) => {
      const requestId = ++fetchSequenceRef.current;
      const requestTrackKey = trackKey;
      const isCurrentRequest = () =>
        requestId === fetchSequenceRef.current && currentTrackKeyRef.current === requestTrackKey;

      if (!title.trim()) {
        if (isCurrentRequest()) {
          setResolvedTrackKey(requestTrackKey);
          setRecord(null);
          setLoading(false);
          setStatusMessage("No active track");
        }
        return;
      }

      setLoading(true);
      setStatusMessage(null);
      try {
        const res = await bridge.getTrackLyrics({
          title,
          artist,
          album,
          durationSecs,
          forceOnline,
        });
        if (!isCurrentRequest()) return;
        setResolvedTrackKey(requestTrackKey);
        setRecord(res.record);
        setStatusMessage(res.message);
      } catch (err) {
        if (!isCurrentRequest()) return;
        setResolvedTrackKey(requestTrackKey);
        setStatusMessage(err instanceof Error ? err.message : String(err));
      } finally {
        if (isCurrentRequest()) {
          setLoading(false);
        }
      }
    },
    [title, artist, album, durationSecs, trackKey],
  );

  useEffect(() => {
    let active = true;
    const id = window.setTimeout(() => {
      if (active) void fetchTrack(false);
    }, 0);
    const unsubUpdates = subscribeLyricsUpdated(() => {
      if (active) void fetchTrack(false);
    });
    return () => {
      active = false;
      window.clearTimeout(id);
      unsubUpdates();
      // Invalidate in-flight IPC responses when the track/subscription changes.
      fetchSequenceRef.current += 1;
    };
  }, [fetchTrack]);

  // State from the previous song is hidden synchronously during render.
  // This avoids an effect-driven clear/setState pass and prevents old lyrics
  // flashing for one frame while the new track's lookup is pending.
  const isCurrentTrackResolved = resolvedTrackKey === trackKey;
  const currentRecord = isCurrentTrackResolved ? record : null;
  const currentLoading = isCurrentTrackResolved ? loading : Boolean(title.trim());
  const currentStatusMessage = isCurrentTrackResolved
    ? statusMessage
    : title.trim()
      ? "Loading lyrics…"
      : "No active track";

  const parsed = useMemo(() => {
    if (!currentRecord) return null;
    const p = parseLrcContent(currentRecord.rawLrc);
    return {
      ...p,
      offsetMs: p.offsetMs + currentRecord.offsetMs,
    };
  }, [currentRecord]);

  const lookupOnline = useCallback(async () => {
    await fetchTrack(true);
  }, [fetchTrack]);

  const saveLyrics = useCallback(
    async (rawLrc: string, offsetMs?: number) => {
      if (!title.trim()) {
        throw new Error("Play or select a track before saving lyrics.");
      }
      const saveTrackKey = trackKey;
      const saved = await bridge.saveTrackLyrics({
        title,
        artist,
        rawLrc,
        offsetMs: offsetMs ?? currentRecord?.offsetMs ?? 0,
      });
      if (currentTrackKeyRef.current === saveTrackKey) {
        setResolvedTrackKey(saveTrackKey);
        setRecord(saved);
        setStatusMessage(null);
      }
    },
    [title, artist, currentRecord?.offsetMs, trackKey],
  );

  const setOffsetMs = useCallback(
    async (nextOffsetMs: number) => {
      if (!currentRecord) return;
      const clamped = Math.max(-10_000, Math.min(10_000, Math.round(nextOffsetMs)));
      const requestTrackKey = trackKey;
      const updated = await bridge.updateLyricsOffset(currentRecord.trackKey, clamped);
      if (updated && currentTrackKeyRef.current === requestTrackKey) {
        setRecord(updated);
      }
    },
    [currentRecord, trackKey],
  );

  const deleteCurrentLyrics = useCallback(async () => {
    if (!currentRecord) return;
    const requestTrackKey = trackKey;
    await bridge.deleteTrackLyrics(currentRecord.trackKey);
    if (currentTrackKeyRef.current === requestTrackKey) {
      setRecord(null);
      setStatusMessage("Lyrics removed for current track.");
    }
  }, [currentRecord, trackKey]);

  return {
    record: currentRecord,
    parsed,
    loading: currentLoading,
    statusMessage: currentStatusMessage,
    clockAnchor,
    getPlaybackMs,
    lookupOnline,
    saveLyrics,
    setOffsetMs,
    deleteCurrentLyrics,
    reloadFromDisk: () => fetchTrack(false),
  };
}
