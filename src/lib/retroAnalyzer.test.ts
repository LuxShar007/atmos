import { describe, expect, it } from "vitest";
import { analyzeRgbaBufferForRetro } from "@/lib/retroAnalyzer";

function makeBuffer(
  width: number,
  height: number,
  paint: (x: number, y: number) => [number, number, number],
): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [r, g, b] = paint(x, y);
      const idx = (y * width + x) * 4;
      buf[idx] = r;
      buf[idx + 1] = g;
      buf[idx + 2] = b;
      buf[idx + 3] = 255;
    }
  }
  return buf;
}

describe("retroAnalyzer across artwork archetypes", () => {
  it("protects central subject in portrait artwork", () => {
    const buf = makeBuffer(32, 32, (x, y) => {
      const inCenter = x >= 9 && x <= 23 && y >= 7 && y <= 24;
      if (inCenter && x % 3 === 0) return [225, 175, 155];
      if (inCenter) return [60, 42, 48];
      return [18, 16, 24];
    });
    const res = analyzeRgbaBufferForRetro(buf, 32, 32);
    expect(res.centerSubjectStrength).toBeGreaterThan(0.5);
    expect(res.adaptiveWarpScale).toBeLessThan(0.95);
  });

  it("grounds highlights on bright artwork and boosts them on dark artwork", () => {
    const bright = makeBuffer(24, 24, () => [242, 236, 224]);
    const dark = makeBuffer(24, 24, () => [16, 14, 24]);

    const brightRes = analyzeRgbaBufferForRetro(bright, 24, 24);
    const darkRes = analyzeRgbaBufferForRetro(dark, 24, 24);

    expect(brightRes.meanLuma).toBeGreaterThan(0.8);
    expect(brightRes.adaptiveHighlightBoost).toBeLessThan(1.0);
    expect(darkRes.meanLuma).toBeLessThan(0.15);
    expect(darkRes.adaptiveHighlightBoost).toBeGreaterThan(1.1);
  });

  it("uses white primary and graphite secondary for monochrome cover artwork", () => {
    const monochrome = makeBuffer(24, 24, (x, y) => {
      const value = x < 12 ? 248 - (y % 4) * 2 : 44 + (y % 5) * 2;
      return [value, value, value];
    });
    const res = analyzeRgbaBufferForRetro(monochrome, 24, 24);

    expect(res.primaryRgb[0]).toBeGreaterThan(0.94);
    expect(res.primaryRgb[1]).toBeGreaterThan(0.93);
    expect(res.secondaryRgb[0]).toBeLessThan(0.4);
    expect(res.secondaryRgb[1]).toBeLessThan(0.4);
  });

  it("allows richer liquid flow on smooth abstract artwork", () => {
    const abstractBuf = makeBuffer(32, 32, (x, y) => [
      Math.round((x / 31) * 180 + 30),
      Math.round((y / 31) * 90 + 40),
      190,
    ]);
    const res = analyzeRgbaBufferForRetro(abstractBuf, 32, 32);
    expect(res.edgeDensity).toBeLessThan(0.25);
    expect(res.adaptiveWarpScale).toBeGreaterThan(0.95);
  });

  it("handles landscape horizon structure and extracts dominant color", () => {
    const landscape = makeBuffer(32, 32, (x, y) =>
      y < 16 ? [110, 170, 235] : [34, 92, 58 + (x % 4) * 4],
    );
    const res = analyzeRgbaBufferForRetro(landscape, 32, 32);
    expect(res.meanLuma).toBeGreaterThan(0.2);
    expect(res.primaryRgb[2]).toBeGreaterThan(0.3);
  });

  it("attenuates warp on artwork with prominent sharp text", () => {
    const textArt = makeBuffer(32, 32, (x, y) => {
      const glyph = y >= 10 && y <= 22 && x % 3 === 0;
      return glyph ? [245, 245, 250] : [20, 20, 28];
    });
    const res = analyzeRgbaBufferForRetro(textArt, 32, 32);
    expect(res.edgeDensity).toBeGreaterThan(0.5);
    expect(res.adaptiveWarpScale).toBeLessThan(0.85);
  });
});
