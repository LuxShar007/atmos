import { describe, expect, it } from "vitest";
import { createLyricsContrastPalette } from "@/features/lyrics/lyricsContrast";

describe("createLyricsContrastPalette", () => {
  it("uses light lyrics over dark cover art", () => {
    const palette = createLyricsContrastPalette(["#171B3A"]);
    expect(palette.foreground).toBe("#F8FAFC");
  });

  it("uses dark lyrics over bright cover art", () => {
    const palette = createLyricsContrastPalette(["#F2D7A1"]);
    expect(palette.foreground).toBe("#111827");
  });

  it("falls back to a readable default when no artwork palette exists", () => {
    expect(createLyricsContrastPalette([]).foreground).toBe("#F8FAFC");
  });

  it("creates an accent distinct from a saturated cover color when contrast permits", () => {
    const palette = createLyricsContrastPalette(["#273B88"]);
    expect(palette.accent).not.toBe("#273B88");
  });
});
