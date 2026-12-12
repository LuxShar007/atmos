import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LyricsStage } from "@/features/lyrics/LyricsStage";
import { parseLrcContent } from "@/lib/lrcParser";
import type { LyricsClockAnchor } from "@/hooks/useLyricsEngine";

const WORD_TIMED_LRC = `
[00:01.00]<00:01.00>Neon <00:01.40>skyline <00:01.90>burning <00:02.40>bright
[00:04.00]<00:04.00>Midnight <00:04.50>echoes <00:05.00>fade <00:05.50>tonight
`;

const LINE_TIMED_LRC = `
[00:01.00]Neon skyline burning bright
[00:04.00]Midnight echoes fade tonight
`;

const TRACK_TWO_LRC = `
[00:01.00]Second track opening line
[00:05.00]Second track chorus line
`;

function makeAnchor(overrides: Partial<LyricsClockAnchor> = {}): LyricsClockAnchor {
  return {
    baseMs: 1500,
    capturedAtMs: 0,
    playing: true,
    playbackRate: 1,
    trackKey: "track-1",
    ...overrides,
  };
}

describe("Dual Lyrics Motion Experiences", () => {
  it("renders Experience A in word-timed mode when explicit word timestamps exist", () => {
    const parsed = parseLrcContent(WORD_TIMED_LRC);
    const { container } = render(
      <LyricsStage
        parsed={parsed}
        motionPreset="kinetic-typography"
        clockAnchor={makeAnchor({ baseMs: 1500, playing: false })}
        getPlaybackMs={() => 1500}
        blurDepth
        wordSweep
        beatReactive={false}
        motionIntensity={1}
        sizeScale="stage"
        alignment="center"
        reducedMotion={false}
      />,
    );

    const root = container.querySelector("[data-lyrics-experience='kinetic-typography']");
    expect(root).not.toBeNull();
    expect(root?.getAttribute("data-kinetic-mode")).toBe("word-timed");
    expect(screen.getByText("Neon")).toBeInTheDocument();
    expect(screen.getByText("skyline")).toBeInTheDocument();
  });

  it("uses graceful line-level fallback when source lacks word timestamps", () => {
    const parsed = parseLrcContent(LINE_TIMED_LRC);
    const { container } = render(
      <LyricsStage
        parsed={parsed}
        motionPreset="kinetic-typography"
        clockAnchor={makeAnchor({ baseMs: 1500, playing: false })}
        getPlaybackMs={() => 1500}
        blurDepth
        wordSweep
        beatReactive={false}
        motionIntensity={1}
        sizeScale="standard"
        alignment="left"
        reducedMotion={false}
      />,
    );

    const root = container.querySelector("[data-lyrics-experience='kinetic-typography']");
    expect(root?.getAttribute("data-kinetic-mode")).toBe("line-timed");
    expect(screen.getByText("Neon skyline burning bright")).toBeInTheDocument();
  });

  it("handles seeking and track changes immediately", () => {
    const parsed1 = parseLrcContent(LINE_TIMED_LRC);
    const parsed2 = parseLrcContent(TRACK_TWO_LRC);

    const { rerender } = render(
      <LyricsStage
        parsed={parsed1}
        motionPreset="kinetic-typography"
        clockAnchor={makeAnchor({ baseMs: 1500, playing: false })}
        getPlaybackMs={() => 1500}
        blurDepth
        wordSweep
        beatReactive={false}
        motionIntensity={1}
        sizeScale="standard"
        alignment="center"
        reducedMotion={false}
      />,
    );
    expect(screen.getByText("Neon skyline burning bright")).toBeInTheDocument();

    // Seek to second line
    rerender(
      <LyricsStage
        parsed={parsed1}
        motionPreset="kinetic-typography"
        clockAnchor={makeAnchor({ baseMs: 4200, playing: false })}
        getPlaybackMs={() => 4200}
        blurDepth
        wordSweep
        beatReactive={false}
        motionIntensity={1}
        sizeScale="standard"
        alignment="center"
        reducedMotion={false}
      />,
    );
    expect(screen.getByText("Midnight echoes fade tonight")).toBeInTheDocument();

    // Switch track
    rerender(
      <LyricsStage
        parsed={parsed2}
        motionPreset="kinetic-typography"
        clockAnchor={makeAnchor({ baseMs: 1200, trackKey: "track-2", playing: false })}
        getPlaybackMs={() => 1200}
        blurDepth
        wordSweep
        beatReactive={false}
        motionIntensity={1}
        sizeScale="standard"
        alignment="center"
        reducedMotion={false}
      />,
    );
    expect(screen.getByText("Second track opening line")).toBeInTheDocument();
  });

  it("applies LRC offsets to word-level animation in both modern experiences", () => {
    const offsetLrc = `
[offset:2000]
[00:01.00]<00:01.00>Neon <00:02.00>skyline <00:03.00>burning
`;
    const parsed = parseLrcContent(offsetLrc);
    const anchor = makeAnchor({ baseMs: 1200, playing: false });

    const kinetic = render(
      <LyricsStage
        parsed={parsed}
        motionPreset="kinetic-typography"
        clockAnchor={anchor}
        getPlaybackMs={() => 1200}
        blurDepth
        wordSweep
        beatReactive={false}
        motionIntensity={1}
        sizeScale="standard"
        alignment="center"
        reducedMotion={false}
      />,
    );
    expect(screen.getByText("skyline").style.opacity).toBe("0.86");
    kinetic.unmount();

    const apple = render(
      <LyricsStage
        parsed={parsed}
        motionPreset="reference-b-experience"
        clockAnchor={anchor}
        getPlaybackMs={() => 1200}
        blurDepth
        wordSweep
        beatReactive={false}
        motionIntensity={1}
        sizeScale="standard"
        alignment="center"
        reducedMotion={false}
      />,
    );
    expect(screen.getByText("skyline").style.opacity).toBe("0.96");
    apple.unmount();
  });

  it("suspends rAF on pause, reducedMotion, suspended, and cleans up on unmount", () => {
    const rafSpy = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation(() => 42);
    const cancelSpy = vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});

    const parsed = parseLrcContent(WORD_TIMED_LRC);

    const { rerender, unmount } = render(
      <LyricsStage
        parsed={parsed}
        motionPreset="kinetic-typography"
        clockAnchor={makeAnchor({ playing: true })}
        getPlaybackMs={() => 1500}
        blurDepth
        wordSweep
        beatReactive={false}
        motionIntensity={1}
        sizeScale="standard"
        alignment="center"
        reducedMotion={false}
        suspended={false}
      />,
    );
    expect(rafSpy).toHaveBeenCalled();

    rafSpy.mockClear();
    rerender(
      <LyricsStage
        parsed={parsed}
        motionPreset="kinetic-typography"
        clockAnchor={makeAnchor({ playing: false })}
        getPlaybackMs={() => 1500}
        blurDepth
        wordSweep
        beatReactive={false}
        motionIntensity={1}
        sizeScale="standard"
        alignment="center"
        reducedMotion={false}
        suspended={false}
      />,
    );
    expect(cancelSpy).toHaveBeenCalledWith(42);
    expect(rafSpy).not.toHaveBeenCalled();

    // Reduced motion and suspended also avoid scheduling rAF
    rerender(
      <LyricsStage
        parsed={parsed}
        motionPreset="kinetic-typography"
        clockAnchor={makeAnchor({ playing: true })}
        getPlaybackMs={() => 1500}
        blurDepth
        wordSweep
        beatReactive={false}
        motionIntensity={1}
        sizeScale="standard"
        alignment="center"
        reducedMotion
        suspended
      />,
    );
    expect(rafSpy).not.toHaveBeenCalled();

    unmount();
    rafSpy.mockRestore();
    cancelSpy.mockRestore();
  });

  it("renders Experience B (Apple-Style Lyrics) with word-timed stack, line fallback, and rAF suspension", () => {
    const rafSpy = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation(() => 77);
    const cancelSpy = vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});

    const wordParsed = parseLrcContent(WORD_TIMED_LRC);
    const lineParsed = parseLrcContent(LINE_TIMED_LRC);

    const { container, rerender, unmount } = render(
      <LyricsStage
        parsed={wordParsed}
        motionPreset="reference-b-experience"
        clockAnchor={makeAnchor({ baseMs: 1500, playing: true })}
        getPlaybackMs={() => 1500}
        blurDepth
        wordSweep
        beatReactive={false}
        motionIntensity={1}
        sizeScale="stage"
        alignment="left"
        reducedMotion={false}
      />,
    );

    const appleRoot = container.querySelector("[data-lyrics-experience='apple-style']");
    expect(appleRoot).not.toBeNull();
    expect(appleRoot?.getAttribute("data-apple-mode")).toBe("word-timed");
    expect(screen.getByText("Neon")).toBeInTheDocument();
    expect(screen.getByText("Midnight echoes fade tonight")).toBeInTheDocument();
    expect(rafSpy).toHaveBeenCalled();

    // Line-timed fallback + reducedMotion stops rAF
    rafSpy.mockClear();
    rerender(
      <LyricsStage
        parsed={lineParsed}
        motionPreset="reference-b-experience"
        clockAnchor={makeAnchor({ baseMs: 1500, playing: true })}
        getPlaybackMs={() => 1500}
        blurDepth
        wordSweep
        beatReactive={false}
        motionIntensity={1}
        sizeScale="standard"
        alignment="center"
        reducedMotion
        suspended
      />,
    );
    expect(cancelSpy).toHaveBeenCalledWith(77);
    expect(rafSpy).not.toHaveBeenCalled();
    expect(
      container.querySelector("[data-lyrics-experience='apple-style']")?.getAttribute("data-apple-mode"),
    ).toBe("line-timed");
    expect(
      container
        .querySelector("[data-lyrics-experience='apple-style']")
        ?.getAttribute("data-apple-suspended"),
    ).toBe("true");

    unmount();
    rafSpy.mockRestore();
    cancelSpy.mockRestore();
  });
});
