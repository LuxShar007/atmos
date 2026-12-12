import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as bridge from "@/services/tauriBridge";
import type { MediaState, TrackLyricsLookupResult, TrackLyricsRecord } from "@/types/contracts";
import { useLyricsEngine } from "./useLyricsEngine";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function mediaFor(sessionId: string, title: string): MediaState {
  return {
    availability: "available",
    statusMessage: null,
    activeSession: {
      sessionId,
      title,
      artist: "Atmos Test Artist",
      album: "Reliability Suite",
      appId: "test-player",
      playbackStatus: "playing",
    },
    sessions: [],
    artworkDataUrl: null,
    positionSecs: 0,
    durationSecs: 180,
    playbackRate: 1,
    capabilities: {
      canPlay: true,
      canPause: true,
      canNext: true,
      canPrevious: true,
      canSeek: true,
    },
  } as unknown as MediaState;
}

function recordFor(title: string): TrackLyricsRecord {
  return {
    trackKey: `Atmos Test Artist - ${title}`,
    title,
    artist: "Atmos Test Artist",
    rawLrc: `[00:01.00]${title} lyric`,
    source: "test",
    offsetMs: 0,
    updatedAt: "2026-12-12T00:00:00.000Z",
  };
}

describe("useLyricsEngine track request ordering", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("does not let an older track lookup overwrite the currently selected song", async () => {
    const songA = deferred<TrackLyricsLookupResult>();
    const songB = deferred<TrackLyricsLookupResult>();
    const lookup = vi.spyOn(bridge, "getTrackLyrics").mockImplementation(({ title }) =>
      title === "Song A" ? songA.promise : songB.promise,
    );

    const { result, rerender } = renderHook(
      ({ media }: { media: MediaState }) => useLyricsEngine(media),
      { initialProps: { media: mediaFor("session-a", "Song A") } },
    );

    await waitFor(() => expect(lookup).toHaveBeenCalledTimes(1));

    rerender({ media: mediaFor("session-b", "Song B") });
    await waitFor(() => expect(lookup).toHaveBeenCalledTimes(2));

    await act(async () => {
      songB.resolve({ record: recordFor("Song B"), message: null });
      await songB.promise;
    });

    await waitFor(() => {
      expect(result.current.record?.title).toBe("Song B");
      expect(result.current.parsed?.lines[0]?.text).toBe("Song B lyric");
      expect(result.current.loading).toBe(false);
    });

    // Resolve the old IPC request last. Its result must be ignored.
    await act(async () => {
      songA.resolve({ record: recordFor("Song A"), message: null });
      await songA.promise;
    });

    expect(result.current.record?.title).toBe("Song B");
    expect(result.current.parsed?.lines[0]?.text).toBe("Song B lyric");
    expect(result.current.loading).toBe(false);
  });

  it("does not apply a failed stale request to the new track status", async () => {
    const songA = deferred<TrackLyricsLookupResult>();
    const songB = deferred<TrackLyricsLookupResult>();
    const lookup = vi.spyOn(bridge, "getTrackLyrics").mockImplementation(({ title }) =>
      title === "Song A" ? songA.promise : songB.promise,
    );

    const { result, rerender } = renderHook(
      ({ media }: { media: MediaState }) => useLyricsEngine(media),
      { initialProps: { media: mediaFor("session-a", "Song A") } },
    );

    await waitFor(() => expect(lookup).toHaveBeenCalledTimes(1));
    rerender({ media: mediaFor("session-b", "Song B") });
    await waitFor(() => expect(lookup).toHaveBeenCalledTimes(2));

    await act(async () => {
      songB.resolve({ record: recordFor("Song B"), message: "Local lyrics found." });
      await songB.promise;
    });
    await waitFor(() => expect(result.current.statusMessage).toBe("Local lyrics found."));

    await act(async () => {
      songA.reject(new Error("Stale lookup failed"));
      await songA.promise.catch(() => undefined);
    });

    expect(result.current.record?.title).toBe("Song B");
    expect(result.current.statusMessage).toBe("Local lyrics found.");
    expect(result.current.loading).toBe(false);
  });
});
