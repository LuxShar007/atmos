import { afterEach, describe, expect, it, vi } from "vitest";
import { publishAudioFeatures } from "@/lib/audioFeatureBus";
import type { HardwareCapabilities } from "@/lib/hardwareCapabilities";
import { computeBenchmarkStats } from "./benchmark";
import { SceneEngineController } from "./SceneEngineController";

function baseCapabilities(webgl2Supported: boolean): HardwareCapabilities {
  return {
    webgl2Supported,
    webglRenderer: webgl2Supported ? "Mock NVIDIA RTX WebGL2" : null,
    webglVendor: webgl2Supported ? "NVIDIA" : null,
    maxTextureSize: 4096,
    webgpu: { available: false, adapterName: null, reason: "test" },
    displayRefreshHz: 144,
    hardwareConcurrency: 12,
    deviceMemoryGb: 16,
    softwareRenderer: false,
    recommendedProfile: webgl2Supported ? "high-performance" : "power-saver",
  };
}

function createMockWebGL2Context() {
  const deleted = {
    programs: 0,
    vaos: 0,
    buffers: 0,
    textures: 0,
  };
  let programCount = 0;
  let drawCalls = 0;
  let texSubCalls = 0;

  const gl = {
    VERTEX_SHADER: 0x8b31,
    FRAGMENT_SHADER: 0x8b30,
    COMPILE_STATUS: 0x8b81,
    LINK_STATUS: 0x8b82,
    RENDERER: 0x1f01,
    VENDOR: 0x1f00,
    MAX_TEXTURE_SIZE: 0x0d33,
    MAX_VIEWPORT_DIMS: 0x0d3a,
    ARRAY_BUFFER: 0x8892,
    STATIC_DRAW: 0x88e4,
    FLOAT: 0x1406,
    TEXTURE0: 0x84c0,
    TEXTURE_2D: 0x0de1,
    TEXTURE_MIN_FILTER: 0x2801,
    TEXTURE_MAG_FILTER: 0x2800,
    TEXTURE_WRAP_S: 0x2802,
    TEXTURE_WRAP_T: 0x2803,
    LINEAR: 0x2601,
    CLAMP_TO_EDGE: 0x812f,
    UNPACK_ALIGNMENT: 0x0cf5,
    R8: 0x8229,
    RED: 0x1903,
    UNSIGNED_BYTE: 0x1401,
    BLEND: 0x0be2,
    SRC_ALPHA: 0x0302,
    ONE: 0x0001,
    TRIANGLES: 0x0004,
    POINTS: 0x0000,
    createShader: vi.fn(() => ({})),
    shaderSource: vi.fn(),
    compileShader: vi.fn(),
    getShaderParameter: vi.fn(() => true),
    getShaderInfoLog: vi.fn(() => ""),
    deleteShader: vi.fn(),
    createProgram: vi.fn(() => {
      programCount += 1;
      return {};
    }),
    attachShader: vi.fn(),
    linkProgram: vi.fn(),
    getProgramParameter: vi.fn(() => true),
    getProgramInfoLog: vi.fn(() => ""),
    deleteProgram: vi.fn(() => {
      deleted.programs += 1;
    }),
    getExtension: vi.fn((name: string) =>
      name === "WEBGL_debug_renderer_info"
        ? { UNMASKED_RENDERER_WEBGL: 0x9246, UNMASKED_VENDOR_WEBGL: 0x9245 }
        : null,
    ),
    getParameter: vi.fn((param: number) => {
      if (param === 0x9246) return "NVIDIA GeForce RTX 4070 Mock";
      if (param === 0x0d3a) return new Int32Array([4096, 4096]);
      return "Mock";
    }),
    getUniformLocation: vi.fn(() => ({})),
    createVertexArray: vi.fn(() => ({})),
    deleteVertexArray: vi.fn(() => {
      deleted.vaos += 1;
    }),
    bindVertexArray: vi.fn(),
    createBuffer: vi.fn(() => ({})),
    deleteBuffer: vi.fn(() => {
      deleted.buffers += 1;
    }),
    bindBuffer: vi.fn(),
    bufferData: vi.fn(),
    enableVertexAttribArray: vi.fn(),
    vertexAttribPointer: vi.fn(),
    createTexture: vi.fn(() => ({})),
    deleteTexture: vi.fn(() => {
      deleted.textures += 1;
    }),
    activeTexture: vi.fn(),
    bindTexture: vi.fn(),
    texParameteri: vi.fn(),
    pixelStorei: vi.fn(),
    texImage2D: vi.fn(),
    texSubImage2D: vi.fn(() => {
      texSubCalls += 1;
    }),
    viewport: vi.fn(),
    disable: vi.fn(),
    enable: vi.fn(),
    blendFunc: vi.fn(),
    useProgram: vi.fn(),
    uniform2f: vi.fn(),
    uniform3f: vi.fn(),
    uniform1f: vi.fn(),
    uniform1i: vi.fn(),
    uniform3fv: vi.fn(),
    drawArrays: vi.fn(() => {
      drawCalls += 1;
    }),
    isContextLost: vi.fn(() => false),
  };

  return {
    gl,
    getMetrics: () => ({ programCount, drawCalls, texSubCalls, deleted }),
  };
}

