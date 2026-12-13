import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AsciiCoverArtEffect } from "@/features/wallpaper/AsciiCoverArtEffect";

describe("AsciiCoverArtEffect", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("mounts the canvas renderer for the active album artwork", () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    const { container } = render(
      <AsciiCoverArtEffect
        artworkDataUrl="data:image/png;base64,AA=="
        qualityProfile="balanced"
        targetFps={60}
      />,
    );

    const canvas = container.querySelector("canvas[data-cover-style='ascii']");
    expect(canvas).not.toBeNull();
    expect(canvas).toHaveAttribute("data-renderer", "downsampled-canvas-ascii");
  });
});
