import { useEffect, useRef, useState } from "react";
import type { MediaState } from "@/types/contracts";

const STORAGE_KEY = "atmos.listening-intelligence.v1";
const UPDATED_EVENT = "atmos:listening-history-updated";
const TRACKING_KEY = "atmos.listening-intelligence.enabled";
const TRACKING_EVENT = "atmos:listening-tracking-changed";

export interface ListeningTrack {
  key: string;
  title: string;
  artist: string;
  album: string;
  appId: string;
  plays: number;
  seconds: number;
  lastPlayedAt: string;
}

export interface ListeningDay {
  date: string;
  seconds: number;
}

export interface ListeningHistory {
  tracks: ListeningTrack[];
  days: ListeningDay[];
}

const emptyHistory = (): ListeningHistory => ({ tracks: [], days: [] });

export function readListeningHistory(): ListeningHistory {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyHistory();
    const parsed = JSON.parse(raw) as Partial<ListeningHistory>;
    return {
      tracks: Array.isArray(parsed.tracks) ? parsed.tracks : [],
      days: Array.isArray(parsed.days) ? parsed.days : [],
    };
  } catch {
    return emptyHistory();
  }
}

function writeListeningHistory(history: ListeningHistory) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
    window.dispatchEvent(new CustomEvent(UPDATED_EVENT));
  } catch {
    // Storage may be unavailable or full; playback must never be interrupted.
  }
}

function addListeningTime(track: MediaState["activeSession"], seconds: number) {
  if (!track || seconds <= 0) return;
  const key = [track.appId, track.title, track.artist, track.album].join("::");
  const history = readListeningHistory();
  const existing = history.tracks.find((item) => item.key === key);
  const now = new Date();
  const dayKey = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
  const day = history.days.find((item) => item.date === dayKey);
  if (existing) {
    existing.seconds += seconds;
    existing.lastPlayedAt = now.toISOString();
  } else {
    history.tracks.push({
      key,
      title: track.title || "Untitled",
      artist: track.artist || "Unknown artist",
      album: track.album || "",
      appId: track.appId,
      plays: 0,
      seconds,
      lastPlayedAt: now.toISOString(),
    });
  }
  if (day) day.seconds += seconds;
  else history.days.push({ date: dayKey, seconds });
  history.days = history.days.sort((a, b) => a.date.localeCompare(b.date)).slice(-90);
  writeListeningHistory(history);
}

export function isListeningTrackingEnabled() {
  try {
    return window.localStorage.getItem(TRACKING_KEY) !== "false";
  } catch {
    return true;
  }
}

export function setListeningTrackingEnabled(enabled: boolean) {
  try {
    window.localStorage.setItem(TRACKING_KEY, String(enabled));
  } catch {
    // Keep the UI responsive even when storage is unavailable.
  }
  window.dispatchEvent(new CustomEvent(TRACKING_EVENT));
}

export function useListeningTracker(media: MediaState | undefined) {
  const countedTrackRef = useRef<string | null>(null);
  const [trackingEnabled, setTrackingEnabled] = useState(() => isListeningTrackingEnabled());

  useEffect(() => {
    const update = () => setTrackingEnabled(isListeningTrackingEnabled());
    window.addEventListener(TRACKING_EVENT, update);
    return () => window.removeEventListener(TRACKING_EVENT, update);
  }, []);

  useEffect(() => {
    if (!trackingEnabled) return;
    const session = media?.activeSession;
    if (!session) return;
    if (session.playbackStatus === "stopped" || session.playbackStatus === "closed") {
      countedTrackRef.current = null;
      return;
    }
    if (session.playbackStatus !== "playing") return;

    const key = [session.appId, session.title, session.artist, session.album].join("::");
    const playSessionKey = `${session.sessionId}::${key}`;
    if (countedTrackRef.current !== playSessionKey) {
      countedTrackRef.current = playSessionKey;
      const history = readListeningHistory();
      const existing = history.tracks.find((item) => item.key === key);
      const now = new Date().toISOString();
      if (existing) {
        existing.plays += 1;
        existing.lastPlayedAt = now;
      } else {
        history.tracks.push({
          key,
          title: session.title || "Untitled",
          artist: session.artist || "Unknown artist",
          album: session.album || "",
          appId: session.appId,
          plays: 1,
          seconds: 0,
          lastPlayedAt: now,
        });
      }
      writeListeningHistory(history);
    }

    let lastTick = Date.now();
    const interval = window.setInterval(() => {
      const now = Date.now();
      const elapsed = Math.max(1, Math.round((now - lastTick) / 1000));
      lastTick = now;
      addListeningTime(session, elapsed);
    }, 15000);

    return () => {
      window.clearInterval(interval);
      const elapsed = Math.round((Date.now() - lastTick) / 1000);
      if (isListeningTrackingEnabled() && elapsed > 0 && elapsed < 30) {
        addListeningTime(session, elapsed);
      }
    };
  }, [
    trackingEnabled,
    media?.activeSession?.sessionId,
    media?.activeSession?.appId,
    media?.activeSession?.title,
    media?.activeSession?.artist,
    media?.activeSession?.album,
    media?.activeSession?.playbackStatus,
    media?.activeSession,
  ]);
}

export function clearListeningHistory() {
  writeListeningHistory(emptyHistory());
}

export function exportListeningHistory() {
  const history = readListeningHistory();
  const payload = {
    exportedAt: new Date().toISOString(),
    privacy: "This file was exported locally from Atmos. History is not uploaded by this feature.",
    ...history,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `atmos-listening-history-${new Date().toISOString().slice(0, 10)}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}

export const listeningHistoryEvent = UPDATED_EVENT;
