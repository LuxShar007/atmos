import { fireEvent, render, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CoverArtWallpaperEffect } from "@/features/wallpaper/CoverArtWallpaperEffect";

describe("CoverArtWallpaperEffect Alive integration", () => {
  it("renders looping video in custom mode, pauses when suspended, and falls back on video error", async () => {
    const playMock = vi.fn().mockResolvedValue(undefined);
    const pauseMock = vi.fn();
    Object.defineProperty(HTMLMediaElement.prototype, "play", {
      configurable: true,
      value: playMock,
    });
    Object.defineProperty(HTMLMediaElement.prototype, "pause", {
      configurable: true,
      value: pauseMock,
    });

    const { container, rerender } = render(
      <CoverArtWallpaperEffect
        artworkDataUrl="data:image/png;base64,AAA"
        styleMode="animated-cover"
        aliveSourceMode="custom"
        aliveCustomVideoUrl="blob:http://localhost/custom-loop"
        qualityProfile="auto"
      />,
    );

    const video = container.querySelector("video");
    expect(video).not.toBeNull();
    expect(video?.loop).toBe(true);
    expect(video?.muted).toBe(true);

    // Suspending pauses video playback
    rerender(
      <CoverArtWallpaperEffect
        artworkDataUrl="data:image/png;base64,AAA"
        styleMode="animated-cover"
        aliveSourceMode="custom"
        aliveCustomVideoUrl="blob:http://localhost/custom-loop"
        suspended
      />,
    );
    expect(pauseMock).toHaveBeenCalled();

    // Video error falls back cleanly to Atmos Motion Engine (canvas/img fallback)
    if (video) {
      fireEvent.error(video);
    }
    await waitFor(() => {
      expect(container.querySelector("video")).toBeNull();
      expect(
        container.querySelector(
          "[data-alive-backend='atmos-motion'], [data-alive-backend='neutral-fallback']",
        ),
      ).not.toBeNull();
      expect(container.querySelector("img")).toBeNull();
    });
  });

  it("handles track changes and unmount cleanup cleanly without crashing", () => {
    const { rerender, unmount } = render(
      <CoverArtWallpaperEffect
        artworkDataUrl="data:image/png;base64,TRACK1"
        styleMode="animated-cover"
        aliveSourceMode="atmos"
      />,
    );

    rerender(
      <CoverArtWallpaperEffect
        artworkDataUrl="data:image/png;base64,TRACK2"
        styleMode="animated-cover"
        aliveSourceMode="atmos"
      />,
    );

    unmount();
  });

  it("switches rapidly across Fill, Move, Alive, Oil Paint, Retro, and Fill without crashing or leaking", () => {
    const styles = [
      "default-cover",
      "moving-cover",
      "animated-cover",
      "oil-paint",
      "retro",
      "default-cover",
    ] as const;

    const { container, rerender, unmount } = render(
      <CoverArtWallpaperEffect
        artworkDataUrl="data:image/png;base64,TRACK1"
        styleMode={styles[0]}
        oilPaintIntensity={0.85}
        oilPaintScale={0.55}
      />,
    );

    for (const styleMode of styles.slice(1)) {
      rerender(
        <CoverArtWallpaperEffect
          artworkDataUrl="data:image/png;base64,TRACK1"
          styleMode={styleMode}
          oilPaintIntensity={0.85}
          oilPaintScale={0.55}
        />,
      );
      expect(container.firstChild).not.toBeNull();
    }

    rerender(
      <CoverArtWallpaperEffect
        artworkDataUrl="data:image/png;base64,TRACK1"
        styleMode="none"
      />,
    );
    expect(container.firstChild).toBeNull();
    unmount();
  });
});
