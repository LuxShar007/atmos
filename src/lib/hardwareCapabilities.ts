import type { QualityProfile, TargetFps } from "@/types/contracts";

export type RenderBackendKind = "webgl2" | "canvas2d";
export type ResolvedQualityProfile = Exclude<QualityProfile, "auto">;

export interface WebGPUProbeResult {
  available: boolean;
  adapterName: string | null;
  reason: string;
}

export interface HardwareCapabilities {
  webgl2Supported: boolean;
  webglRenderer: string | null;
  webglVendor: string | null;
  maxTextureSize: number;
  webgpu: WebGPUProbeResult;
  displayRefreshHz: number;
  hardwareConcurrency: number;
  deviceMemoryGb: number | null;
  softwareRenderer: boolean;
  recommendedProfile: ResolvedQualityProfile;
}

export interface EffectiveQualitySettings {
  requestedProfile: QualityProfile;
  resolvedProfile: ResolvedQualityProfile;
  targetFps: TargetFps;
  particleCount: number;
  dprCap: number;
  shaderOctaves: number;
  intensityScale: number;
  enableParallax: boolean;
  enableAmbientGlow: boolean;
  preferLowPowerGpu: boolean;
}

const SOFTWARE_RENDERER_PATTERN = /swiftshader|llvmpipe|software|basic render driver|warp/i;
const DISCRETE_GPU_PATTERN = /nvidia|geforce|rtx|gtx|radeon|rx\s?\d|arc\s|apple\s*m\d/i;

function readNavigatorHardware(): { cores: number; memoryGb: number | null } {
  if (typeof navigator === "undefined") {
    return { cores: 4, memoryGb: null };
  }
  const navWithMemory = navigator as Navigator & { deviceMemory?: number };
  return {
    cores: navigator.hardwareConcurrency || 4,
    memoryGb: typeof navWithMemory.deviceMemory === "number" ? navWithMemory.deviceMemory : null,
  };
}

export function isSoftwareGpuRenderer(renderer: string | null): boolean {
  if (!renderer) return false;
  return SOFTWARE_RENDERER_PATTERN.test(renderer);
}

export function isDiscreteGpuRenderer(renderer: string | null): boolean {
  if (!renderer) return false;
  return DISCRETE_GPU_PATTERN.test(renderer);
}

export function snapDisplayRefreshHz(measuredHz: number): TargetFps {
  if (!Number.isFinite(measuredHz) || measuredHz <= 42) {
    return 30;
  }
  if (measuredHz >= 210) {
    return 240;
  }
  if (measuredHz >= 134) {
    return 144;
  }
  if (measuredHz >= 105) {
    return 120;
  }
  return 60;
}

export function detectWebGL2Info(): {
  supported: boolean;
  renderer: string | null;
  vendor: string | null;
  maxTextureSize: number;
} {
  if (typeof document === "undefined") {
    return { supported: false, renderer: null, vendor: null, maxTextureSize: 0 };
  }

  let gl: WebGL2RenderingContext | null = null;

  try {
    const canvas = document.createElement("canvas");
    canvas.width = 2;
    canvas.height = 2;
    const context = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "default",
    });

    if (!context || typeof context.createShader !== "function") {
      return { supported: false, renderer: null, vendor: null, maxTextureSize: 0 };
    }

    gl = context;
    const debugExt = gl.getExtension("WEBGL_debug_renderer_info") as
      | { UNMASKED_VENDOR_WEBGL: number; UNMASKED_RENDERER_WEBGL: number }
      | null;

    const rendererParam: unknown = debugExt
      ? gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL)
      : gl.getParameter(gl.RENDERER);
    const vendorParam: unknown = debugExt
      ? gl.getParameter(debugExt.UNMASKED_VENDOR_WEBGL)
      : gl.getParameter(gl.VENDOR);
    const maxTexParam: unknown = gl.getParameter(gl.MAX_TEXTURE_SIZE);

    return {
      supported: true,
      renderer: typeof rendererParam === "string" ? rendererParam : null,
      vendor: typeof vendorParam === "string" ? vendorParam : null,
      maxTextureSize: typeof maxTexParam === "number" ? maxTexParam : 2048,
    };
  } catch {
    return { supported: false, renderer: null, vendor: null, maxTextureSize: 0 };
  } finally {
    try {
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
    } catch {
      // Ignore cleanup errors during capability detection
    }
  }
}

