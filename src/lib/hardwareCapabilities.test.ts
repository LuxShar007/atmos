import { describe, expect, it } from "vitest";
import {
  isSoftwareGpuRenderer,
  probeWebGPUSupport,
  recommendQualityProfile,
  resolveQualitySettings,
  snapDisplayRefreshHz,
} from "./hardwareCapabilities";

describe("hardwareCapabilities", () => {
  it("snaps monitor refresh rates cleanly to supported frame targets", () => {
    expect(snapDisplayRefreshHz(30)).toBe(30);
    expect(snapDisplayRefreshHz(60)).toBe(60);
    expect(snapDisplayRefreshHz(120)).toBe(120);
    expect(snapDisplayRefreshHz(144)).toBe(144);
    expect(snapDisplayRefreshHz(165)).toBe(144);
  });

  it("identifies software rasterizers and downgrades auto profile", () => {
    expect(isSoftwareGpuRenderer("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))")).toBe(true);
    expect(isSoftwareGpuRenderer("NVIDIA GeForce RTX 4070")).toBe(false);

    expect(
      recommendQualityProfile({
        webgl2Supported: true,
        softwareRenderer: true,
        webglRenderer: "SwiftShader",
        displayRefreshHz: 144,
        hardwareConcurrency: 12,
        deviceMemoryGb: 16,
      }),
    ).toBe("power-saver");

    expect(
      recommendQualityProfile({
        webgl2Supported: true,
        softwareRenderer: false,
        webglRenderer: "ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Direct3D11 vs_5_0 ps_5_0)",
        displayRefreshHz: 144,
        hardwareConcurrency: 16,
        deviceMemoryGb: 16,
      }),
    ).toBe("high-performance");
  });

  it("differentiates quality settings across power-saver, balanced, and high-performance", () => {
    const caps = {
      recommendedProfile: "balanced" as const,
      displayRefreshHz: 120,
      softwareRenderer: false,
      webglRenderer: "NVIDIA GeForce RTX 4070",
    };

    const low = resolveQualitySettings("power-saver", caps);
    const mid = resolveQualitySettings("balanced", caps);
    const high = resolveQualitySettings("high-performance", caps);

    expect(low.targetFps).toBe(30);
    expect(mid.targetFps).toBe(60);
    expect(high.targetFps).toBe(120);

    expect(low.particleCount).toBeLessThan(mid.particleCount);
    expect(high.particleCount).toBeGreaterThan(mid.particleCount);
    expect(low.dprCap).toBeLessThan(mid.dprCap);
    expect(high.dprCap).toBeLessThanOrEqual(mid.dprCap);
    expect(high.shaderOctaves).toBe(3);
    expect(low.enableParallax).toBe(false);
    expect(high.enableParallax).toBe(true);
  });

  it("probes WebGPU safely when navigator.gpu is absent without throwing", async () => {
    const result = await probeWebGPUSupport();
    expect(result.available).toBe(false);
    expect(typeof result.reason).toBe("string");
  });
});
