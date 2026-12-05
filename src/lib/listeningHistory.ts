import type { MediaState } from "@/types/contracts";

const STORAGE_KEY = "atmos.listening-intelligence.v1";
const MAX_TRACKS = 500;
const MAX_SAMPLE_GAP_MS = 30_000;

export interface ListeningTrackRecord {
  key: string;
  title: string;
  artist: string;
  album: string;
  appId: string;
  playCount: number;
  listenedSeconds: number;
  lastPlayedAt: number;
}

export interface ListeningHistory {
  tracks: ListeningTrackRecord[];
  activeTrackKey: string | null;
  lastSampleAt: number | null;
  wasPlaying: boolean;
}

export interface ListeningStats {
  tracks: ListeningTrackRecord[];
  totalPlays: number;
  totalSeconds: number;
  uniqueArtists: number;
  recentTracks: ListeningTrackRecord[];
  topTracks: ListeningTrackRecord[];
}

const emptyHistory = (): ListeningHistory => ({
  tracks: [],
  activeTrackKey: null,
  lastSampleAt: null,
  wasPlaying: false,
});

function readHistory(): ListeningHistory {
  if (typeof window === "undefined") return emptyHistory();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyHistory();
    const parsed = JSON.parse(raw) as Partial<ListeningHistory>;
    return {
      tracks: Array.isArray(parsed.tracks) ? parsed.tracks.filter((track) =>
        track && typeof track.key === "string" && typeof track.title === "string"
      ).slice(0, MAX_TRACKS) : [],
      activeTrackKey: typeof parsed.activeTrackKey === "string" ? parsed.activeTrackKey : null,
      lastSampleAt: typeof parsed.lastSampleAt === "number" ? parsed.lastSampleAt : null,
      wasPlaying: parsed.wasPlaying === true,
    };
  } catch {
    return emptyHistory();
  }
}

function writeHistory(history: ListeningHistory): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
  } catch {
    // Listening history is optional; storage failures must never affect playback.
  }
}

export function recordListeningSnapshot(media: MediaState, now = Date.now()): void {
  const history = readHistory();
  const session = media.activeSession;
  const isPlaying = session?.playbackStatus === "playing";
  const nextKey = session
    ? [session.appId, session.title, session.artist, session.album].join("::")
    : null;

  if (history.wasPlaying && history.activeTrackKey && history.lastSampleAt !== null) {
    const elapsedMs = Math.min(MAX_SAMPLE_GAP_MS, Math.max(0, now - history.lastSampleAt));
    const previous = history.tracks.find((track) => track.key === history.activeTrackKey);
    if (previous) previous.listenedSeconds += elapsedMs / 1000;
  }

  if (isPlaying && session && nextKey) {
    let track = history.tracks.find((item) => item.key === nextKey);
    if (!track) {
      track = {
        key: nextKey,
        title: session.title || "Untitled",
        artist: session.artist || "Unknown artist",
        album: session.album || "",
        appId: session.appId,
        playCount: 0,
        listenedSeconds: 0,
        lastPlayedAt: now,
      };
      history.tracks.unshift(track);
    }
    if (!history.wasPlaying || history.activeTrackKey !== nextKey) {
      track.playCount += 1;
      track.lastPlayedAt = now;
    }
    history.activeTrackKey = nextKey;
    history.wasPlaying = true;
  } else {
    history.activeTrackKey = null;
    history.wasPlaying = false;
  }

  history.lastSampleAt = now;
  history.tracks = history.tracks
    .sort((a, b) => b.lastPlayedAt - a.lastPlayedAt)
    .slice(0, MAX_TRACKS);
  writeHistory(history);
}

export function getListeningStats(): ListeningStats {
  const history = readHistory();
  const tracks = history.tracks;
  return {
    tracks,
    totalPlays: tracks.reduce((total, track) => total + track.playCount, 0),
    totalSeconds: Math.round(tracks.reduce((total, track) => total + track.listenedSeconds, 0)),
    uniqueArtists: new Set(tracks.map((track) => track.artist.toLocaleLowerCase())).size,
    recentTracks: [...tracks].sort((a, b) => b.lastPlayedAt - a.lastPlayedAt).slice(0, 8),
    topTracks: [...tracks].sort((a, b) =>
      b.listenedSeconds - a.listenedSeconds || b.playCount - a.playCount
    ).slice(0, 8),
  };
}

export function clearListeningHistory(): void {
  writeHistory(emptyHistory());
}
