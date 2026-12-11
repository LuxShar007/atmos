import { hexToRgbTuple } from "@/lib/themeValidator";
import type { AudioFeatures, SceneId } from "@/types/contracts";
import {
  BACKDROP_FRAGMENT_SHADER,
  FULLSCREEN_VERTEX_SHADER,
  PARTICLE_FRAGMENT_SHADER,
  PARTICLE_VERTEX_SHADER,
} from "./shaderPrograms";

export interface WebGLSceneFrameState {
  timeSec: number;
  dtSec: number;
  sceneId: SceneId;
  intensity: number;
  accentHex: string;
  highlightHex: string;
  paletteOverride: string[] | null;
  audioFeatures: AudioFeatures | null;
  pulseActive: boolean;
  idleFactor: number;
  parallaxX: number;
  parallaxY: number;
  rippleX: number;
  rippleY: number;
  rippleAgeSec: number;
  particleCount: number;
  shaderOctaves: number;
  glowEnabled: boolean;
}

const SCENE_MODE_INDEX: Record<SceneId, number> = {
  drift: 0,
  aurora: 1,
  still: 2,
  pulse: 3,
  focus: 4,
  notorious: 5,
};

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) {
    throw new Error("Unable to allocate WebGL2 shader object.");
  }
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader) || "Unknown shader compilation error.";
    gl.deleteShader(shader);
    throw new Error(info);
  }
  return shader;
}

function linkProgram(
  gl: WebGL2RenderingContext,
  vertexSrc: string,
  fragmentSrc: string,
): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertexSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSrc);
  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    throw new Error("Unable to allocate WebGL2 shader program.");
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(program) || "Unknown program link error.";
    gl.deleteProgram(program);
    throw new Error(info);
  }
  return program;
}

function normalizeRgbInto(hex: string | undefined, fallback: [number, number, number], target: Float32Array): void {
  const parsed = hex ? hexToRgbTuple(hex) : null;
  if (parsed) {
    target[0] = parsed[0] / 255;
    target[1] = parsed[1] / 255;
    target[2] = parsed[2] / 255;
  } else {
    target[0] = fallback[0];
    target[1] = fallback[1];
    target[2] = fallback[2];
  }
}

export class WebGL2SceneBackend {
  private readonly canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext;
  private readonly rendererName: string;

  private backdropProgram: WebGLProgram | null = null;
  private particleProgram: WebGLProgram | null = null;
  private backdropVao: WebGLVertexArrayObject | null = null;
  private particleVao: WebGLVertexArrayObject | null = null;
  private seedBuffer: WebGLBuffer | null = null;
  private motionBuffer: WebGLBuffer | null = null;
  private spectrumTexture: WebGLTexture | null = null;

  private allocatedParticleCapacity = 0;
  private pixelWidth = 1;
  private pixelHeight = 1;
  private currentDpr = 1;
  private contextLost = false;
  private disposed = false;

  // Cached uniform locations (zero per-frame string lookups)
  private bdLoc!: {
    resolution: WebGLUniformLocation | null;
    time: WebGLUniformLocation | null;
    sceneFrom: WebGLUniformLocation | null;
    sceneTo: WebGLUniformLocation | null;
    sceneMix: WebGLUniformLocation | null;
    primary: WebGLUniformLocation | null;
    secondary: WebGLUniformLocation | null;
    tertiary: WebGLUniformLocation | null;
    intensity: WebGLUniformLocation | null;
    idleFactor: WebGLUniformLocation | null;
    parallax: WebGLUniformLocation | null;
    audioBass: WebGLUniformLocation | null;
    audioMid: WebGLUniformLocation | null;
    audioHigh: WebGLUniformLocation | null;
    audioRms: WebGLUniformLocation | null;
    octaves: WebGLUniformLocation | null;
    glowEnabled: WebGLUniformLocation | null;
    ripple: WebGLUniformLocation | null;
    spectrumTex: WebGLUniformLocation | null;
  };

