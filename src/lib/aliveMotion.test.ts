import { describe, expect, it } from "vitest";
import {
  getAliveRenderLimits,
  isValidMotionVideoUrl,
  resolveAliveMotionSource,
} from "@/lib/aliveMotion";

describe("aliveMotion resolver and quality limits", () => {
  it("falls back to Atmos Motion Engine when native motion asset is missing", () => {
    const res = resolveAliveMotionSource({
      sourceMode: "auto",
      nativeMotionUrl: null,
      artworkDataUrl: "data:image/png;base64,AAA",
    });
    expect(res.backend).toBe("atmos-motion");
    expect(res.videoUrl).toBeNull();
  });

  it("uses authorized native motion asset when available in auto or native mode", () => {
    const res = resolveAliveMotionSource({
      sourceMode: "auto",
      nativeMotionUrl: "https://cdn.example.com/motion.mp4",
      artworkDataUrl: "data:image/png;base64,AAA",
    });
    expect(res.backend).toBe("native-video");
    expect(res.videoUrl).toBe("https://cdn.example.com/motion.mp4");
  });

  it("falls back to Atmos Motion Engine when video decoding fails", () => {
    const res = resolveAliveMotionSource({
      sourceMode: "custom",
      customVideoUrl: "blob:http://localhost/video-123",
      artworkDataUrl: "data:image/png;base64,AAA",
      videoFailed: true,
    });
    expect(res.backend).toBe("atmos-motion");
    expect(res.videoUrl).toBeNull();
  });

  it("uses custom looping video in custom mode and rejects unsafe schemes", () => {
    expect(isValidMotionVideoUrl("javascript:alert(1)")).toBe(false);
    expect(isValidMotionVideoUrl("blob:http://localhost/loop")).toBe(true);

    const res = resolveAliveMotionSource({
      sourceMode: "custom",
      customVideoUrl: "blob:http://localhost/loop",
      artworkDataUrl: "data:image/png;base64,AAA",
    });
    expect(res.backend).toBe("custom-video");
    expect(res.videoUrl).toBe("blob:http://localhost/loop");
  });

  it("enforces static rendering in reduced-motion mode", () => {
    const res = resolveAliveMotionSource({
      sourceMode: "auto",
      nativeMotionUrl: "https://cdn.example.com/motion.mp4",
      artworkDataUrl: "data:image/png;base64,AAA",
      reducedMotion: true,
    });
    expect(res.backend).toBe("static");
    expect(res.videoUrl).toBeNull();
  });

  it("selects 1920x1080 default, 720p power-saver, and 4K high-performance limits", () => {
    expect(getAliveRenderLimits("power-saver")).toEqual({
      maxWidth: 1280,
      maxHeight: 720,
      targetFps: 24,
    });
    expect(getAliveRenderLimits("auto")).toEqual({
      maxWidth: 1920,
      maxHeight: 1080,
      targetFps: 45,
    });
    expect(getAliveRenderLimits("high-performance")).toEqual({
      maxWidth: 3840,
      maxHeight: 2160,
      targetFps: 60,
    });
  });
});