interface NavigatorWithGpu extends Navigator {
  gpu?: {
    requestAdapter: (options?: { powerPreference?: "low-power" | "high-performance" }) => Promise<{
      info?: { vendor?: string; architecture?: string; device?: string; description?: string };
    } | null>;
  };
}

export async function probeWebGPUSupport(): Promise<WebGPUProbeResult> {
  if (typeof navigator === "undefined") {
    return { available: false, adapterName: null, reason: "No browser navigator available." };
  }
  const nav = navigator as NavigatorWithGpu;
  if (!nav.gpu || typeof nav.gpu.requestAdapter !== "function") {
    return { available: false, adapterName: null, reason: "WebGPU API unavailable in runtime." };
  }

  try {
    const adapter = await nav.gpu.requestAdapter();
    if (!adapter) {
      return { available: false, adapterName: null, reason: "No hardware WebGPU adapter exposed." };
    }
    const info = adapter.info;
    const adapterName =
      info?.description ||
      [info?.vendor, info?.device || info?.architecture].filter(Boolean).join(" ").trim() ||
      "WebGPU Adapter";
    return {
      available: true,
      adapterName,
      reason: "Optional WebGPU adapter detected; baseline scene pipeline uses WebGL2.",
    };
  } catch (err) {
    return {
      available: false,
      adapterName: null,
      reason: err instanceof Error ? err.message : "WebGPU probe failed.",
    };
  }
}

