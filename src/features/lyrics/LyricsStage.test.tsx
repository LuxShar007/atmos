import { render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LyricsStage } from "@/features/lyrics/LyricsStage";
import { LYRICS_MOTION_PRESETS } from "@/features/lyrics/lyricsMotions";
import { parseLrcContent } from "@/lib/lrcParser";
import type { LyricsClockAnchor } from "@/hooks/useLyricsEngine";

const parsedPlainText = parseLrcContent(
  "Neon skyline burning bright\nMidnight echoes fade tonight",
);

const anchor: LyricsClockAnchor = {
  baseMs: 1_000,
  capturedAtMs: 0,
  playing: false,
  playbackRate: 1,
  trackKey: "plain-text-motion-regression",
};

const sharedProps = {
  parsed: parsedPlainText,
  clockAnchor: anchor,
  getPlaybackMs: () => 1_000,
  blurDepth: true,
  wordSweep: true,
  beatReactive: false,
  motionIntensity: 1,
  sizeScale: "standard" as const,
  alignment: "center" as const,
  reducedMotion: false,
  suspended: false,
};

describe("LyricsStage plain-text motion timeline", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("uses the parser's estimated timeline for imported plain-text lyrics", () => {
    expect(parsedPlainText.synced).toBe(false);
    expect(parsedPlainText.lines[0]?.words.length).toBeGreaterThan(1);
  });

  it("applies a live word transform to an estimated plain-text word", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);

    const { container, unmount } = render(
      <LyricsStage {...sharedProps} motionPreset="spring-wave" />,
    );
    const firstWord = container.querySelector("p span") as HTMLSpanElement | null;

    await waitFor(() => {
      expect(firstWord?.style.transform).toContain("translate3d");
    });

    unmount();
  });

  for (const preset of LYRICS_MOTION_PRESETS.filter(
    ({ id }) => id !== "kinetic-typography" && id !== "reference-b-experience",
  )) {
    it(`renders animated word elements for plain text with ${preset.label}`, () => {
      vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);

      const { container, unmount } = render(
        <LyricsStage {...sharedProps} motionPreset={preset.id} />,
      );

      const renderedWords = Array.from(container.querySelectorAll("p span")).map((node) =>
        node.textContent?.trim(),
      );

      // The active line must render the estimated word spans. A static <p> fallback
      // bypasses every word-level choreography preset, even though the parser created
      // usable estimated timestamps for this plain-text source.
      expect(renderedWords).toContain("Neon");
      expect(renderedWords).toContain("bright");

      unmount();
    });
  }

  it("keeps Kinetic Typography on its line-timed fallback for plain text", () => {
    const { container, unmount } = render(
      <LyricsStage {...sharedProps} motionPreset="kinetic-typography" />,
    );

    expect(
      container.querySelector('[data-lyrics-experience="kinetic-typography"][data-kinetic-mode="line-timed"]'),
    ).not.toBeNull();
    expect(container.textContent).toContain("Neon skyline burning bright");

    unmount();
  });

  it("keeps Apple-Style Lyrics on its line-timed fallback for plain text", () => {
    const { container, unmount } = render(
      <LyricsStage {...sharedProps} motionPreset="reference-b-experience" />,
    );

    expect(
      container.querySelector('[data-lyrics-experience="apple-style"][data-apple-mode="line-timed"]'),
    ).not.toBeNull();
    expect(container.textContent).toContain("Neon skyline burning bright");

    unmount();
  });
});
