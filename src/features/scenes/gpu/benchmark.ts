import type { HardwareCapabilities, RenderBackendKind } from "@/lib/hardwareCapabilities";
import type { QualityProfile, SceneId } from "@/types/contracts";
import { SceneEngineController } from "./SceneEngineController";

export interface BenchmarkFrameStats {
  framesRendered: number;
  elapsedMs: number;
  averageFps: number;
  low1PercentFps: number;
  p50FrameMs: number;
  p95FrameMs: number;
  p99FrameMs: number;
  maxFrameMs: number;
  droppedFrames: number;
}

export interface SceneBenchmarkReport extends BenchmarkFrameStats {
  sceneId: SceneId;
  qualityProfile: QualityProfile;
  targetFps: number;
  width: number;
  height: number;
  backend: RenderBackendKind;
  renderer: string;
  initTimeMs: number;
  heapUsedMb: number | null;
  audioToVisualLatencyMs: number | null;
}

export function computeBenchmarkStats(
  frameDeltasMs: ReadonlyArray<number>,
  targetFps: number,
): BenchmarkFrameStats {
  const valid = frameDeltasMs.filter((ms) => Number.isFinite(ms) && ms > 0);
  if (valid.length === 0) {
    return {
      framesRendered: 0,
      elapsedMs: 0,
      averageFps: 0,
      low1PercentFps: 0,
      p50FrameMs: 0,
      p95FrameMs: 0,
      p99FrameMs: 0,
      maxFrameMs: 0,
      droppedFrames: 0,
    };
  }

  const sorted = [...valid].sort((a, b) => a - b);
  const elapsedMs = valid.reduce((acc, v) => acc + v, 0);
  const meanMs = elapsedMs / valid.length;
  const expectedIntervalMs = 1000 / Math.max(1, targetFps);
  const droppedFrames = valid.filter((ms) => ms > expectedIntervalMs * 1.65).length;

  const p50 = sorted[Math.floor(sorted.length * 0.5)] ?? meanMs;
  const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] ?? meanMs;
  const p99 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.99))] ?? meanMs;
  const max = sorted[sorted.length - 1] ?? meanMs;

  // 1% low FPS = average FPS of the slowest 1% of frames (at least 1 frame)
  const slowCount = Math.max(1, Math.ceil(sorted.length * 0.01));
  const slowSlice = sorted.slice(sorted.length - slowCount);
  const slowMeanMs = slowSlice.reduce((acc, v) => acc + v, 0) / slowSlice.length;
  const low1PercentFps = Number((1000 / Math.max(0.1, slowMeanMs)).toFixed(1));

  return {
    framesRendered: valid.length,
    elapsedMs: Number(elapsedMs.toFixed(2)),
    averageFps: Number((1000 / meanMs).toFixed(1)),
    low1PercentFps,
    p50FrameMs: Number(p50.toFixed(2)),
    p95FrameMs: Number(p95.toFixed(2)),
    p99FrameMs: Number(p99.toFixed(2)),
    maxFrameMs: Number(max.toFixed(2)),
    droppedFrames,
  };
}

interface PerformanceWithMemory extends Performance {
  memory?: {
    usedJSHeapSize: number;
  };
}

export async function runSceneBenchmark(options: {
  sceneId: SceneId;
  qualityProfile: QualityProfile;
  capabilities: HardwareCapabilities;
  width?: number;
  height?: number;
  durationMs?: number;
  pulseActive?: boolean;
}): Promise<SceneBenchmarkReport> {
  const width = options.width ?? 1280;
  const height = options.height ?? 720;
  const durationMs = options.durationMs ?? 1200;

  const canvas = document.createElement("canvas");
  canvas.style.position = "fixed";
  canvas.style.left = "0";
  canvas.style.top = "0";
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  canvas.style.opacity = "0.01";
  canvas.style.pointerEvents = "none";
  document.body.appendChild(canvas);

  const controller = new SceneEngineController(canvas, {
    sceneId: options.sceneId,
    intensity: 0.95,
    reducedMotion: false,
    qualityProfile: options.qualityProfile,
    capabilities: options.capabilities,
    accentHex: "#7C5CFF",
    highlightHex: "#B8A9FF",
    paletteOverride: null,
    pulseActive: options.pulseActive ?? options.sceneId === "pulse",
    suspended: false,
  });
  controller.setViewportSize(width, height);

  const startMs = performance.now();
  await new Promise<void>((resolve) => {
    window.setTimeout(resolve, durationMs);
  });
  const elapsedMs = Number((performance.now() - startMs).toFixed(2));

  const diag = controller.getDiagnostics();
  const perfMem = (performance as PerformanceWithMemory).memory;
  const heapUsedMb = perfMem ? Number((perfMem.usedJSHeapSize / (1024 * 1024)).toFixed(2)) : null;

  // Estimate audio-to-visual frame latency from target/mean frame cadence
  const meanFrameMs = diag.averageFps > 0 ? 1000 / diag.averageFps : diag.p50FrameMs;
  const audioToVisualLatencyMs =
    meanFrameMs > 0 ? Number((meanFrameMs * 0.5).toFixed(2)) : null;
  const low1PercentFps =
    diag.maxFrameMs > 0 ? Number((1000 / Math.max(diag.p95FrameMs, diag.maxFrameMs * 0.85)).toFixed(1)) : 0;

  controller.dispose({ releaseContext: true });
  canvas.remove();

  // Yield briefly so the compositor releases swapchain memory cleanly before the next run
  await new Promise<void>((resolve) => {
    window.setTimeout(resolve, 90);
  });

  return {
    framesRendered: diag.framesRendered,
    elapsedMs,
    averageFps: diag.averageFps,
    low1PercentFps,
    p50FrameMs: diag.p50FrameMs,
    p95FrameMs: diag.p95FrameMs,
    p99FrameMs: diag.maxFrameMs,
    maxFrameMs: diag.maxFrameMs,
    droppedFrames: diag.droppedFrames,
    sceneId: options.sceneId,
    qualityProfile: options.qualityProfile,
    targetFps: diag.targetFps,
    width,
    height,
    backend: diag.backend,
    renderer: diag.renderer,
    initTimeMs: diag.initTimeMs,
    heapUsedMb,
    audioToVisualLatencyMs,
  };
}
