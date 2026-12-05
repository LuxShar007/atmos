import { beforeEach, describe, expect, it } from "vitest";
import {
  clearListeningHistory,
  getListeningStats,
  recordListeningSnapshot,
} from "@/lib/listeningHistory";
import type { MediaState } from "@/types/contracts";

function media(status: "playing" | "paused", title = "Midnight City"): MediaState {
  return {
    availability: "available",
    statusMessage: null,
    activeSession: {
      sessionId: "session-1",
      appId: "spotify",
      title,
      artist: "M83",
      album: "Hurry Up, We're Dreaming",
      playbackStatus: status,
      isCurrent: true,
    },
    sessions: [],
    artworkDataUrl: null,
    positionSecs: 0,
    durationSecs: 240,
    playbackRate: 1,
    capabilities: { canPlay: true, canPause: true, canNext: true, canPrevious: true },
  };
}

describe("listening history", () => {
  beforeEach(() => {
    window.localStorage.clear();
    clearListeningHistory();
  });

  it("records a track once when playback starts and accumulates elapsed listening time", () => {
    recordListeningSnapshot(media("playing"), 1_000);
    recordListeningSnapshot(media("playing"), 11_000);
    recordListeningSnapshot(media("paused"), 21_000);

    const stats = getListeningStats();
    expect(stats.totalPlays).toBe(1);
    expect(stats.totalSeconds).toBe(20);
    expect(stats.uniqueArtists).toBe(1);
    expect(stats.tracks[0]?.title).toBe("Midnight City");
  });

  it("counts a new play when the active track changes", () => {
    recordListeningSnapshot(media("playing", "First Track"), 1_000);
    recordListeningSnapshot(media("playing", "Second Track"), 6_000);

    const stats = getListeningStats();
    expect(stats.totalPlays).toBe(2);
    expect(stats.tracks).toHaveLength(2);
    expect(stats.totalSeconds).toBe(5);
  });

  it("caps elapsed time after missed media events", () => {
    recordListeningSnapshot(media("playing"), 1_000);
    recordListeningSnapshot(media("paused"), 120_000);

    expect(getListeningStats().totalSeconds).toBe(30);
  });

  it("does not count paused snapshots as plays", () => {
    recordListeningSnapshot(media("paused"), 1_000);
    expect(getListeningStats().totalPlays).toBe(0);
  });
});
