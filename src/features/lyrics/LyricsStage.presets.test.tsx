import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LyricsStage } from "@/features/lyrics/LyricsStage";
import { LYRICS_MOTION_PRESETS } from "@/features/lyrics/lyricsMotions";
import { parseLrcContent } from "@/lib/lrcParser";
import type { LyricsClockAnchor } from "@/hooks/useLyricsEngine";

const parsed = parseLrcContent(`
[00:01.00]<00:01.00>Neon <00:01.35>skyline <00:01.85>burning <00:02.35>bright
[00:04.00]<00:04.00>Midnight <00:04.45>echoes <00:04.95>fade <00:05.45>tonight
`);

const anchor: LyricsClockAnchor = {
  baseMs: 1_600,
  capturedAtMs: 0,
  playing: false,
  playbackRate: 1,
  trackKey: "lyrics-preset-smoke",
};

describe("Lyrics motion preset coverage", () => {
  for (const preset of LYRICS_MOTION_PRESETS) {
    it(`renders ${preset.label} without throwing`, () => {
      const { container, unmount } = render(
        <LyricsStage
          parsed={parsed}
          motionPreset={preset.id}
          clockAnchor={anchor}
          getPlaybackMs={() => 1_600}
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

      expect(container.firstChild).not.toBeNull();
      expect(container.textContent).toContain("Neon");
      unmount();
    });
  }
});
