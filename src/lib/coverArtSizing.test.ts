import { describe, expect, it } from "vitest";
import { getCoverUvScale, getRenderSurfaceSize } from "@/lib/coverArtSizing";

describe("Full-HD cover-art sizing", () => {
  it("fills 16:9 with square art by cropping the top and bottom", () => {
    expect(getCoverUvScale(1920, 1080, 1000, 1000)).toEqual([1, 0.5625]);
  });

  it("fills 16:9 with portrait art without stretching", () => {
    expect(getCoverUvScale(1920, 1080, 600, 1200)).toEqual([1, 0.28125]);
  });

  it("fills square targets with wide artwork by cropping the sides", () => {
    expect(getCoverUvScale(1000, 1000, 2000, 1000)).toEqual([0.5, 1]);
  });

  it("keeps matching source and screen aspect ratios uncropped", () => {
    expect(getCoverUvScale(1920, 1080, 3840, 2160)).toEqual([1, 1]);
  });

  it("renders a 960x540 surface at 1920x1080 on a 2x display", () => {
    expect(getRenderSurfaceSize(960, 540, 2)).toEqual({ width: 1920, height: 1080 });
  });

  it("caps high-DPI and 4K displays at the Full-HD reference surface", () => {
    expect(getRenderSurfaceSize(3840, 2160, 2)).toEqual({ width: 1920, height: 1080 });
  });

  it("does not upscale a lower-resolution 1280x720 display", () => {
    expect(getRenderSurfaceSize(1280, 720, 1)).toEqual({ width: 1280, height: 720 });
  });
});
