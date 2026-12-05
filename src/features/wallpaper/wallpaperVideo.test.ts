import { describe, expect, it } from "vitest";
import {
  getWallpaperVideoLoopBounds,
  isSupportedWallpaperVideoUrl,
} from "@/features/wallpaper/wallpaperVideo";

describe("wallpaper video source validation", () => {
  it("accepts a direct HTTPS MP4 or WebM asset", () => {
    expect(isSupportedWallpaperVideoUrl("https://cdn.example.com/visualizer.mp4?token=abc")).toBe(true);
    expect(isSupportedWallpaperVideoUrl("https://media.example.com/loop.WEBM")).toBe(true);
  });

  it("rejects insecure URLs, provider pages, and non-video assets", () => {
    expect(isSupportedWallpaperVideoUrl("http://cdn.example.com/loop.mp4")).toBe(false);
    expect(isSupportedWallpaperVideoUrl("https://youtu.be/example")).toBe(false);
    expect(isSupportedWallpaperVideoUrl("https://www.youtube.com/watch?v=example")).toBe(false);
    expect(isSupportedWallpaperVideoUrl("https://cdn.example.com/image.jpg")).toBe(false);
  });
});

describe("wallpaper video segment loop bounds", () => {
  it("uses the configured segment start and duration", () => {
    expect(getWallpaperVideoLoopBounds(90, 12, 10)).toEqual({
      startSeconds: 12,
      endSeconds: 22,
    });
  });

  it("clamps the start and end to the available video duration", () => {
    expect(getWallpaperVideoLoopBounds(8, 20, 15)).toEqual({
      startSeconds: 7.75,
      endSeconds: 8,
    });
  });

  it("normalizes invalid start and duration inputs safely", () => {
    expect(getWallpaperVideoLoopBounds(30, Number.NaN, 5)).toEqual({
      startSeconds: 0,
      endSeconds: 5,
    });
  });
});