export function measureDisplayRefreshRate(sampleWindowMs = 260): Promise<number> {
  if (
    typeof window === "undefined" ||
    typeof requestAnimationFrame !== "function" ||
    (typeof document !== "undefined" && document.visibilityState === "hidden")
  ) {
    return Promise.resolve(60);
  }

  return new Promise<number>((resolve) => {
    const deltas: number[] = [];
    let lastTime: number | null = null;
    let startTime: number | null = null;
    let rafId = 0;

    const finish = () => {
      cancelAnimationFrame(rafId);
      if (deltas.length < 4) {
        resolve(60);
        return;
      }
      const sorted = [...deltas].sort((a, b) => a - b);
      const medianMs = sorted[Math.floor(sorted.length / 2)] ?? 16.67;
      if (medianMs <= 1) {
        resolve(60);
        return;
      }
      resolve(snapDisplayRefreshHz(1000 / medianMs));
    };

    const tick = (now: number) => {
      if (startTime === null) {
        startTime = now;
        lastTime = now;
        rafId = requestAnimationFrame(tick);
        return;
      }

      if (lastTime !== null) {
        const dt = now - lastTime;
        // Skip initial 45ms warmup so cold-boot mount doesn't bias refresh measurement down to 60Hz
        if (now - startTime >= 45 && dt >= 2 && dt <= 60) {
          deltas.push(dt);
        }
      }
      lastTime = now;

      if (now - startTime >= sampleWindowMs || deltas.length >= 20) {
        finish();
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
  });
}

export function recommendQualityProfile(input: {
  webgl2Supported: boolean;
  softwareRenderer: boolean;
  webglRenderer: string | null;
  displayRefreshHz: number;
  hardwareConcurrency: number;
  deviceMemoryGb: number | null;
}): ResolvedQualityProfile {
  if (!input.webgl2Supported || input.softwareRenderer) {
    return "power-saver";
  }

  const discreteGpu = input.webglRenderer ? DISCRETE_GPU_PATTERN.test(input.webglRenderer) : false;
  const highRefresh = input.displayRefreshHz >= 105;
  const highMemory = input.deviceMemoryGb === null || input.deviceMemoryGb >= 8;

  if (highRefresh && (discreteGpu || (input.hardwareConcurrency >= 8 && highMemory))) {
    return "high-performance";
  }

  if (input.hardwareConcurrency <= 2 || (input.deviceMemoryGb !== null && input.deviceMemoryGb <= 2)) {
    return "power-saver";
  }

  return "balanced";
}

export async function detectHardwareCapabilities(): Promise<HardwareCapabilities> {
  const glInfo = detectWebGL2Info();
  const { cores, memoryGb } = readNavigatorHardware();
  const [webgpu, displayRefreshHz] = await Promise.all([
    probeWebGPUSupport(),
    measureDisplayRefreshRate(),
  ]);
  const softwareRenderer = isSoftwareGpuRenderer(glInfo.renderer);

  return {
    webgl2Supported: glInfo.supported,
    webglRenderer: glInfo.renderer,
    webglVendor: glInfo.vendor,
    maxTextureSize: glInfo.maxTextureSize,
    webgpu,
    displayRefreshHz,
    hardwareConcurrency: cores,
    deviceMemoryGb: memoryGb,
    softwareRenderer,
    recommendedProfile: recommendQualityProfile({
      webgl2Supported: glInfo.supported,
      softwareRenderer,
      webglRenderer: glInfo.renderer,
      displayRefreshHz,
      hardwareConcurrency: cores,
      deviceMemoryGb: memoryGb,
    }),
  };
}

export function resolveQualitySettings(
  requestedProfile: QualityProfile,
  capabilities: Pick<
    HardwareCapabilities,
    "recommendedProfile" | "displayRefreshHz" | "softwareRenderer" | "webglRenderer"
  >,
): EffectiveQualitySettings {
  const resolvedProfile: ResolvedQualityProfile =
    requestedProfile === "auto" ? capabilities.recommendedProfile : requestedProfile;

  switch (resolvedProfile) {
    case "power-saver":
      return {
        requestedProfile,
        resolvedProfile,
        targetFps: 30,
        particleCount: 42,
        dprCap: 1.0,
        shaderOctaves: 2,
        intensityScale: 0.78,
        enableParallax: false,
        enableAmbientGlow: false,
        preferLowPowerGpu: true,
      };
    case "high-performance": {
      const targetFps: TargetFps =
        capabilities.displayRefreshHz >= 210
          ? 240
          : capabilities.displayRefreshHz >= 134
            ? 144
            : capabilities.displayRefreshHz >= 105
              ? 120
              : 60;
      const discreteGpu = isDiscreteGpuRenderer(capabilities.webglRenderer);
      const highRefresh = capabilities.displayRefreshHz >= 105;
      return {
        requestedProfile,
        resolvedProfile,
        targetFps,
        // A high-refresh display benefits more from stable frame pacing than
        // from rendering a 2× DPR canvas. Keep the full-screen scene within a
        // predictable pixel budget on laptop GPUs.
        particleCount: highRefresh ? 120 : 160,
        dprCap: highRefresh
          ? discreteGpu ? 1.25 : 1.0
          : discreteGpu ? 1.5 : 1.25,
        shaderOctaves: highRefresh ? 3 : 4,
        intensityScale: 1.12,
        enableParallax: true,
        enableAmbientGlow: true,
        preferLowPowerGpu: false,
      };
    }
    case "balanced":
    default:
      return {
        requestedProfile,
        resolvedProfile,
        targetFps: 60,
        particleCount: 96,
        dprCap: 1.5,
        shaderOctaves: 3,
        intensityScale: 1.0,
        enableParallax: !capabilities.softwareRenderer,
        enableAmbientGlow: true,
        preferLowPowerGpu: false,
      };
  }
}

export function fallbackCapabilitiesSnapshot(): HardwareCapabilities {
  const { cores, memoryGb } = readNavigatorHardware();
  return {
    webgl2Supported: false,
    webglRenderer: null,
    webglVendor: null,
    maxTextureSize: 0,
    webgpu: {
      available: false,
      adapterName: null,
      reason: "Capability detection pending.",
    },
    displayRefreshHz: 60,
    hardwareConcurrency: cores,
    deviceMemoryGb: memoryGb,
    softwareRenderer: false,
    recommendedProfile: "balanced",
  };
}
