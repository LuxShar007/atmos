import { describe, expect, it } from "vitest";
import {
  estimatePlaybackMs,
  reconcileLyricsClockAnchor,
  type LyricsClockAnchor,
} from "./useLyricsEngine";

describe("useLyricsEngine timeline synchronization", () => {
  it("detects forward and backward seeks while playing", () => {
    const start: LyricsClockAnchor = {
      baseMs: 10_000,
      capturedAtMs: 1_000,
      playing: true,
      playbackRate: 1,
      trackKey: "s1::Song A::Artist",
    };

    // 2s later, estimated is 12_000ms; user seeks to 45_000ms
    const seekedFwd = reconcileLyricsClockAnchor(
      start,
      45_000,
      true,
      1,
      "s1::Song A::Artist",
      3_000,
      180,
    );
    expect(seekedFwd.baseMs).toBe(45_000);
    expect(seekedFwd.capturedAtMs).toBe(3_000);

    // 1s later, user seeks backward to 5_000ms
    const seekedBack = reconcileLyricsClockAnchor(
      seekedFwd,
      5_000,
      true,
      1,
      "s1::Song A::Artist",
      4_000,
      180,
    );
    expect(seekedBack.baseMs).toBe(5_000);
    expect(seekedBack.capturedAtMs).toBe(4_000);
  });

  it("re-anchors short backward seeks instead of treating them as stale reports", () => {
    const start: LyricsClockAnchor = {
      baseMs: 60_000,
      capturedAtMs: 1_000,
      playing: true,
      playbackRate: 1,
      trackKey: "s1::Song A::Artist",
    };

    // A 500ms backward seek is below the 1.5s major-seek threshold.
    const seeked = reconcileLyricsClockAnchor(
      start,
      59_500,
      true,
      1,
      "s1::Song A::Artist",
      1_350,
      180,
    );
    expect(seeked.baseMs).toBe(59_500);
    expect(seeked.capturedAtMs).toBe(1_350);
  });

  it("ignores intermittent stale position reports while playing", () => {
    const start: LyricsClockAnchor = {
      baseMs: 30_000,
      capturedAtMs: 1_000,
      playing: true,
      playbackRate: 1,
      trackKey: "s1::Song A::Artist",
    };

    // 1.2s later, OS still reports 30_000ms (intermittent SMTC lag)
    const next = reconcileLyricsClockAnchor(
      start,
      30_000,
      true,
      1,
      "s1::Song A::Artist",
      2_200,
      180,
    );
    expect(next).toBe(start);
    expect(estimatePlaybackMs(next, 2_200, 180)).toBe(31_200);
  });

  it("preserves estimated position on pause when OS position is stale, and resumes cleanly", () => {
    const playing: LyricsClockAnchor = {
      baseMs: 20_000,
      capturedAtMs: 1_000,
      playing: true,
      playbackRate: 1,
      trackKey: "s1::Song A::Artist",
    };

    // Paused after 1.1s while OS still reports 20_000ms
    const paused = reconcileLyricsClockAnchor(
      playing,
      20_000,
      false,
      1,
      "s1::Song A::Artist",
      2_100,
      180,
    );
    expect(paused.playing).toBe(false);
    expect(paused.baseMs).toBe(21_100);
    expect(estimatePlaybackMs(paused, 9_000, 180)).toBe(21_100);

    // Resumed at 21_100ms
    const resumed = reconcileLyricsClockAnchor(
      paused,
      21_100,
      true,
      1,
      "s1::Song A::Artist",
      9_500,
      180,
    );
    expect(resumed.playing).toBe(true);
    expect(estimatePlaybackMs(resumed, 10_500, 180)).toBe(22_100);
  });

  it("resets anchor immediately on track change and scales by playbackRate", () => {
    const trackA: LyricsClockAnchor = {
      baseMs: 90_000,
      capturedAtMs: 5_000,
      playing: true,
      playbackRate: 1.5,
      trackKey: "s1::Song A::Artist",
    };
    expect(estimatePlaybackMs(trackA, 7_000, 200)).toBe(93_000);

    const trackB = reconcileLyricsClockAnchor(
      trackA,
      0,
      true,
      1.25,
      "s1::Song B::Artist",
      8_000,
      210,
    );
    expect(trackB.trackKey).toBe("s1::Song B::Artist");
    expect(trackB.baseMs).toBe(0);
    expect(trackB.playbackRate).toBe(1.25);
    expect(estimatePlaybackMs(trackB, 12_000, 210)).toBe(5_000);
  });
});
