export type KineticTransitionStyle = "editorial-snap" | "cinematic-drift" | "stagger-burst";
export type LyricsBackgroundContrast = "none" | "subtle-scrim" | "cinema-vignette";

export interface KineticTypographySettings {
  motionSpeed: number;
  transitionStyle: KineticTransitionStyle;
  backgroundContrast: LyricsBackgroundContrast;
}

const STORAGE_KEY = "atmos.lyrics.kineticTypography.v1";

export const DEFAULT_KINETIC_SETTINGS: KineticTypographySettings = {
  motionSpeed: 1.0,
  transitionStyle: "editorial-snap",
  backgroundContrast: "subtle-scrim",
};

export function readKineticTypographySettings(): KineticTypographySettings {
  if (typeof window === "undefined") return DEFAULT_KINETIC_SETTINGS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_KINETIC_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<KineticTypographySettings>;
    const motionSpeed =
      typeof parsed.motionSpeed === "number" && Number.isFinite(parsed.motionSpeed)
        ? Math.min(1.6, Math.max(0.6, parsed.motionSpeed))
        : DEFAULT_KINETIC_SETTINGS.motionSpeed;
    const transitionStyle =
      parsed.transitionStyle === "editorial-snap" ||
      parsed.transitionStyle === "cinematic-drift" ||
      parsed.transitionStyle === "stagger-burst"
        ? parsed.transitionStyle
        : DEFAULT_KINETIC_SETTINGS.transitionStyle;
    const backgroundContrast =
      parsed.backgroundContrast === "none" ||
      parsed.backgroundContrast === "subtle-scrim" ||
      parsed.backgroundContrast === "cinema-vignette"
        ? parsed.backgroundContrast
        : DEFAULT_KINETIC_SETTINGS.backgroundContrast;
    return { motionSpeed, transitionStyle, backgroundContrast };
  } catch {
    return DEFAULT_KINETIC_SETTINGS;
  }
}

export function writeKineticTypographySettings(settings: KineticTypographySettings): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}
