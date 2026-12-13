import { describe, expect, it } from "vitest";
import { resolveCoverVisualMode } from "./coverVisualMode";

describe("resolveCoverVisualMode", () => {
  it("keeps Off authoritative even when Apple Motion is enabled and a song is playing", () => {
    expect(resolveCoverVisualMode({
      selectedStyle: "none",
      showcaseMode: "none",
      appleMotionArtworkEnabled: true,
      isPlaying: true,
    })).toBe("none");
  });

  it("does not replace Oil Paint or Retro with unprocessed Apple Motion artwork", () => {
    for (const selectedStyle of ["oil-paint", "retro"] as const) {
      expect(resolveCoverVisualMode({
        selectedStyle,
        showcaseMode: "none",
        appleMotionArtworkEnabled: true,
        isPlaying: true,
      })).toBe(selectedStyle);
    }
  });

  it("uses Apple Motion only when the animated cover style is explicitly selected", () => {
    expect(resolveCoverVisualMode({
      selectedStyle: "animated-cover",
      showcaseMode: "none",
      appleMotionArtworkEnabled: true,
      isPlaying: true,
    })).toBe("apple-motion");
    expect(resolveCoverVisualMode({
      selectedStyle: "animated-cover",
      showcaseMode: "none",
      appleMotionArtworkEnabled: true,
      isPlaying: false,
    })).toBe("animated-cover");
  });

  it("keeps ASCII as an explicit selectable cover-art renderer", () => {
    expect(resolveCoverVisualMode({
      selectedStyle: "ascii",
      showcaseMode: "none",
      appleMotionArtworkEnabled: true,
      isPlaying: true,
    })).toBe("ascii");
  });

  it("keeps the separate video showcase mode independent", () => {
    expect(resolveCoverVisualMode({
      selectedStyle: "none",
      showcaseMode: "video",
      appleMotionArtworkEnabled: true,
      isPlaying: true,
    })).toBe("motion-video");
  });
});