  private ptLoc!: {
    resolution: WebGLUniformLocation | null;
    dpr: WebGLUniformLocation | null;
    time: WebGLUniformLocation | null;
    sceneMode: WebGLUniformLocation | null;
    intensity: WebGLUniformLocation | null;
    idleFactor: WebGLUniformLocation | null;
    parallax: WebGLUniformLocation | null;
    audioBass: WebGLUniformLocation | null;
    audioMid: WebGLUniformLocation | null;
    audioHigh: WebGLUniformLocation | null;
    primary: WebGLUniformLocation | null;
    secondary: WebGLUniformLocation | null;
    tertiary: WebGLUniformLocation | null;
  };

  // Pre-allocated scratch buffers for zero per-frame allocations
  private readonly targetPrimary = new Float32Array([0.486, 0.361, 1.0]);
  private readonly targetSecondary = new Float32Array([0.722, 0.663, 1.0]);
  private readonly targetTertiary = new Float32Array([0.36, 0.72, 0.92]);
  private readonly currentPrimary = new Float32Array([0.486, 0.361, 1.0]);
  private readonly currentSecondary = new Float32Array([0.722, 0.663, 1.0]);
  private readonly currentTertiary = new Float32Array([0.36, 0.72, 0.92]);
  private readonly spectrumBytes = new Uint8Array(64);

  private smoothedBass = 0;
  private smoothedMid = 0;
  private smoothedHigh = 0;
  private smoothedRms = 0;

  private sceneFromIndex = 0;
  private sceneToIndex = 0;
  private sceneMix = 1.0;
  private hasRenderedFrame = false;
  private spectrumActive = false;

  private readonly handleContextLost = (event: Event) => {
    event.preventDefault();
    this.contextLost = true;
  };

  private readonly handleContextRestored = () => {
    if (this.disposed) return;
    this.contextLost = false;
    this.initResources();
  };

