import { describe, expect, it } from "vitest";
import { createLyricsContrastPalette } from "@/features/lyrics/lyricsContrast";

describe("createLyricsContrastPalette", () => {
  it("uses light lyrics over dark cover art", () => {
    expect(createLyricsContrastPalette(["#171B3A"]).foreground).toBe("#F8FAFC");
  });

  it("uses dark lyrics over bright cover art", () => {
    expect(createLyricsContrastPalette(["#F2D7A1"]).foreground).toBe("#111827");
  });

  it("falls back to a readable default when no artwork palette exists", () => {
    expect(createLyricsContrastPalette([]).foreground).toBe("#F8FAFC");
  });

  it("creates a contrasting accent when the palette permits it", () => {
    const palette = createLyricsContrastPalette(["#273B88"]);
    expect(palette.accent).not.toBe("#273B88");
  });

  it("chooses the foreground with the stronger worst-case contrast on mixed covers", () => {
    const palette = createLyricsContrastPalette(["#F0F0F0", "#555555", "#8A7654"]);
    expect(palette.foreground).toBe("#111827");
  });

  it("ignores malformed swatches without losing a valid palette", () => {
    expect(createLyricsContrastPalette(["not-a-colour", "#171B3A"]).foreground).toBe("#F8FAFC");
  });
});
