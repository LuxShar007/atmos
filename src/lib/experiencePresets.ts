import type { AppSettings, AppSnapshot, SceneId } from "@/types/contracts";

export type AtmosExperienceSettings = Pick<
  AppSettings,
  | "wallpaperDepthEnabled"
  | "wallpaperAuraEnabled"
  | "wallpaperCinematicEnabled"
  | "wallpaperParticlesEnabled"
  | "wallpaperParticleStyle"
  | "adaptiveDesktopEnabled"
  | "desktopExperienceMode"
  | "wallpaperParallaxIntensity"
  | "motionBlurEnabled"
  | "motionBlurIntensity"
  | "wallpaperCoverStyle"
  | "screenEdgeLight"
>;

export interface AtmosExperiencePreset {
  format: "atmos-scene";
  schemaVersion: 1;
  name: string;
  createdAt: string;
  themeId: string;
  scene: {
    id: SceneId;
    intensity: number;
    speed: number;
    albumArtTint: boolean;
  };
  settings: AtmosExperienceSettings;
}

const SCENE_IDS: readonly SceneId[] = ["drift", "still", "focus", "aurora", "pulse"];
const PARTICLE_STYLES = ["dust", "snow", "rain", "fireflies", "stars"] as const;
const EXPERIENCE_MODES = ["auto", "listening", "focus", "cinema", "night"] as const;
const COVER_STYLES = ["none", "default-cover", "moving-cover", "flow-cover", "animated-cover", "retro", "oil-paint", "motion-video", "crumpled-paper"] as const;
const EDGE_STYLES = ["off", "steady", "beat-orbit"] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function createExperiencePreset(snapshot: AppSnapshot, name: string): AtmosExperiencePreset {
  const settings = snapshot.settings;
  return {
    format: "atmos-scene",
    schemaVersion: 1,
    name: name.trim().slice(0, 64) || "Atmos Experience",
    createdAt: new Date().toISOString(),
    themeId: settings.activeThemeId,
    scene: {
      id: snapshot.scene.activeSceneId,
      intensity: snapshot.scene.intensity,
      speed: snapshot.scene.speed ?? 1,
      albumArtTint: snapshot.scene.albumArtTint,
    },
    settings: {
      wallpaperDepthEnabled: settings.wallpaperDepthEnabled,
      wallpaperAuraEnabled: settings.wallpaperAuraEnabled,
      wallpaperCinematicEnabled: settings.wallpaperCinematicEnabled,
      wallpaperParticlesEnabled: settings.wallpaperParticlesEnabled,
      wallpaperParticleStyle: settings.wallpaperParticleStyle,
      adaptiveDesktopEnabled: settings.adaptiveDesktopEnabled,
      desktopExperienceMode: settings.desktopExperienceMode,
      wallpaperParallaxIntensity: settings.wallpaperParallaxIntensity,
      motionBlurEnabled: settings.motionBlurEnabled,
      motionBlurIntensity: settings.motionBlurIntensity,
      wallpaperCoverStyle: settings.wallpaperCoverStyle,
      screenEdgeLight: settings.screenEdgeLight,
    },
  };
}

export function parseExperiencePreset(raw: string): {
  valid: boolean;
  errors: string[];
  preset: AtmosExperiencePreset | null;
} {
  let input: unknown;
  try {
    input = JSON.parse(raw);
  } catch {
    return { valid: false, errors: ["This file is not valid JSON."], preset: null };
  }
  if (!isRecord(input) || input.format !== "atmos-scene" || input.schemaVersion !== 1 ||
      typeof input.name !== "string" || typeof input.themeId !== "string" ||
      !isRecord(input.scene) || !isRecord(input.settings)) {
    return { valid: false, errors: ["This is not a supported Atmos scene preset."], preset: null };
  }
  const scene = input.scene;
  const settings = input.settings;
  if (!SCENE_IDS.includes(scene.id as SceneId) ||
      typeof scene.intensity !== "number" || !Number.isFinite(scene.intensity) ||
      typeof scene.speed !== "number" || !Number.isFinite(scene.speed) ||
      typeof scene.albumArtTint !== "boolean") {
    return { valid: false, errors: ["The preset scene data is invalid."], preset: null };
  }
  const normalizedCoverStyle =
    settings.wallpaperCoverStyle === "oil-paint"
      ? "default-cover"
      : settings.wallpaperCoverStyle;
  if (typeof settings.wallpaperDepthEnabled !== "boolean" ||
      typeof settings.wallpaperAuraEnabled !== "boolean" ||
      typeof settings.wallpaperCinematicEnabled !== "boolean" ||
      typeof settings.wallpaperParticlesEnabled !== "boolean" ||
      typeof settings.adaptiveDesktopEnabled !== "boolean" ||
      typeof settings.motionBlurEnabled !== "boolean" ||
      typeof settings.wallpaperParallaxIntensity !== "number" ||
      typeof settings.motionBlurIntensity !== "number" ||
      !PARTICLE_STYLES.includes(settings.wallpaperParticleStyle as (typeof PARTICLE_STYLES)[number]) ||
      !EXPERIENCE_MODES.includes(settings.desktopExperienceMode as (typeof EXPERIENCE_MODES)[number]) ||
      !COVER_STYLES.includes(normalizedCoverStyle as (typeof COVER_STYLES)[number]) ||
      !EDGE_STYLES.includes(settings.screenEdgeLight as (typeof EDGE_STYLES)[number])) {
    return { valid: false, errors: ["The preset contains unsupported or incomplete effect settings."], preset: null };
  }

  const preset: AtmosExperiencePreset = {
    format: "atmos-scene",
    schemaVersion: 1,
    name: input.name.slice(0, 64),
    createdAt: typeof input.createdAt === "string" ? input.createdAt.slice(0, 40) : "",
    themeId: input.themeId.slice(0, 100),
    scene: {
      id: scene.id as SceneId,
      intensity: Math.max(0.2, Math.min(1.4, scene.intensity)),
      speed: Math.max(0.25, Math.min(2, scene.speed)),
      albumArtTint: scene.albumArtTint,
    },
    settings: {
      wallpaperDepthEnabled: settings.wallpaperDepthEnabled,
      wallpaperAuraEnabled: settings.wallpaperAuraEnabled,
      wallpaperCinematicEnabled: settings.wallpaperCinematicEnabled,
      wallpaperParticlesEnabled: settings.wallpaperParticlesEnabled,
      wallpaperParticleStyle: settings.wallpaperParticleStyle as AtmosExperienceSettings["wallpaperParticleStyle"],
      adaptiveDesktopEnabled: settings.adaptiveDesktopEnabled,
      desktopExperienceMode: settings.desktopExperienceMode as AtmosExperienceSettings["desktopExperienceMode"],
      wallpaperParallaxIntensity: Math.max(0, Math.min(1, settings.wallpaperParallaxIntensity)),
      motionBlurEnabled: settings.motionBlurEnabled,
      motionBlurIntensity: Math.max(0.1, Math.min(1, settings.motionBlurIntensity)),
      wallpaperCoverStyle: normalizedCoverStyle as AtmosExperienceSettings["wallpaperCoverStyle"],
      screenEdgeLight: settings.screenEdgeLight as AtmosExperienceSettings["screenEdgeLight"],
    },
  };
  return { valid: true, errors: [], preset };
}
