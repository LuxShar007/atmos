import { getLatestAudioFeatures, subscribeAudioFeatures } from "@/lib/audioFeatureBus";
import type { RenderBackendKind } from "@/lib/hardwareCapabilities";
import {
  resolveQualitySettings,
  type EffectiveQualitySettings,
  type HardwareCapabilities,
} from "@/lib/hardwareCapabilities";
import { createParticles, renderSceneFrame, type DriftParticle } from "@/features/scenes/sceneRenderers";
import type { AudioFeatures, QualityProfile, SceneId } from "@/types/contracts";
import { WebGL2SceneBackend } from "./WebGL2SceneBackend";

export interface SceneEngineConfig {
  sceneId: SceneId;
  intensity: number;
  speed?: number;
  reducedMotion: boolean;
  qualityProfile: QualityProfile;
  capabilities: HardwareCapabilities;
  accentHex: string;
  highlightHex: string;
  paletteOverride: string[] | null;
  pulseActive: boolean;
  suspended: boolean;
}

export interface SceneEngineDiagnostics {
  backend: RenderBackendKind;
  renderer: string;
  resolvedProfile: EffectiveQualitySettings["resolvedProfile"];
  targetFps: number;
  framesRendered: number;
  averageFps: number;
  p50FrameMs: number;
  p95FrameMs: number;
  maxFrameMs: number;
  droppedFrames: number;
  initTimeMs: number;
  suspended: boolean;
  staticIdlePaused: boolean;
}

const FRAME_HISTORY_CAPACITY = 120;

export class SceneEngineController {
  private readonly canvas: HTMLCanvasElement;
  private config: SceneEngineConfig;
  private quality: EffectiveQualitySettings;

  private webglBackend: WebGL2SceneBackend | null = null;
  private canvas2dCtx: CanvasRenderingContext2D | null = null;
  private fallbackParticles: DriftParticle[] = [];
  private backendKind: RenderBackendKind = "canvas2d";
  private rendererLabel = "Canvas 2D";

  private audioFeatures: AudioFeatures | null = getLatestAudioFeatures();
  private unsubAudio: (() => void) | null = null;

  private rafId: number | null = null;
  private destroyed = false;

  private cssWidth = 640;
  private cssHeight = 360;
  private lastRafTimestampMs: number | null = null;
  private lastDrawnTimestampMs = 0;
  private nextFrameDueMs = 0;
  private elapsedSceneTimeSec = 0;
  private initTimeMs = 0;

  // Parallax & idle energy modulation
  private targetParallaxX = 0;
  private targetParallaxY = 0;
  private currentParallaxX = 0;
  private currentParallaxY = 0;
  private rippleX = 0.5;
  private rippleY = 0.5;
  private rippleAgeSec = -1;
  private lastActivityMs = typeof performance !== "undefined" ? performance.now() : 0;
  private idleFactor = 1.0;

  // Fixed-capacity rolling telemetry (zero per-frame allocations)
  private readonly frameDurations = new Float64Array(FRAME_HISTORY_CAPACITY);
  private readonly sortedScratch = new Float64Array(FRAME_HISTORY_CAPACITY);
  private frameSampleCount = 0;
  private frameWriteCursor = 0;
  private totalRenderedFrames = 0;
  private droppedFrames = 0;

  private preferLowPowerContext: boolean;

  constructor(canvas: HTMLCanvasElement, initialConfig: SceneEngineConfig) {
    this.canvas = canvas;
    this.config = initialConfig;
    this.quality = resolveQualitySettings(initialConfig.qualityProfile, initialConfig.capabilities);
    this.preferLowPowerContext = this.quality.preferLowPowerGpu;

    this.initializeBackend();
    this.unsubAudio = subscribeAudioFeatures((features) => {
      this.audioFeatures = features;
      if (features && features.rms > 0.015) {
        this.notifyInteraction();
      }
      if (this.shouldStayStatic() && features && this.config.pulseActive) {
        this.renderSingleFrame(0.016);
      }
    });

    this.syncLifecycle();
  }

