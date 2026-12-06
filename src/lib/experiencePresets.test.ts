import { describe, expect, it } from "vitest";
import { parseExperiencePreset } from "@/lib/experiencePresets";

const validPreset = {
  format: "atmos-scene",
  schemaVersion: 1,
  name: "Night listening",
  createdAt: "2026-12-06T00:00:00.000Z",
  themeId: "atmos-obsidian",
  scene: { id: "drift", intensity: 0.8, speed: 1.1, albumArtTint: true },
  settings: {
    wallpaperDepthEnabled: true,
    wallpaperAuraEnabled: true,
    wallpaperCinematicEnabled: true,
    wallpaperParticlesEnabled: true,
    wallpaperParticleStyle: "fireflies",
    adaptiveDesktopEnabled: true,
    desktopExperienceMode: "auto",
    wallpaperParallaxIntensity: 0.7,
    motionBlurEnabled: true,
    motionBlurIntensity: 0.65,
    wallpaperCoverStyle: "animated-cover",
    screenEdgeLight: "steady",
  },
};

describe("Atmos experience presets", () => {
  it("accepts a complete versioned experience preset", () => {
    const result = parseExperiencePreset(JSON.stringify(validPreset));
    expect(result.valid).toBe(true);
    expect(result.preset?.scene.id).toBe("drift");
    expect(result.preset?.settings.wallpaperParticleStyle).toBe("fireflies");
  });

  it("rejects invalid JSON and unknown scene formats", () => {
    expect(parseExperiencePreset("{").valid).toBe(false);
    expect(parseExperiencePreset(JSON.stringify({ format: "other", schemaVersion: 1 })).valid).toBe(false);
  });

  it("rejects unsupported particle and mode values", () => {
    const invalid = { ...validPreset, settings: { ...validPreset.settings, wallpaperParticleStyle: "lava" } };
    expect(parseExperiencePreset(JSON.stringify(invalid)).valid).toBe(false);
  });

  it("clamps numeric values to safe settings ranges", () => {
    const unsafe = {
      ...validPreset,
      scene: { ...validPreset.scene, intensity: 100, speed: -2 },
      settings: { ...validPreset.settings, wallpaperParallaxIntensity: 10, motionBlurIntensity: 5 },
    };
    const result = parseExperiencePreset(JSON.stringify(unsafe));
    expect(result.valid).toBe(true);
    expect(result.preset?.scene.intensity).toBe(1.4);
    expect(result.preset?.scene.speed).toBe(0.25);
    expect(result.preset?.settings.wallpaperParallaxIntensity).toBe(1);
    expect(result.preset?.settings.motionBlurIntensity).toBe(1);
  });

  it("migrates legacy oil-paint cover style to default-cover", () => {
    const legacy = {
      ...validPreset,
      settings: { ...validPreset.settings, wallpaperCoverStyle: "oil-paint" },
    };
    const result = parseExperiencePreset(JSON.stringify(legacy));
    expect(result.valid).toBe(true);
    expect(result.preset?.settings.wallpaperCoverStyle).toBe("default-cover");
  });
});