  constructor(canvas: HTMLCanvasElement, preferLowPowerGpu: boolean) {
    this.canvas = canvas;
    const context = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: preferLowPowerGpu ? "low-power" : "high-performance",
    });

    if (!context || typeof context.createVertexArray !== "function") {
      throw new Error("WebGL2 rendering context unavailable.");
    }

    this.gl = context;
    const debugInfo = this.gl.getExtension("WEBGL_debug_renderer_info") as
      | { UNMASKED_RENDERER_WEBGL: number }
      | null;
    const rawRenderer: unknown = debugInfo
      ? this.gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)
      : this.gl.getParameter(this.gl.RENDERER);
    this.rendererName = typeof rawRenderer === "string" ? rawRenderer : "WebGL2 GPU";

    this.canvas.addEventListener("webglcontextlost", this.handleContextLost);
    this.canvas.addEventListener("webglcontextrestored", this.handleContextRestored);

    this.initResources();
  }

  public getRendererName(): string {
    return this.rendererName;
  }

  public isContextLost(): boolean {
    return this.contextLost || this.gl.isContextLost();
  }

  public isTransitionComplete(): boolean {
    return this.sceneMix >= 0.999;
  }

  public snapToCurrentScene(): void {
    this.sceneFromIndex = this.sceneToIndex;
    this.sceneMix = 1.0;
  }

  private initResources(): void {
    const gl = this.gl;
    this.releaseGpuObjects();

    this.backdropProgram = linkProgram(gl, FULLSCREEN_VERTEX_SHADER, BACKDROP_FRAGMENT_SHADER);
    this.particleProgram = linkProgram(gl, PARTICLE_VERTEX_SHADER, PARTICLE_FRAGMENT_SHADER);

    this.bdLoc = {
      resolution: gl.getUniformLocation(this.backdropProgram, "u_resolution"),
      time: gl.getUniformLocation(this.backdropProgram, "u_time"),
      sceneFrom: gl.getUniformLocation(this.backdropProgram, "u_sceneFrom"),
      sceneTo: gl.getUniformLocation(this.backdropProgram, "u_sceneTo"),
      sceneMix: gl.getUniformLocation(this.backdropProgram, "u_sceneMix"),
      primary: gl.getUniformLocation(this.backdropProgram, "u_primary"),
      secondary: gl.getUniformLocation(this.backdropProgram, "u_secondary"),
      tertiary: gl.getUniformLocation(this.backdropProgram, "u_tertiary"),
      intensity: gl.getUniformLocation(this.backdropProgram, "u_intensity"),
      idleFactor: gl.getUniformLocation(this.backdropProgram, "u_idleFactor"),
      parallax: gl.getUniformLocation(this.backdropProgram, "u_parallax"),
      audioBass: gl.getUniformLocation(this.backdropProgram, "u_audioBass"),
      audioMid: gl.getUniformLocation(this.backdropProgram, "u_audioMid"),
      audioHigh: gl.getUniformLocation(this.backdropProgram, "u_audioHigh"),
      audioRms: gl.getUniformLocation(this.backdropProgram, "u_audioRms"),
      octaves: gl.getUniformLocation(this.backdropProgram, "u_octaves"),
      glowEnabled: gl.getUniformLocation(this.backdropProgram, "u_glowEnabled"),
      ripple: gl.getUniformLocation(this.backdropProgram, "u_ripple"),
      spectrumTex: gl.getUniformLocation(this.backdropProgram, "u_spectrumTex"),
    };

    this.ptLoc = {
      resolution: gl.getUniformLocation(this.particleProgram, "u_resolution"),
      dpr: gl.getUniformLocation(this.particleProgram, "u_dpr"),
      time: gl.getUniformLocation(this.particleProgram, "u_time"),
      sceneMode: gl.getUniformLocation(this.particleProgram, "u_sceneMode"),
      intensity: gl.getUniformLocation(this.particleProgram, "u_intensity"),
      idleFactor: gl.getUniformLocation(this.particleProgram, "u_idleFactor"),
      parallax: gl.getUniformLocation(this.particleProgram, "u_parallax"),
      audioBass: gl.getUniformLocation(this.particleProgram, "u_audioBass"),
      audioMid: gl.getUniformLocation(this.particleProgram, "u_audioMid"),
      audioHigh: gl.getUniformLocation(this.particleProgram, "u_audioHigh"),
      primary: gl.getUniformLocation(this.particleProgram, "u_primary"),
      secondary: gl.getUniformLocation(this.particleProgram, "u_secondary"),
      tertiary: gl.getUniformLocation(this.particleProgram, "u_tertiary"),
    };

    this.backdropVao = gl.createVertexArray();
    this.particleVao = gl.createVertexArray();
    this.seedBuffer = gl.createBuffer();
    this.motionBuffer = gl.createBuffer();

    // Reusable 64x1 R8 spectrum lookup texture
    this.spectrumTexture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.spectrumTexture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 64, 1, 0, gl.RED, gl.UNSIGNED_BYTE, this.spectrumBytes);

    this.allocatedParticleCapacity = 0;
    this.ensureParticleCapacity(180);
  }

  private ensureParticleCapacity(requiredCount: number): void {
    const targetCapacity = Math.max(requiredCount, 48);
    if (this.allocatedParticleCapacity >= targetCapacity) {
      return;
    }

    const gl = this.gl;
    if (!this.particleVao || !this.seedBuffer || !this.motionBuffer) {
      return;
    }

    const seedData = new Float32Array(targetCapacity * 4);
    const motionData = new Float32Array(targetCapacity * 2);

    for (let i = 0; i < targetCapacity; i += 1) {
      const randA = ((i * 9301 + 49297) % 233280) / 233280;
      const randB = ((i * 7919 + 12347) % 233280) / 233280;
      const randC = ((i * 3571 + 8879) % 233280) / 233280;
      const depth = 0.35 + randC * 0.65;

      const sIdx = i * 4;
      seedData[sIdx] = randA;
      seedData[sIdx + 1] = randB;
      seedData[sIdx + 2] = depth;
      seedData[sIdx + 3] = randC * Math.PI * 2;

      const mIdx = i * 2;
      motionData[mIdx] = (randA - 0.5) * 0.015 * depth;
      motionData[mIdx + 1] = (0.005 + randB * 0.014) * depth;
    }

    gl.bindVertexArray(this.particleVao);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.seedBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, seedData, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.motionBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, motionData, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);

    gl.bindVertexArray(null);
    this.allocatedParticleCapacity = targetCapacity;
  }

  public resize(cssWidth: number, cssHeight: number, dprCap: number): void {
    if (this.disposed || this.isContextLost()) return;
    const rawDpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    const effectiveDpr = Math.max(1, Math.min(rawDpr, dprCap));
    const viewportDims = this.gl.getParameter(this.gl.MAX_VIEWPORT_DIMS) as unknown;
    const maxDim =
      Array.isArray(viewportDims) || ArrayBuffer.isView(viewportDims)
        ? Number((viewportDims as { [index: number]: number })[0] ?? 2560)
        : 2560;
    const maxTex = Math.min(2560, Number.isFinite(maxDim) ? maxDim : 2560);
    const safeWidth = Math.max(1, cssWidth);
    const safeHeight = Math.max(1, cssHeight);
    const maxBackingPixels = dprCap <= 1.25 ? 2_073_600 : 3_686_400;
    const pixelBudgetScale = Math.sqrt(maxBackingPixels / (safeWidth * safeHeight));
    const surfaceScale = Math.min(
      effectiveDpr,
      maxTex / safeWidth,
      maxTex / safeHeight,
      pixelBudgetScale,
    );

    const targetW = Math.max(2, Math.floor(safeWidth * surfaceScale));
    const targetH = Math.max(2, Math.floor(safeHeight * surfaceScale));

    if (this.canvas.width !== targetW || this.canvas.height !== targetH || this.pixelWidth !== targetW) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
      this.pixelWidth = targetW;
      this.pixelHeight = targetH;
      this.currentDpr = effectiveDpr;
      this.gl.viewport(0, 0, targetW, targetH);
    }
  }

  public render(frame: WebGLSceneFrameState): void {
    if (this.disposed || this.isContextLost() || !this.backdropProgram || !this.particleProgram) {
      return;
    }

    const gl = this.gl;
    const nextMode = SCENE_MODE_INDEX[frame.sceneId];
    if (!this.hasRenderedFrame) {
      this.sceneFromIndex = nextMode;
      this.sceneToIndex = nextMode;
      this.sceneMix = 1.0;
      this.hasRenderedFrame = true;
    } else if (nextMode !== this.sceneToIndex) {
      this.sceneFromIndex = this.sceneMix > 0.5 ? this.sceneToIndex : this.sceneFromIndex;
      this.sceneToIndex = nextMode;
      this.sceneMix = 0.0;
    }
    if (this.sceneMix < 1.0) {
      this.sceneMix = Math.min(1.0, this.sceneMix + Math.max(0.016, frame.dtSec) * 2.2);
    }

    // Resolve palette targets & smoothly interpolate to glide album art transitions
    normalizeRgbInto(frame.paletteOverride?.[0] ?? frame.accentHex, [0.486, 0.361, 1.0], this.targetPrimary);
    normalizeRgbInto(frame.paletteOverride?.[1] ?? frame.highlightHex, [0.722, 0.663, 1.0], this.targetSecondary);
    normalizeRgbInto(frame.paletteOverride?.[2] ?? frame.highlightHex, [0.36, 0.72, 0.92], this.targetTertiary);

    const colorAlpha = 1 - Math.exp(-Math.max(0.016, frame.dtSec) * 3.8);
    for (let i = 0; i < 3; i += 1) {
      this.currentPrimary[i] =
        (this.currentPrimary[i] ?? 0) +
        ((this.targetPrimary[i] ?? 0) - (this.currentPrimary[i] ?? 0)) * colorAlpha;
      this.currentSecondary[i] =
        (this.currentSecondary[i] ?? 0) +
        ((this.targetSecondary[i] ?? 0) - (this.currentSecondary[i] ?? 0)) * colorAlpha;
      this.currentTertiary[i] =
        (this.currentTertiary[i] ?? 0) +
        ((this.targetTertiary[i] ?? 0) - (this.currentTertiary[i] ?? 0)) * colorAlpha;
    }

    // Smooth audio envelopes & update reusable GPU spectrum texture
    const audio = frame.pulseActive ? frame.audioFeatures : null;
    const targetBass = audio?.bass ?? 0;
    const targetMid = audio?.mid ?? 0;
    const targetHigh = audio?.high ?? 0;
    const targetRms = audio?.rms ?? 0;

    const attackAlpha = 1 - Math.exp(-Math.max(0.016, frame.dtSec) * 14.0);
    this.smoothedBass += (targetBass - this.smoothedBass) * attackAlpha;
    this.smoothedMid += (targetMid - this.smoothedMid) * attackAlpha;
    this.smoothedHigh += (targetHigh - this.smoothedHigh) * attackAlpha;
    this.smoothedRms += (targetRms - this.smoothedRms) * attackAlpha;

    if (audio && audio.waveform.length > 0 && this.spectrumTexture) {
      const len = audio.waveform.length;
      for (let i = 0; i < 64; i += 1) {
        const sample = audio.waveform[Math.floor((i / 64) * len)] ?? 0;
        const nextByte = Math.min(255, Math.max(0, Math.round(sample * 255)));
        this.spectrumBytes[i] = Math.round(this.spectrumBytes[i]! * 0.55 + nextByte * 0.45);
      }
      this.spectrumActive = true;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.spectrumTexture);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 64, 1, gl.RED, gl.UNSIGNED_BYTE, this.spectrumBytes);
    } else if (this.spectrumActive && this.spectrumTexture) {
      let anyNonZero = false;
      for (let i = 0; i < 64; i += 1) {
        if (this.spectrumBytes[i]! > 0) {
          this.spectrumBytes[i] = Math.floor(this.spectrumBytes[i]! * 0.72);
          if (this.spectrumBytes[i]! > 0) anyNonZero = true;
        }
      }
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.spectrumTexture);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 64, 1, gl.RED, gl.UNSIGNED_BYTE, this.spectrumBytes);
      if (!anyNonZero) {
        this.spectrumBytes.fill(0);
        this.spectrumActive = false;
      }
    }

    const clampedIntensity = Math.max(0.1, Math.min(1.6, frame.intensity));

    // Pass 1: Fullscreen procedural shader backdrop
    gl.disable(gl.BLEND);
    gl.useProgram(this.backdropProgram);
    gl.bindVertexArray(this.backdropVao);

    gl.uniform2f(this.bdLoc.resolution, this.pixelWidth, this.pixelHeight);
    gl.uniform1f(this.bdLoc.time, frame.timeSec);
    gl.uniform1i(this.bdLoc.sceneFrom, this.sceneFromIndex);
    gl.uniform1i(this.bdLoc.sceneTo, this.sceneToIndex);
    gl.uniform1f(this.bdLoc.sceneMix, this.sceneMix);

    gl.uniform3fv(this.bdLoc.primary, this.currentPrimary);
    gl.uniform3fv(this.bdLoc.secondary, this.currentSecondary);
    gl.uniform3fv(this.bdLoc.tertiary, this.currentTertiary);

    gl.uniform1f(this.bdLoc.intensity, clampedIntensity);
    gl.uniform1f(this.bdLoc.idleFactor, frame.idleFactor);
    gl.uniform2f(this.bdLoc.parallax, frame.parallaxX, frame.parallaxY);

    gl.uniform1f(this.bdLoc.audioBass, this.smoothedBass);
    gl.uniform1f(this.bdLoc.audioMid, this.smoothedMid);
    gl.uniform1f(this.bdLoc.audioHigh, this.smoothedHigh);
    gl.uniform1f(this.bdLoc.audioRms, this.smoothedRms);

    gl.uniform1i(this.bdLoc.octaves, Math.max(2, Math.min(6, frame.shaderOctaves)));
    gl.uniform1f(this.bdLoc.glowEnabled, frame.glowEnabled ? 1.0 : 0.0);
    gl.uniform3f(this.bdLoc.ripple, frame.rippleX, frame.rippleY, frame.rippleAgeSec);
    gl.uniform1i(this.bdLoc.spectrumTex, 0);

    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Pass 2: Layered GPU particle field (skipped for static Still scene)
    const activeCount =
      frame.sceneId === "still"
        ? 0
        : frame.sceneId === "focus"
          ? Math.floor(frame.particleCount * 0.25)
          : frame.particleCount;

    if (activeCount > 0) {
      this.ensureParticleCapacity(activeCount);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.useProgram(this.particleProgram);
      gl.bindVertexArray(this.particleVao);

      gl.uniform2f(this.ptLoc.resolution, this.pixelWidth, this.pixelHeight);
      gl.uniform1f(this.ptLoc.dpr, this.currentDpr);
      gl.uniform1f(this.ptLoc.time, frame.timeSec);
      gl.uniform1i(this.ptLoc.sceneMode, nextMode);
      gl.uniform1f(this.ptLoc.intensity, clampedIntensity);
      gl.uniform1f(this.ptLoc.idleFactor, frame.idleFactor);
      gl.uniform2f(this.ptLoc.parallax, frame.parallaxX, frame.parallaxY);

      gl.uniform1f(this.ptLoc.audioBass, this.smoothedBass);
      gl.uniform1f(this.ptLoc.audioMid, this.smoothedMid);
      gl.uniform1f(this.ptLoc.audioHigh, this.smoothedHigh);

      gl.uniform3fv(this.ptLoc.primary, this.currentPrimary);
      gl.uniform3fv(this.ptLoc.secondary, this.currentSecondary);
      gl.uniform3fv(this.ptLoc.tertiary, this.currentTertiary);

      gl.drawArrays(gl.POINTS, 0, activeCount);
    }
  }

  private releaseGpuObjects(): void {
    const gl = this.gl;
    if (this.backdropProgram) gl.deleteProgram(this.backdropProgram);
    if (this.particleProgram) gl.deleteProgram(this.particleProgram);
    if (this.backdropVao) gl.deleteVertexArray(this.backdropVao);
    if (this.particleVao) gl.deleteVertexArray(this.particleVao);
    if (this.seedBuffer) gl.deleteBuffer(this.seedBuffer);
    if (this.motionBuffer) gl.deleteBuffer(this.motionBuffer);
    if (this.spectrumTexture) gl.deleteTexture(this.spectrumTexture);

    this.backdropProgram = null;
    this.particleProgram = null;
    this.backdropVao = null;
    this.particleVao = null;
    this.seedBuffer = null;
    this.motionBuffer = null;
    this.spectrumTexture = null;
  }

  public dispose(releaseContext = false): void {
    if (this.disposed) return;
    this.disposed = true;
    this.canvas.removeEventListener("webglcontextlost", this.handleContextLost);
    this.canvas.removeEventListener("webglcontextrestored", this.handleContextRestored);
    this.releaseGpuObjects();
    if (releaseContext) {
      try {
        this.gl.getExtension("WEBGL_lose_context")?.loseContext();
      } catch {
        // Ignore cleanup extension failure
      }
    }
  }
}