  private initializeBackend(): void {
    const startMs = typeof performance !== "undefined" ? performance.now() : 0;

    if (this.config.capabilities.webgl2Supported || this.canTryWebGL2()) {
      try {
        this.webglBackend = new WebGL2SceneBackend(this.canvas, this.quality.preferLowPowerGpu);
        this.backendKind = "webgl2";
        this.rendererLabel = this.webglBackend.getRendererName();
        this.initTimeMs = (typeof performance !== "undefined" ? performance.now() : 0) - startMs;
        return;
      } catch {
        this.webglBackend?.dispose();
        this.webglBackend = null;
      }
    }

    this.canvas2dCtx = this.canvas.getContext("2d", { alpha: false });
    this.backendKind = "canvas2d";
    this.rendererLabel = "Canvas 2D Fallback";
    this.fallbackParticles = createParticles(this.quality.particleCount);
    this.initTimeMs = (typeof performance !== "undefined" ? performance.now() : 0) - startMs;
  }

  private canTryWebGL2(): boolean {
    return typeof WebGL2RenderingContext !== "undefined";
  }

  public setViewportSize(cssWidth: number, cssHeight: number): void {
    this.cssWidth = Math.max(120, Math.round(cssWidth));
    this.cssHeight = Math.max(80, Math.round(cssHeight));
    this.resizeBackingSurface();
    if (!this.config.suspended) {
      this.renderSingleFrame(0);
    }
  }

