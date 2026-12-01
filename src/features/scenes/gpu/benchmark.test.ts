import { describe, expect, it } from "vitest";
import { computeBenchmarkStats } from "./benchmark";

describe("computeBenchmarkStats", () => {
  it("computes average FPS, 1% low FPS, P50/P95/P99 frame times, and dropped frames", () => {
    const deltas = new Array<number>(98).fill(6.94); // ~144 FPS
    deltas.push(18.0, 24.0); // 2 slow frames (> 1.65 * 6.94ms)

    const stats = computeBenchmarkStats(deltas, 144);
    expect(stats.framesRendered).toBe(100);
    expect(stats.droppedFrames).toBe(2);
    expect(stats.p50FrameMs).toBeCloseTo(6.94, 1);
    expect(stats.p95FrameMs).toBeCloseTo(6.94, 1);
    expect(stats.p99FrameMs).toBe(24.0);
    expect(stats.low1PercentFps).toBeCloseTo(1000 / 24.0, 1);
    expect(stats.averageFps).toBeGreaterThan(130);
  });

  it("handles empty frame lists safely", () => {
    const stats = computeBenchmarkStats([], 60);
    expect(stats.framesRendered).toBe(0);
    expect(stats.averageFps).toBe(0);
    expect(stats.low1PercentFps).toBe(0);
  });
});
