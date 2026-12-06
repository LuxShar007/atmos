import { beforeEach, describe, expect, it } from "vitest";
import { readListeningHistory } from "@/lib/listeningIntelligence";

describe("listeningIntelligence", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("normalizes legacy or non-string lastPlayedAt entries without throwing", () => {
    window.localStorage.setItem(
      "atmos.listening-intelligence.v1",
      JSON.stringify({
        tracks: [
          { key: "k1", title: "Song A", artist: "Artist", album: "", appId: "Spotify", plays: 2, seconds: 45, lastPlayedAt: 1700000000000 },
          { key: "k2", title: "Song B", artist: "Artist", album: "", appId: "Spotify", plays: "bad", seconds: null },
        ],
        days: [{ date: "2026-12-06", seconds: 120 }],
      }),
    );

    const history = readListeningHistory();
    expect(history.tracks).toHaveLength(2);
    expect(typeof history.tracks[0]!.lastPlayedAt).toBe("string");
    expect(history.tracks[1]!.lastPlayedAt).toBe("");
    expect(history.tracks[1]!.plays).toBe(0);
    expect(history.tracks[1]!.seconds).toBe(0);
  });
});
