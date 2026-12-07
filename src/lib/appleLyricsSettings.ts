export type AppleCameraDrift = "still" | "subtle" | "cinematic";
export type AppleWordSweepStyle = "silk-glow" | "crisp-fill";
export type AppleLineSpacing = "tight" | "balanced" | "airy";
export type AppleBackgroundContrast = "none" | "subtle-scrim" | "ambient-wash";

export interface AppleLyricsSettings {
  cameraDrift: AppleCameraDrift;
  wordSweepStyle: AppleWordSweepStyle;
  lineSpacing: AppleLineSpacing;
  backgroundContrast: AppleBackgroundContrast;
}

const STORAGE_KEY = "atmos.lyrics.appleStyle.v1";

export const DEFAULT_APPLE_LYRICS_SETTINGS: AppleLyricsSettings = {
  cameraDrift: "subtle",
  wordSweepStyle: "silk-glow",
  lineSpacing: "balanced",
  backgroundContrast: "subtle-scrim",
};

export function readAppleLyricsSettings(): AppleLyricsSettings {
  if (typeof window === "undefined") return DEFAULT_APPLE_LYRICS_SETTINGS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_APPLE_LYRICS_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppleLyricsSettings>;
    const cameraDrift =
      parsed.cameraDrift === "still" ||
      parsed.cameraDrift === "subtle" ||
      parsed.cameraDrift === "cinematic"
        ? parsed.cameraDrift
        : DEFAULT_APPLE_LYRICS_SETTINGS.cameraDrift;
    const wordSweepStyle =
      parsed.wordSweepStyle === "silk-glow" || parsed.wordSweepStyle === "crisp-fill"
        ? parsed.wordSweepStyle
        : DEFAULT_APPLE_LYRICS_SETTINGS.wordSweepStyle;
    const lineSpacing =
      parsed.lineSpacing === "tight" ||
      parsed.lineSpacing === "balanced" ||
      parsed.lineSpacing === "airy"
        ? parsed.lineSpacing
        : DEFAULT_APPLE_LYRICS_SETTINGS.lineSpacing;
    const backgroundContrast =
      parsed.backgroundContrast === "none" ||
      parsed.backgroundContrast === "subtle-scrim" ||
      parsed.backgroundContrast === "ambient-wash"
        ? parsed.backgroundContrast
        : DEFAULT_APPLE_LYRICS_SETTINGS.backgroundContrast;
    return { cameraDrift, wordSweepStyle, lineSpacing, backgroundContrast };
  } catch {
    return DEFAULT_APPLE_LYRICS_SETTINGS;
  }
}

export function writeAppleLyricsSettings(settings: AppleLyricsSettings): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}
