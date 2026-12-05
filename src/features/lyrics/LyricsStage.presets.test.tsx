import { act, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LyricsStage } from "./LyricsStage";
import { LYRICS_MOTION_PRESETS } from "./lyricsMotions";
import { parseLrcContent } from "@/lib/lrcParser";
import type { LyricsClockAnchor } from "@/hooks/useLyricsEngine";

const parsedLyrics = parseLrcContent(
  "[00:00.00]<00:00.00>First <00:00.40>second <00:00.90>third<end:00:01.40>",
);

const clockAnchor: LyricsClockAnchor = {
  baseMs: 1_100,
  capturedAtMs: 1_000,
  playing: true,
  playbackRate: 1,
  trackKey: "preset-test",
};

let queuedFrames: FrameRequestCallback[] = [];
let nextFrameId = 0;

afterEach(() => {
  queuedFrames = [];
  nextFrameId = 0;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("desktop lyrics motion presets", () => {
  it.each(LYRICS_MOTION_PRESETS)(
    "$label applies its desktop word choreography",
    async ({ id }) => {
      queuedFrames = [];
      nextFrameId = 0;
      const scheduleFrame = (callback: FrameRequestCallback) => {
        queuedFrames.push(callback);
        nextFrameId += 1;
        return nextFrameId;
      };
      vi.stubGlobal("requestAnimationFrame", scheduleFrame);
      vi.stubGlobal("cancelAnimationFrame", vi.fn());
      vi.spyOn(window, "requestAnimationFrame").mockImplementation(scheduleFrame);
      vi.spyOn(window, "cancelAnimationFrame").mockImplementation(vi.fn());

      const { container, unmount } = render(
        <LyricsStage
          parsed={parsedLyrics}
          motionPreset={id}
          clockAnchor={clockAnchor}
          getPlaybackMs={() => 1_100}
          blurDepth
          wordSweep
          beatReactive
          motionIntensity={1}
          sizeScale="standard"
          alignment="center"
          reducedMotion={false}
          fullscreen
          desktopOneByOne
          starNodeSpacing={1}
        />,
      );

      await waitFor(() => expect(queuedFrames.length).toBeGreaterThan(0));
      act(() => {
        const frameCallbacks = queuedFrames.splice(0);
        for (const callback of frameCallbacks) callback(1_600);
      });

      const words = Array.from(
        container.querySelectorAll<HTMLElement>("[data-lyrics-stage] p span"),
      );
      expect(words).toHaveLength(3);
      expect(words.every((word) => word.style.transform.trim().length > 0)).toBe(true);
      expect(words.every((word) => word.style.visibility === "visible")).toBe(true);

      unmount();
    },
  );

  it("runs Fisheye Lens in the regular multi-line layout for line-timed lyrics", async () => {
    queuedFrames = [];
    nextFrameId = 0;
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
      queuedFrames.push(callback);
      nextFrameId += 1;
      return nextFrameId;
    });
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      queuedFrames.push(callback);
      nextFrameId += 1;
      return nextFrameId;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(vi.fn());

    const lineTimedLyrics = parseLrcContent(
      [
        "[00:01.00]Beneath the quiet sky, we come alive",
        "[00:08.00]When the morning comes",
      ].join("\n"),
    );
    expect(lineTimedLyrics.synced).toBe(true);
    expect(lineTimedLyrics.hasWordTiming).toBe(false);
    expect(lineTimedLyrics.lines[0]?.words).toHaveLength(1);

    const { container, unmount } = render(
      <LyricsStage
        parsed={lineTimedLyrics}
        motionPreset="lens-fisheye"
        clockAnchor={{ ...clockAnchor, baseMs: 4_500 }}
        getPlaybackMs={() => 4_500}
        blurDepth
        wordSweep
        beatReactive
        motionIntensity={1}
        sizeScale="standard"
        alignment="center"
        reducedMotion={false}
        fullscreen
        desktopOneByOne={false}
        starNodeSpacing={1}
      />,
    );

    await waitFor(() => expect(queuedFrames.length).toBeGreaterThan(0));
    act(() => {
      const frameCallbacks = queuedFrames.splice(0);
      for (const callback of frameCallbacks) callback(1_600);
    });

    const words = Array.from(
      container.querySelectorAll<HTMLElement>("[data-lyrics-stage] p span"),
    );
    expect(words.map((word) => word.textContent)).toEqual([
      "Beneath",
      "the",
      "quiet",
      "sky,",
      "we",
      "come",
      "alive",
    ]);
    expect(words.length).toBeGreaterThan(5);
    expect(words.every((word) => word.style.transform.trim().length > 0)).toBe(true);

    unmount();
  });

  it.each([true, false])(
    "animates Fisheye for plain unsynced lyrics in the %s layout using visual-only pacing",
    async (desktopOneByOne) => {
      queuedFrames = [];
      nextFrameId = 0;
      const scheduleFrame = (callback: FrameRequestCallback) => {
        queuedFrames.push(callback);
        nextFrameId += 1;
        return nextFrameId;
      };
      vi.stubGlobal("requestAnimationFrame", scheduleFrame);
      vi.stubGlobal("cancelAnimationFrame", vi.fn());
      vi.spyOn(window, "requestAnimationFrame").mockImplementation(scheduleFrame);
      vi.spyOn(window, "cancelAnimationFrame").mockImplementation(vi.fn());

      const plainLyrics = parseLrcContent("Under neon sky\nWe see stars");
      expect(plainLyrics.synced).toBe(false);

      const { container, unmount } = render(
        <LyricsStage
          parsed={plainLyrics}
          motionPreset="lens-fisheye"
          clockAnchor={{ ...clockAnchor, baseMs: 1_500 }}
          getPlaybackMs={() => 1_500}
          blurDepth
          wordSweep
          beatReactive
          motionIntensity={1}
          sizeScale="standard"
          alignment="center"
          reducedMotion={false}
          fullscreen
          desktopOneByOne={desktopOneByOne}
          starNodeSpacing={1}
        />,
      );

      await waitFor(() => expect(queuedFrames.length).toBeGreaterThan(0));
      act(() => {
        const frameCallbacks = queuedFrames.splice(0);
        for (const callback of frameCallbacks) callback(1_600);
      });

      const words = Array.from(
        container.querySelectorAll<HTMLElement>("[data-lyrics-stage] p span"),
      );
      expect(words.map((word) => word.textContent)).toEqual(["Under", "neon", "sky"]);
      expect(words.some((word) => word.style.transform.trim().length > 0)).toBe(true);
      expect(words.some((word) => word.style.visibility === "visible")).toBe(true);

      unmount();
    },
  );

  it("runs Fisheye Lens on ordinary line-timed lyrics without provider word timestamps", async () => {
    queuedFrames = [];
    nextFrameId = 0;
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
      queuedFrames.push(callback);
      nextFrameId += 1;
      return nextFrameId;
    });
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      queuedFrames.push(callback);
      nextFrameId += 1;
      return nextFrameId;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(vi.fn());

    const lineTimedLyrics = parseLrcContent(
      "[00:01.00]Under neon, lights fade away[line-end:00:06.00]",
    );
    expect(lineTimedLyrics.hasWordTiming).toBe(false);
    expect(lineTimedLyrics.lines[0]?.words).toHaveLength(1);

    const { container, unmount } = render(
      <LyricsStage
        parsed={lineTimedLyrics}
        motionPreset="lens-fisheye"
        clockAnchor={{ ...clockAnchor, baseMs: 5_500 }}
        getPlaybackMs={() => 5_500}
        blurDepth
        wordSweep
        beatReactive
        motionIntensity={1}
        sizeScale="standard"
        alignment="center"
        reducedMotion={false}
        fullscreen
        desktopOneByOne
        starNodeSpacing={1}
      />,
    );

    await waitFor(() => expect(queuedFrames.length).toBeGreaterThan(0));
    act(() => {
      const frameCallbacks = queuedFrames.splice(0);
      for (const callback of frameCallbacks) callback(1_600);
    });

    const words = Array.from(
      container.querySelectorAll<HTMLElement>("[data-lyrics-stage] p span"),
    );
    expect(words.map((word) => word.textContent)).toEqual([
      "Under",
      "neon,",
      "lights",
      "fade",
      "away",
    ]);
    expect(words.every((word) => word.style.visibility === "visible")).toBe(true);
    expect(words.every((word) => word.style.transform.trim().length > 0)).toBe(true);
    expect(new Set(words.map((word) => word.style.transform)).size).toBeGreaterThan(1);

    unmount();
  });

  it("runs Star Nodes word-to-word for ordinary line-synced lyrics without enhanced timestamps", async () => {
    queuedFrames = [];
    nextFrameId = 0;
    const scheduleFrame = (callback: FrameRequestCallback) => {
      queuedFrames.push(callback);
      nextFrameId += 1;
      return nextFrameId;
    };
    vi.stubGlobal("requestAnimationFrame", scheduleFrame);
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    vi.spyOn(window, "requestAnimationFrame").mockImplementation(scheduleFrame);
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(vi.fn());

    const lineTimedLyrics = parseLrcContent(
      "[00:01.00]Under neon, lights fade away[line-end:00:06.00]",
    );
    expect(lineTimedLyrics.synced).toBe(true);
    expect(lineTimedLyrics.hasWordTiming).toBe(false);
    expect(lineTimedLyrics.lines[0]?.words).toHaveLength(1);

    const { container, unmount } = render(
      <LyricsStage
        parsed={lineTimedLyrics}
        motionPreset="star-nodes"
        clockAnchor={{ ...clockAnchor, baseMs: 5_900 }}
        getPlaybackMs={() => 5_900}
        blurDepth
        wordSweep
        beatReactive
        motionIntensity={1}
        sizeScale="standard"
        alignment="center"
        reducedMotion={false}
        fullscreen
        desktopOneByOne
        starNodeSpacing={1}
      />,
    );

    await waitFor(() => expect(queuedFrames.length).toBeGreaterThan(0));
    act(() => {
      const frameCallbacks = queuedFrames.splice(0);
      for (const callback of frameCallbacks) callback(1_600);
    });

    const words = Array.from(
      container.querySelectorAll<HTMLElement>("[data-lyrics-stage] p span"),
    );
    expect(words.map((word) => word.textContent)).toEqual([
      "Under ",
      "neon, ",
      "lights ",
      "fade ",
      "away",
    ]);
    expect(words.every((word) => word.style.visibility === "visible")).toBe(true);
    expect(words.every((word) => word.style.transform.trim().length > 0)).toBe(true);
    expect(container.querySelector("[data-lyrics-stage] canvas")).not.toBeNull();

    unmount();
  });

  it("uses visual-only Star Nodes pacing for plain unsynced Japanese lyrics", async () => {
    queuedFrames = [];
    nextFrameId = 0;
    const scheduleFrame = (callback: FrameRequestCallback) => {
      queuedFrames.push(callback);
      nextFrameId += 1;
      return nextFrameId;
    };
    vi.stubGlobal("requestAnimationFrame", scheduleFrame);
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    vi.spyOn(window, "requestAnimationFrame").mockImplementation(scheduleFrame);
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(vi.fn());

    const plainLyrics = parseLrcContent("光の中で夢を見る");
    expect(plainLyrics.synced).toBe(false);

    const { container, unmount } = render(
      <LyricsStage
        parsed={plainLyrics}
        motionPreset="star-nodes"
        clockAnchor={{ ...clockAnchor, baseMs: 3_900 }}
        getPlaybackMs={() => 3_900}
        blurDepth
        wordSweep
        beatReactive
        motionIntensity={1}
        sizeScale="standard"
        alignment="center"
        reducedMotion={false}
        fullscreen
        desktopOneByOne
        starNodeSpacing={1}
      />,
    );

    await waitFor(() => expect(queuedFrames.length).toBeGreaterThan(0));
    act(() => {
      const frameCallbacks = queuedFrames.splice(0);
      for (const callback of frameCallbacks) callback(1_600);
    });

    const words = Array.from(
      container.querySelectorAll<HTMLElement>("[data-lyrics-stage] p span"),
    );
    expect(words.length).toBeGreaterThan(1);
    expect(words.every((word) => word.style.visibility === "visible")).toBe(true);
    expect(words.every((word) => word.style.transform.trim().length > 0)).toBe(true);

    unmount();
  });

});
