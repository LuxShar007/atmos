import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { AppSettings } from "@/types/contracts";
import { DesktopWallpaperBackground } from "./DesktopWallpaperBackground";

vi.mock("@/features/wallpaper/CoverArtWallpaperEffect", () => ({
  CoverArtWallpaperEffect: ({
    artworkDataUrl,
    styleMode,
  }: {
    artworkDataUrl: string;
    styleMode: string;
  }) => (
    <div
      data-testid="cover-art-effect"
      data-image-source={artworkDataUrl}
      data-style-mode={styleMode}
    />
  ),
}));

function makeSettings(style: AppSettings["wallpaperCoverStyle"]): AppSettings {
  return {
    wallpaperCoverStyle: style,
    reducedMotion: false,
    motionBlurEnabled: true,
    motionBlurIntensity: 0.65,
    qualityProfile: "balanced",
    wallpaperDepthEnabled: false,
    wallpaperMotionDirection: "auto",
    wallpaperAccentColor: "#8B5CF6",
    aliveMotionSource: "auto",
    aliveMotionIntensity: 0.75,
    aliveMotionSpeed: 0.85,
    aliveCustomVideoUrl: "",
    oilPaintIntensity: 0.78,
    oilPaintScale: 1,
    retroDistortionIntensity: 1,
    retroContourDensity: 1,
    retroLiquidSpeed: 1,
    retroHighlightIntensity: 1,
    retroColorIntensity: 1,
    retroBackgroundDarkness: 0.7,
    retroGrainIntensity: 0.35,
    retroMotionIntensity: 0.5,
  } as unknown as AppSettings;
}

describe("DesktopWallpaperBackground", () => {
  it.each(["oil-paint", "retro"] as const)(
    "keeps the selected 4K image as the effect source when switching to %s",
    (style) => {
      render(
        <DesktopWallpaperBackground
          imageUrl="https://cdn.example.test/atmos-4k.png"
          settings={makeSettings(style)}
        />,
      );

      const effect = screen.getByTestId("cover-art-effect");
      expect(effect).toHaveAttribute("data-image-source", "https://cdn.example.test/atmos-4k.png");
      expect(effect).toHaveAttribute("data-style-mode", style);
      expect(document.querySelector("[data-desktop-wallpaper='true']")).toBeNull();
    },
  );

  it("preserves the selected wallpaper as a static image when effects are off", () => {
    render(
      <DesktopWallpaperBackground
        imageUrl="/wallpapers/4k-static.png"
        settings={makeSettings("none")}
      />,
    );

    expect(document.querySelector("[data-desktop-wallpaper='true']")).toHaveAttribute("src", "/wallpapers/4k-static.png");
    expect(screen.queryByTestId("cover-art-effect")).toBeNull();
  });

  it("keeps the still wallpaper visible when motion-video is selected without a media video source", () => {
    render(
      <DesktopWallpaperBackground
        imageUrl="/wallpapers/4k-static.png"
        settings={makeSettings("motion-video")}
      />,
    );

    expect(document.querySelector("[data-desktop-wallpaper='true']")).toHaveAttribute("data-wallpaper-style", "motion-video");
    expect(screen.queryByTestId("cover-art-effect")).toBeNull();
  });
});
