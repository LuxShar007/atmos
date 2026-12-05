import { describe, expect, it } from "vitest";
import {
  createYouTubeLoopEmbedUrl,
  getWallpaperVideoLoopBounds,
  getYouTubeVideoId,
  isSupportedWallpaperVideoUrl,
} from "@/features/wallpaper/wallpaperVideo";

describe("wallpaper video source validation", () => {
  it("accepts a direct HTTPS MP4 or WebM asset", () => {
    expect(isSupportedWallpaperVideoUrl("https://cdn.example.com/visualizer.mp4?token=abc")).toBe(true);
    expect(isSupportedWallpaperVideoUrl("https://media.example.com/loop.WEBM")).toBe(true);
  });

  it("parses official YouTube watch, short and embed URLs", () => {
    expect(getYouTubeVideoId("https://www.youtube.com/watch?v=abcdefghijk")).toBe("abcdefghijk");
    expect(getYouTubeVideoId("https://youtu.be/abcdefghijk")).toBe("abcdefghijk");
    expect(getYouTubeVideoId("https://www.youtube-nocookie.com/embed/abcdefghijk")).toBe("abcdefghijk");
  });

  it("builds a muted official player URL with visible controls and a loop segment", () => {
    const embed = new URL(createYouTubeLoopEmbedUrl("abcdefghijk", 14, 10));
    expect(embed.hostname).toBe("www.youtube-nocookie.com");
    expect(embed.searchParams.get("controls")).toBe("0");
    expect(embed.searchParams.get("disablekb")).toBe("1");
    expect(embed.searchParams.get("mute")).toBe("1");
    expect(embed.searchParams.get("start")).toBe("14");
    expect(embed.searchParams.get("end")).toBe("24");
    expect(embed.searchParams.get("loop")).toBe("1");
  });

  it("rejects insecure URLs and non-video assets", () => {
    expect(isSupportedWallpaperVideoUrl("http://cdn.example.com/loop.mp4")).toBe(false);
    expect(isSupportedWallpaperVideoUrl("https://youtu.be/not-an-id")).toBe(false);
    expect(isSupportedWallpaperVideoUrl("https://www.youtube.com/watch?v=not-an-id")).toBe(false);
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
