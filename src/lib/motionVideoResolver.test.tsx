import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  computeAdaptiveVideoLayout,
  resolveMotionVideoAsset,
} from "@/lib/motionVideoResolver";
import { MotionVideoBackground } from "@/features/wallpaper/MotionVideoBackground";
import type { MediaState } from "@/types/contracts";

const BASE_MEDIA: MediaState = {
  availability: "available",
  statusMessage: null,
  activeSession: {
    sessionId: "spotify",
    appId: "Spotify.exe",
    title: "Starboy",
    artist: "The Weeknd",
    album: "Starboy",
    playbackStatus: "playing",
    isCurrent: true,
  },
  sessions: [],
  artworkDataUrl: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  motionArtworkUrl: null,
  positionSecs: 10,
  durationSecs: 210,
  capabilities: {
    canPlay: true,
    canPause: true,
    canNext: true,
    canPrevious: true,
  },
};

describe("motionVideoResolver & adaptive layout", () => {
  afterEach(() => {
    cleanup();
  });

  it("uses fullscreen-fill for matching 16:9 HD video and dual-layer for 9:16 portrait and 1:1 square", () => {
    const hd = computeAdaptiveVideoLayout({
      videoWidth: 1920,
      videoHeight: 1080,
      displayWidth: 1920,
      displayHeight: 1080,
      layoutMode: "auto",
      foregroundScale: 0.84,
    });
    expect(hd.strategy).toBe("fullscreen-fill");

    const portrait = computeAdaptiveVideoLayout({
      videoWidth: 1080,
      videoHeight: 1920,
      displayWidth: 1920,
      displayHeight: 1080,
      layoutMode: "auto",
      foregroundScale: 0.84,
    });
    expect(portrait.strategy).toBe("dual-layer");

    const square = computeAdaptiveVideoLayout({
      videoWidth: 1080,
      videoHeight: 1080,
      displayWidth: 1920,
      displayHeight: 1080,
      layoutMode: "auto",
      foregroundScale: 0.84,
    });
    expect(square.strategy).toBe("dual-layer");
  });

  it("avoids upscaling very low-resolution video by switching to background-only", () => {
    const lowRes = computeAdaptiveVideoLayout({
      videoWidth: 400,
      videoHeight: 300,
      displayWidth: 1920,
      displayHeight: 1080,
      layoutMode: "auto",
      foregroundScale: 1.0,
    });
    expect(lowRes.lowResolution).toBe(true);
    expect(lowRes.foregroundScale).toBeLessThanOrEqual(0.85);

    const tiny = computeAdaptiveVideoLayout({
      videoWidth: 240,
      videoHeight: 180,
      displayWidth: 1920,
      displayHeight: 1080,
      layoutMode: "auto",
      foregroundScale: 1.0,
    });
    expect(tiny.strategy).toBe("background-only");
  });

  it("resolves local/direct video, authorized motion, muted YouTube, and honest Spotify fallback", () => {
    expect(
      resolveMotionVideoAsset({
        media: BASE_MEDIA,
        customVideoUrl: "blob:http://localhost/video-123",
      }).kind,
    ).toBe("direct-video");

    expect(
      resolveMotionVideoAsset({
        media: { ...BASE_MEDIA, motionArtworkUrl: "https://cdn.example.com/motion.mp4" },
      }).providerLabel,
    ).toBe("Authorized Provider Motion");

    const yt = resolveMotionVideoAsset({
      media: BASE_MEDIA,
      legacyVideoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    });
    expect(yt.kind).toBe("youtube-muted-embed");
    expect(yt.src).toContain("mute=1");

    const spotify = resolveMotionVideoAsset({
      media: BASE_MEDIA,
      legacyVideoUrl: "https://open.spotify.com/track/7MXVkk9YMctZqd1Srtv4MB",
    });
    expect(spotify.kind).toBe("unavailable");
  });

  it("renders muted video for direct video and leaves the Atmos scene untouched when unavailable", () => {
    const { container, rerender } = render(
      <MotionVideoBackground
        media={BASE_MEDIA}
        customVideoUrl="https://cdn.example.com/loop.mp4"
      />,
    );
    const videos = container.querySelectorAll("video");
    expect(videos.length).toBeGreaterThan(0);
    expect(videos[0]?.muted).toBe(true);

    rerender(<MotionVideoBackground media={BASE_MEDIA} />);
    expect(container.querySelectorAll("video").length).toBe(0);
    // The unavailable path must not silently render album artwork as a fallback.
    expect(container.firstChild).toBeNull();
  });
});
