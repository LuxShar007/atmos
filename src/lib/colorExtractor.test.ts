import { describe, expect, it } from "vitest";
import { computeDominantColors } from "@/lib/colorExtractor";
import { formatDurationSeconds, formatFriendlyAppName } from "@/lib/formatters";

describe("colorExtractor & formatters", () => {
  it("extracts dominant chromatic colors while skipping black and white", () => {
    // 2 near-black pixels, 2 near-white pixels, 4 violet pixels (#7C5CFF)
    const pixels = new Uint8ClampedArray([
      4, 4, 4, 255,
      252, 252, 252, 255,
      124, 92, 255, 255,
      124, 92, 255, 255,
      124, 92, 255, 255,
      124, 92, 255, 255,
    ]);
    const palette = computeDominantColors(pixels);
    expect(palette.length).toBeGreaterThan(0);
    expect(palette[0]).toMatch(/^#[0-9A-F]{6}$/);
  });

  it("formats media durations and app identifiers safely", () => {
    expect(formatDurationSeconds(null)).toBe("--:--");
    expect(formatDurationSeconds(185)).toBe("3:05");
    expect(formatDurationSeconds(3661)).toBe("1:01:01");
    expect(formatFriendlyAppName("Spotify.exe")).toBe("Spotify");
    expect(formatFriendlyAppName("msedge.exe")).toBe("Microsoft Edge");
  });
});
