import { describe, expect, it } from "vitest";
import { resolveWallpaperShowcaseMode } from "./wallpaperShowcaseMode";

describe("resolveWallpaperShowcaseMode", () => {
  it("preserves the lyrics and explicitly selected video showcases", () => {
    expect(resolveWallpaperShowcaseMode("lyrics", false)).toBe("lyrics");
    expect(resolveWallpaperShowcaseMode("video", false)).toBe("video");
  });

  it("normalizes saved Cover Art and Vinyl modes to Stage or Lyrics", () => {
    expect(resolveWallpaperShowcaseMode("cover-art", false)).toBe("none");
    expect(resolveWallpaperShowcaseMode("vinyl", false)).toBe("none");
    expect(resolveWallpaperShowcaseMode("cover-art", true)).toBe("lyrics");
    expect(resolveWallpaperShowcaseMode("vinyl", true)).toBe("lyrics");
  });

  it("uses lyrics toggle when showcase mode is Off", () => {
    expect(resolveWallpaperShowcaseMode("none", true)).toBe("lyrics");
    expect(resolveWallpaperShowcaseMode("none", false)).toBe("none");
  });
});