describe("SceneEngineController", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    publishAudioFeatures(null);
  });

  it("falls back cleanly to Canvas 2D when WebGL2 is unavailable", () => {
    const canvas = document.createElement("canvas");
    const controller = new SceneEngineController(canvas, {
      sceneId: "drift",
      intensity: 0.85,
      reducedMotion: false,
      qualityProfile: "balanced",
      capabilities: baseCapabilities(false),
      accentHex: "#7C5CFF",
      highlightHex: "#B8A9FF",
      paletteOverride: null,
      pulseActive: false,
      suspended: false,
    });

    const diag = controller.getDiagnostics();
    expect(diag.backend).toBe("canvas2d");
    expect(diag.resolvedProfile).toBe("balanced");
    controller.dispose();
  });

  it("suspends RAF cleanly when hidden and avoids duplicate RAF loops", () => {
    let nextRafId = 1;
    const activeRafs = new Set<number>();
    vi.spyOn(globalThis, "requestAnimationFrame").mockImplementation(() => {
      const id = nextRafId++;
      activeRafs.add(id);
      return id;
    });
    vi.spyOn(globalThis, "cancelAnimationFrame").mockImplementation((id: number) => {
      activeRafs.delete(id);
    });

    const canvas = document.createElement("canvas");
    const caps = baseCapabilities(false);
    const controller = new SceneEngineController(canvas, {
      sceneId: "aurora",
      intensity: 0.9,
      reducedMotion: false,
      qualityProfile: "high-performance",
      capabilities: caps,
      accentHex: "#7C5CFF",
      highlightHex: "#B8A9FF",
      paletteOverride: null,
      pulseActive: false,
      suspended: false,
    });

    expect(activeRafs.size).toBe(1);

    // Rapid config updates must never spawn multiple concurrent RAF loops
    controller.updateConfig({
      sceneId: "drift",
      intensity: 1.0,
      reducedMotion: false,
      qualityProfile: "high-performance",
      capabilities: caps,
      accentHex: "#7C5CFF",
      highlightHex: "#B8A9FF",
      paletteOverride: null,
      pulseActive: false,
      suspended: false,
    });
    expect(activeRafs.size).toBe(1);

    // Suspending cancels all scheduled animation frames
    controller.updateConfig({
      sceneId: "drift",
      intensity: 1.0,
      reducedMotion: false,
      qualityProfile: "high-performance",
      capabilities: caps,
      accentHex: "#7C5CFF",
      highlightHex: "#B8A9FF",
      paletteOverride: null,
      pulseActive: false,
      suspended: true,
    });
    expect(activeRafs.size).toBe(0);

    controller.dispose();
  });

  it("initializes WebGL2 shaders once, streams audio texture without reallocating programs, and cleans GPU objects on dispose", () => {
    const mock = createMockWebGL2Context();
    const canvas = document.createElement("canvas");
    vi.spyOn(canvas, "getContext").mockImplementation((contextId: string) => {
      if (contextId === "webgl2") {
        return mock.gl as unknown as WebGL2RenderingContext;
      }
      return null;
    });
    vi.spyOn(globalThis, "requestAnimationFrame").mockImplementation(() => 101);
    vi.spyOn(globalThis, "cancelAnimationFrame").mockImplementation(() => {});

    const caps = baseCapabilities(true);
    const controller = new SceneEngineController(canvas, {
      sceneId: "pulse",
      intensity: 1.0,
      reducedMotion: false,
      qualityProfile: "high-performance",
      capabilities: caps,
      accentHex: "#7C5CFF",
      highlightHex: "#B8A9FF",
      paletteOverride: null,
      pulseActive: true,
      suspended: false,
    });

    expect(controller.getDiagnostics().backend).toBe("webgl2");
    expect(controller.getDiagnostics().renderer).toContain("RTX 4070");
    expect(mock.getMetrics().programCount).toBe(2);

    publishAudioFeatures({
      bass: 0.72,
      mid: 0.48,
      high: 0.31,
      rms: 0.55,
      peak: 0.84,
      timestampMs: 1234,
      waveform: new Array<number>(64).fill(0.4),
    });

    controller.renderSingleFrame(0.016);
    expect(mock.getMetrics().texSubCalls).toBeGreaterThanOrEqual(1);
    expect(mock.getMetrics().drawCalls).toBeGreaterThanOrEqual(2);

    // Switching scenes reuses compiled shaders instead of rebuilding programs
    controller.updateConfig({
      sceneId: "aurora",
      intensity: 1.0,
      reducedMotion: false,
      qualityProfile: "high-performance",
      capabilities: caps,
      accentHex: "#7C5CFF",
      highlightHex: "#B8A9FF",
      paletteOverride: null,
      pulseActive: true,
      suspended: false,
    });
    expect(mock.getMetrics().programCount).toBe(2);

    controller.dispose();
    expect(mock.getMetrics().deleted.programs).toBe(2);
    expect(mock.getMetrics().deleted.vaos).toBe(2);
    expect(mock.getMetrics().deleted.buffers).toBe(2);
    expect(mock.getMetrics().deleted.textures).toBe(1);
  });

  it("stops continuous RAF scheduling under reduced motion", () => {
    const activeRafs = new Set<number>();
    vi.spyOn(globalThis, "requestAnimationFrame").mockImplementation(() => {
      activeRafs.add(1);
      return 1;
    });
    vi.spyOn(globalThis, "cancelAnimationFrame").mockImplementation(() => {
      activeRafs.clear();
    });

    const canvas = document.createElement("canvas");
    const controller = new SceneEngineController(canvas, {
      sceneId: "drift",
      intensity: 0.85,
      reducedMotion: true,
      qualityProfile: "balanced",
      capabilities: baseCapabilities(false),
      accentHex: "#7C5CFF",
      highlightHex: "#B8A9FF",
      paletteOverride: null,
      pulseActive: false,
      suspended: false,
    });

    expect(activeRafs.size).toBe(0);
    expect(controller.getDiagnostics().staticIdlePaused).toBe(true);
    controller.dispose();
  });

  it("computes accurate FPS and percentile frame-time statistics", () => {
    const stats = computeBenchmarkStats([16.5, 16.7, 16.6, 16.8, 34.0], 60);
    expect(stats.framesRendered).toBe(5);
    expect(stats.droppedFrames).toBe(1);
    expect(stats.p50FrameMs).toBe(16.7);
    expect(stats.maxFrameMs).toBe(34);
    expect(stats.averageFps).toBeGreaterThan(45);
  });

  it("pauses RAF statically on initial Still scene using WebGL2", () => {
    const mock = createMockWebGL2Context();
    const canvas = document.createElement("canvas");
    vi.spyOn(canvas, "getContext").mockImplementation((contextId: string) => {
      if (contextId === "webgl2") {
        return mock.gl as unknown as WebGL2RenderingContext;
      }
      return null;
    });
    const rafSpy = vi.spyOn(globalThis, "requestAnimationFrame").mockImplementation(() => 202);
    vi.spyOn(globalThis, "cancelAnimationFrame").mockImplementation(() => {});

    const controller = new SceneEngineController(canvas, {
      sceneId: "still",
      intensity: 0.85,
      reducedMotion: false,
      qualityProfile: "balanced",
      capabilities: baseCapabilities(true),
      accentHex: "#7C5CFF",
      highlightHex: "#B8A9FF",
      paletteOverride: null,
      pulseActive: false,
      suspended: false,
    });

    expect(controller.getDiagnostics().staticIdlePaused).toBe(true);
    expect(rafSpy).not.toHaveBeenCalled();
    controller.dispose();
  });
});
