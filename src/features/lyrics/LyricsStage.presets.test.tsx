import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LyricsStage } from "@/features/lyrics/LyricsStage";
import { LYRICS_MOTION_PRESETS } from "@/features/lyrics/lyricsMotions";
import { parseLrcContent } from "@/lib/lrcParser";
import type { LyricsClockAnchor } from "@/hooks/useLyricsEngine";

vi.mock("@/features/lyrics/LyricsEffectLayer", () => ({
  LyricsEffectLayer: () => null,
}));

const PARSED = parseLrcContent("[00:01.00]Atmos reliability lyric");
const ANCHOR: LyricsClockAnchor = {
  baseMs: 1500,
  capturedAtMs: 0,
  playing: false,
  playbackRate: 1,
  trackKey: "atmos-lyrics-preset-audit",
};

afterEach(() => cleanup());

describe("Lyrics motion preset coverage", () => {
  it("suspends decorative cloud motion while the lyrics surface is inactive", () => {
    const { container, rerender } = render(
      <LyricsEffectLayer
        motionPreset="cloud-drift"
        motionIntensity={1}
        reducedMotion={false}
        suspended={false}
      />,
    );
    expect(container.querySelectorAll(".atmos-cloud-puff")).toHaveLength(3);

    rerender(
      <LyricsEffectLayer
        motionPreset="cloud-drift"
        motionIntensity={1}
        reducedMotion={false}
        suspended
      />,
    );
    expect(container.querySelectorAll(".atmos-cloud-puff")).toHaveLength(0);
  });

  it("registers every typed preset exactly once", () => {
    const ids = LYRICS_MOTION_PRESETS.map((preset) => preset.id);
    expect(ids).toHaveLength(26);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each(LYRICS_MOTION_PRESETS.map((preset) => [preset.id, preset.label] as const))(
    "renders lyric content for %s (%s)",
    (presetId) => {
      const { container } = render(
        <LyricsStage
          parsed={PARSED}
          motionPreset={presetId}
          clockAnchor={ANCHOR}
          getPlaybackMs={() => 1500}
          blurDepth={false}
          wordSweep={false}
          beatReactive={false}
          motionIntensity={1}
          sizeScale="standard"
          alignment="center"
          reducedMotion
          suspended
          fullscreen
        />,
      );

      expect(screen.getByText("Atmos reliability lyric")).toBeInTheDocument();
      if (presetId === "kinetic-typography") {
        expect(container.querySelector('[data-lyrics-experience="kinetic-typography"]')).not.toBeNull();
      } else if (presetId === "reference-b-experience") {
        expect(container.querySelector('[data-lyrics-experience="apple-style"]')).not.toBeNull();
      }
    },
  );
});