  private resizeBackingSurface(): void {
    if (this.webglBackend) {
      this.webglBackend.resize(this.cssWidth, this.cssHeight, this.quality.dprCap);
      return;
    }
    const rawDpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    const dpr = Math.max(1, Math.min(rawDpr, this.quality.dprCap));
    this.canvas.width = Math.max(2, Math.floor(this.cssWidth * dpr));
    this.canvas.height = Math.max(2, Math.floor(this.cssHeight * dpr));
    if (this.canvas2dCtx && typeof this.canvas2dCtx.setTransform === "function") {
      this.canvas2dCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  public setPointerOffset(normX: number, normY: number): void {
    this.targetParallaxX = Math.max(-1, Math.min(1, normX));
    this.targetParallaxY = Math.max(-1, Math.min(1, normY));
    this.notifyInteraction();
  }

  public triggerRipple(uvX: number, uvY: number): void {
    this.rippleX = Math.max(0, Math.min(1, uvX));
    this.rippleY = Math.max(0, Math.min(1, uvY));
    this.rippleAgeSec = 0;
    this.notifyInteraction();
    if (this.shouldStayStatic() && !this.config.suspended) {
      this.renderSingleFrame(0.016);
    }
  }

  public notifyInteraction(): void {
    this.lastActivityMs = typeof performance !== "undefined" ? performance.now() : 0;
  }

  public updateConfig(nextConfig: SceneEngineConfig): void {
    const prevQuality = this.quality;
    const nextQuality = resolveQualitySettings(nextConfig.qualityProfile, nextConfig.capabilities);
    const sceneChanged = nextConfig.sceneId !== this.config.sceneId;
    const appearanceChanged =
      sceneChanged ||
      nextConfig.intensity !== this.config.intensity ||
      nextConfig.accentHex !== this.config.accentHex ||
      nextConfig.highlightHex !== this.config.highlightHex ||
      nextConfig.reducedMotion !== this.config.reducedMotion ||
      nextConfig.pulseActive !== this.config.pulseActive ||
      nextConfig.paletteOverride !== this.config.paletteOverride;

    this.config = nextConfig;
    this.quality = nextQuality;

    if (prevQuality.dprCap !== nextQuality.dprCap) {
      this.resizeBackingSurface();
    }

    if (this.backendKind === "canvas2d" && prevQuality.particleCount !== nextQuality.particleCount) {
      this.fallbackParticles = createParticles(nextQuality.particleCount);
    }

    if (nextQuality.preferLowPowerGpu !== this.preferLowPowerContext) {
      this.preferLowPowerContext = nextQuality.preferLowPowerGpu;
    }

    if (appearanceChanged && !nextConfig.suspended) {
      this.notifyInteraction();
      this.renderSingleFrame(0.016);
    }

    this.syncLifecycle();
  }

  private shouldStayStatic(): boolean {
    if (this.config.reducedMotion) {
      return true;
    }
    const transitionDone = this.webglBackend ? this.webglBackend.isTransitionComplete() : true;
    return transitionDone && this.config.sceneId === "still" && !this.config.pulseActive;
  }

  private syncLifecycle(): void {
    if (this.destroyed || this.config.suspended) {
      this.stopLoop();
      return;
    }

    this.resizeBackingSurface();

    if (this.config.reducedMotion && this.webglBackend) {
      this.webglBackend.snapToCurrentScene();
    }

    if (this.shouldStayStatic()) {
      this.stopLoop();
      this.renderSingleFrame(0);
      return;
    }

    this.startLoop();
  }

  private startLoop(): void {
    if (this.rafId !== null || this.destroyed) {
      return;
    }
    this.lastRafTimestampMs = null;
    this.lastDrawnTimestampMs = 0;
    this.nextFrameDueMs = 0;
    this.rafId = requestAnimationFrame(this.tick);
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.lastRafTimestampMs = null;
    this.lastDrawnTimestampMs = 0;
    this.nextFrameDueMs = 0;
  }

  private readonly tick = (nowMs: number): void => {
    this.rafId = null;
    if (this.destroyed || this.config.suspended || this.shouldStayStatic()) {
      return;
    }

    const frameIntervalMs = 1000 / this.quality.targetFps;
    const nativeUncapped = this.quality.resolvedProfile !== "power-saver";

    if (!nativeUncapped) {
      const pacingMarginMs = Math.min(4.0, frameIntervalMs * 0.22);
      if (this.nextFrameDueMs > 0 && nowMs < this.nextFrameDueMs - pacingMarginMs) {
        this.rafId = requestAnimationFrame(this.tick);
        return;
      }

      if (this.nextFrameDueMs === 0 || nowMs - this.nextFrameDueMs > frameIntervalMs * 2) {
        this.nextFrameDueMs = nowMs + frameIntervalMs;
      } else {
        this.nextFrameDueMs += frameIntervalMs;
      }
    }

    const drawDeltaMs = this.lastDrawnTimestampMs === 0 ? frameIntervalMs : nowMs - this.lastDrawnTimestampMs;
    const rawDeltaMs = this.lastRafTimestampMs === null ? frameIntervalMs : nowMs - this.lastRafTimestampMs;
    this.lastRafTimestampMs = nowMs;
    this.lastDrawnTimestampMs = nowMs;

    const clampedDtSec = Math.max(0.001, Math.min(0.05, drawDeltaMs / 1000));
    this.recordFrameTiming(drawDeltaMs, frameIntervalMs);

    // Subtle idle power throttling after 45s without user/media/audio activity
    const idleDurationMs = nowMs - this.lastActivityMs;
    const targetIdle = idleDurationMs > 45_000 && !this.config.pulseActive ? 0.35 : 1.0;
    this.idleFactor += (targetIdle - this.idleFactor) * Math.min(1, clampedDtSec * 1.8);

    const parallaxAlpha = this.quality.enableParallax ? Math.min(1, clampedDtSec * 6.0) : 1;
    const goalPx = this.quality.enableParallax ? this.targetParallaxX : 0;
    const goalPy = this.quality.enableParallax ? this.targetParallaxY : 0;
    this.currentParallaxX += (goalPx - this.currentParallaxX) * parallaxAlpha;
    this.currentParallaxY += (goalPy - this.currentParallaxY) * parallaxAlpha;

    // Advance scene time purely by elapsed delta so speeds stay constant across FPS targets
    const userSpeed = Math.max(0.25, Math.min(2.0, this.config.speed ?? 1.0));
    const timeRate = (0.55 + 0.45 * this.idleFactor) * userSpeed;
    this.elapsedSceneTimeSec += clampedDtSec * timeRate;

    if (this.rippleAgeSec >= 0) {
      this.rippleAgeSec += clampedDtSec;
      if (this.rippleAgeSec >= 1.6) {
        this.rippleAgeSec = -1;
      }
    }

    this.renderSingleFrame(rawDeltaMs > 0 ? clampedDtSec : 0.016);

    if (!this.destroyed && !this.config.suspended && !this.shouldStayStatic()) {
      this.rafId = requestAnimationFrame(this.tick);
    }
  };

  private recordFrameTiming(deltaMs: number, expectedMs: number): void {
    const isWarmupDraw = this.totalRenderedFrames === 0;
    this.totalRenderedFrames += 1;
    if (isWarmupDraw || deltaMs <= 0 || !Number.isFinite(deltaMs)) return;
    this.frameDurations[this.frameWriteCursor] = deltaMs;
    this.frameWriteCursor = (this.frameWriteCursor + 1) % FRAME_HISTORY_CAPACITY;
    if (this.frameSampleCount < FRAME_HISTORY_CAPACITY) {
      this.frameSampleCount += 1;
    }
    if (deltaMs > expectedMs * 1.65) {
      this.droppedFrames += 1;
    }
  }

  public renderSingleFrame(dtSec: number): void {
    if (this.destroyed) return;

    if (this.webglBackend) {
      if (this.webglBackend.isContextLost()) {
        return;
      }
      this.webglBackend.render({
        timeSec: this.config.reducedMotion ? 1.2 : this.elapsedSceneTimeSec,
        dtSec: Math.max(0.001, dtSec),
        sceneId: this.config.sceneId,
        intensity: this.config.intensity * this.quality.intensityScale,
        accentHex: this.config.accentHex,
        highlightHex: this.config.highlightHex,
        paletteOverride: this.config.paletteOverride,
        audioFeatures: this.config.pulseActive ? getLatestAudioFeatures() : this.audioFeatures,
        pulseActive: this.config.pulseActive,
        idleFactor: this.idleFactor,
        parallaxX: this.currentParallaxX,
        parallaxY: this.currentParallaxY,
        rippleX: this.rippleX,
        rippleY: this.rippleY,
        rippleAgeSec: this.rippleAgeSec,
        particleCount: this.quality.particleCount,
        shaderOctaves: this.quality.shaderOctaves,
        glowEnabled: this.quality.enableAmbientGlow,
      });
      return;
    }

    if (this.canvas2dCtx) {
      renderSceneFrame({
        ctx: this.canvas2dCtx,
        width: this.cssWidth,
        height: this.cssHeight,
        timeSec: this.elapsedSceneTimeSec,
        sceneId: this.config.sceneId,
        intensity: this.config.intensity * this.quality.intensityScale,
        reducedMotion: this.config.reducedMotion,
        accentHex: this.config.accentHex,
        highlightHex: this.config.highlightHex,
        paletteOverride: this.config.paletteOverride,
        audioFeatures: this.config.pulseActive ? getLatestAudioFeatures() : this.audioFeatures,
        pulseActive: this.config.pulseActive,
        particles: this.fallbackParticles,
      });
    }
  }

  public getDiagnostics(): SceneEngineDiagnostics {
    let sum = 0;
    for (let i = 0; i < this.frameSampleCount; i += 1) {
      const value = this.frameDurations[i] ?? 0;
      sum += value;
      this.sortedScratch[i] = value;
    }
    const meanMs = this.frameSampleCount > 0 ? sum / this.frameSampleCount : 1000 / this.quality.targetFps;
    const slice = this.sortedScratch.subarray(0, this.frameSampleCount);
    slice.sort();
    const p50Idx = Math.max(0, Math.min(this.frameSampleCount - 1, Math.floor(this.frameSampleCount * 0.5)));
    const p95Idx = Math.max(0, Math.min(this.frameSampleCount - 1, Math.floor(this.frameSampleCount * 0.95)));
    const maxIdx = Math.max(0, this.frameSampleCount - 1);
    const p50FrameMs = this.frameSampleCount > 0 ? (slice[p50Idx] ?? meanMs) : 0;
    const p95FrameMs = this.frameSampleCount > 0 ? (slice[p95Idx] ?? meanMs) : 0;
    const maxFrameMs = this.frameSampleCount > 0 ? (slice[maxIdx] ?? meanMs) : 0;

    return {
      backend: this.backendKind,
      renderer: this.rendererLabel,
      resolvedProfile: this.quality.resolvedProfile,
      targetFps: this.quality.targetFps,
      framesRendered: this.totalRenderedFrames,
      averageFps: this.frameSampleCount > 0 && meanMs > 0 ? Number((1000 / meanMs).toFixed(1)) : 0,
      p50FrameMs: Number(p50FrameMs.toFixed(2)),
      p95FrameMs: Number(p95FrameMs.toFixed(2)),
      maxFrameMs: Number(maxFrameMs.toFixed(2)),
      droppedFrames: this.droppedFrames,
      initTimeMs: Number(this.initTimeMs.toFixed(2)),
      suspended: this.config.suspended,
      staticIdlePaused: this.shouldStayStatic(),
    };
  }

  public dispose(options?: { releaseContext?: boolean }): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.stopLoop();
    this.unsubAudio?.();
    this.unsubAudio = null;
    this.webglBackend?.dispose(options?.releaseContext ?? false);
    this.webglBackend = null;
    this.canvas2dCtx = null;
    this.fallbackParticles = [];
  }
}
