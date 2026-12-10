import type {
  AppFontStyle,
  AtmosTheme,
  AtmosThemeColors,
  SceneId,
  ThemeFontFamily,
} from "@/types/contracts";

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;
const THEME_ID_RE = /^[a-z0-9][a-z0-9-]{1,48}$/;
const SEMVER_RE = /^[0-9]+\.[0-9]+\.[0-9]+$/;
const UNSAFE_PATTERN_RE = /<script|javascript:|expression\s*\(|url\s*\(|@import|on\w+\s*=/i;

const ALLOWED_FONTS: ReadonlySet<ThemeFontFamily> = new Set([
  "inter",
  "system-sans",
  "segoe-ui",
  "mono",
]);

const ALLOWED_SCENES: ReadonlySet<SceneId> = new Set([
  "drift",
  "aurora",
  "still",
  "pulse",
  "focus",
  "notorious",
]);

const COLOR_KEYS: ReadonlyArray<keyof AtmosThemeColors> = [
  "background",
  "surface",
  "surfaceElevated",
  "accent",
  "highlight",
  "textPrimary",
  "textSecondary",
  "border",
];

export const MAX_THEME_BYTES = 128 * 1024;

export interface ThemeValidationResult {
  valid: boolean;
  theme?: AtmosTheme;
  errors: string[];
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function assertSafeString(
  value: unknown,
  label: string,
  minLen: number,
  maxLen: number,
  errors: string[],
): string | null {
  if (typeof value !== "string") {
    errors.push(`${label} must be a string.`);
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length < minLen || trimmed.length > maxLen) {
    errors.push(`${label} length must be between ${minLen} and ${maxLen} characters.`);
    return null;
  }
  if (UNSAFE_PATTERN_RE.test(trimmed)) {
    errors.push(`${label} contains disallowed markup or script-like sequences.`);
    return null;
  }
  return trimmed;
}

export function validateAtmosThemeJson(rawJson: string): ThemeValidationResult {
  if (rawJson.length > MAX_THEME_BYTES) {
    return {
      valid: false,
      errors: [`Theme package exceeds maximum allowed size (${MAX_THEME_BYTES} bytes).`],
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    return {
      valid: false,
      errors: [
        `Invalid JSON syntax: ${err instanceof Error ? err.message : "Unable to parse JSON."}`,
      ],
    };
  }

  return validateAtmosThemeObject(parsed);
}

export function validateAtmosThemeObject(input: unknown): ThemeValidationResult {
  const errors: string[] = [];

  if (!isPlainRecord(input)) {
    return { valid: false, errors: ["Theme root must be a JSON object."] };
  }

  const allowedRootKeys = new Set([
    "schemaVersion",
    "id",
    "name",
    "author",
    "version",
    "description",
    "colors",
    "typography",
    "motion",
    "defaultSceneId",
  ]);
  for (const key of Object.keys(input)) {
    if (!allowedRootKeys.has(key)) {
      errors.push(`Unexpected top-level property "${key}".`);
    }
  }

  if (input.schemaVersion !== 1) {
    errors.push("schemaVersion must equal 1.");
  }

  const id = assertSafeString(input.id, "id", 2, 49, errors);
  if (id !== null && !THEME_ID_RE.test(id)) {
    errors.push("id must be lowercase kebab-case (a-z, 0-9, hyphens).");
  }

  const name = assertSafeString(input.name, "name", 1, 64, errors);
  const author = assertSafeString(input.author, "author", 1, 64, errors);
  const version = assertSafeString(input.version, "version", 5, 24, errors);
  if (version !== null && !SEMVER_RE.test(version)) {
    errors.push("version must follow major.minor.patch format.");
  }

  const description = assertSafeString(input.description, "description", 0, 240, errors);

  // Colors validation
  const validatedColors: Partial<AtmosThemeColors> = {};
  if (!isPlainRecord(input.colors)) {
    errors.push("colors must be an object containing 6-digit hex colors.");
  } else {
    for (const key of Object.keys(input.colors)) {
      if (!COLOR_KEYS.includes(key as keyof AtmosThemeColors)) {
        errors.push(`Unexpected color token "${key}".`);
      }
    }
    for (const key of COLOR_KEYS) {
      const val = input.colors[key];
      if (typeof val !== "string" || !HEX_COLOR_RE.test(val)) {
        errors.push(`colors.${key} must be a 6-digit hex color (#RRGGBB).`);
      } else {
        validatedColors[key] = val.toUpperCase();
      }
    }
  }

  // Typography validation
  let fontFamily: ThemeFontFamily = "inter";
  let baseScale = 1.0;
  if (!isPlainRecord(input.typography)) {
    errors.push("typography must be an object.");
  } else {
    for (const key of Object.keys(input.typography)) {
      if (key !== "fontFamily" && key !== "baseScale") {
        errors.push(`Unexpected typography property "${key}".`);
      }
    }
    const rawFont = input.typography.fontFamily;
    if (typeof rawFont !== "string" || !ALLOWED_FONTS.has(rawFont as ThemeFontFamily)) {
      errors.push("typography.fontFamily must be one of inter, system-sans, segoe-ui, mono.");
    } else {
      fontFamily = rawFont as ThemeFontFamily;
    }

    const rawScale = input.typography.baseScale;
    if (typeof rawScale !== "number" || !Number.isFinite(rawScale) || rawScale < 0.85 || rawScale > 1.25) {
      errors.push("typography.baseScale must be a number between 0.85 and 1.25.");
    } else {
      baseScale = rawScale;
    }
  }

  // Motion validation
  let animationIntensity = 0.85;
  let glassOpacity = 0.72;
  let blurRadius = 20;
  if (!isPlainRecord(input.motion)) {
    errors.push("motion must be an object.");
  } else {
    for (const key of Object.keys(input.motion)) {
      if (
        key !== "animationIntensity" &&
        key !== "glassOpacity" &&
        key !== "blurRadius"
      ) {
        errors.push(`Unexpected motion property "${key}".`);
      }
    }
    const rawAnim = input.motion.animationIntensity;
    if (typeof rawAnim !== "number" || !Number.isFinite(rawAnim) || rawAnim < 0 || rawAnim > 1.5) {
      errors.push("motion.animationIntensity must be between 0.0 and 1.5.");
    } else {
      animationIntensity = rawAnim;
    }

    const rawGlass = input.motion.glassOpacity;
    if (
      typeof rawGlass !== "number" ||
      !Number.isFinite(rawGlass) ||
      rawGlass < 0.2 ||
      rawGlass > 0.95
    ) {
      errors.push("motion.glassOpacity must be between 0.2 and 0.95.");
    } else {
      glassOpacity = rawGlass;
    }

    const rawBlur = input.motion.blurRadius;
    if (typeof rawBlur !== "number" || !Number.isFinite(rawBlur) || rawBlur < 0 || rawBlur > 40) {
      errors.push("motion.blurRadius must be between 0 and 40.");
    } else {
      blurRadius = rawBlur;
    }
  }

  // Default scene validation
  let defaultSceneId: SceneId = "drift";
  if (
    typeof input.defaultSceneId !== "string" ||
    !ALLOWED_SCENES.has(input.defaultSceneId as SceneId)
  ) {
    errors.push("defaultSceneId must be one of drift, aurora, still, pulse, focus, notorious.");
  } else {
    defaultSceneId = input.defaultSceneId as SceneId;
  }

  if (
    errors.length > 0 ||
    id === null ||
    name === null ||
    author === null ||
    version === null ||
    description === null
  ) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: [],
    theme: {
      schemaVersion: 1,
      id,
      name,
      author,
      version,
      description,
      colors: validatedColors as AtmosThemeColors,
      typography: { fontFamily, baseScale },
      motion: { animationIntensity, glassOpacity, blurRadius },
      defaultSceneId,
    },
  };
}

export function applyThemeCssVariables(
  theme: AtmosTheme,
  paletteOverride?: string[] | null,
  appFontFamily?: AppFontStyle,
): void {
  if (typeof document === "undefined") {
    return;
  }
  const root = document.documentElement;
  const effectiveAccent =
    paletteOverride && paletteOverride.length > 0 ? paletteOverride[0]! : theme.colors.accent;
  const effectiveHighlight =
    paletteOverride && paletteOverride.length > 1
      ? paletteOverride[1]!
      : paletteOverride && paletteOverride.length > 0
        ? paletteOverride[0]!
        : theme.colors.highlight;

  root.style.setProperty("--atmos-bg", theme.colors.background);
  root.style.setProperty("--atmos-surface", theme.colors.surface);
  root.style.setProperty("--atmos-surface-elevated", theme.colors.surfaceElevated);
  root.style.setProperty("--atmos-accent", effectiveAccent);
  root.style.setProperty("--atmos-highlight", effectiveHighlight);
  root.style.setProperty("--atmos-text-primary", theme.colors.textPrimary);
  root.style.setProperty("--atmos-text-secondary", theme.colors.textSecondary);
  root.style.setProperty("--atmos-border", theme.colors.border);
  root.style.setProperty("--atmos-font-scale", String(theme.typography.baseScale));
  root.style.setProperty("--atmos-glass-opacity", String(theme.motion.glassOpacity));
  root.style.setProperty("--atmos-blur-radius", `${theme.motion.blurRadius}px`);
  root.style.setProperty("--atmos-motion-intensity", String(theme.motion.animationIntensity));

  const accentRgb = hexToRgbTuple(effectiveAccent);
  if (accentRgb) {
    root.style.setProperty("--atmos-accent-rgb", `${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}`);
  }
  const highlightRgb = hexToRgbTuple(effectiveHighlight);
  if (highlightRgb) {
    root.style.setProperty(
      "--atmos-highlight-rgb",
      `${highlightRgb[0]}, ${highlightRgb[1]}, ${highlightRgb[2]}`,
    );
  }

  const fontStack = appFontFamily
    ? resolveAppFontStack(appFontFamily)
    : resolveFontStack(theme.typography.fontFamily);
  root.style.setProperty("--atmos-font-sans", fontStack);
}

export function resolveAppFontStack(style: AppFontStyle): string {
  switch (style) {
    case "geometric":
      return '"Avenir Next", "Century Gothic", "Bahnschrift", "Segoe UI Variable", sans-serif';
    case "editorial-serif":
      return '"New York", "Georgia", "Cambria", "Times New Roman", serif';
    case "modern-grotesk":
      return '"Helvetica Neue", "Inter", "Segoe UI Variable", Arial, sans-serif';
    case "mono-tech":
      return '"SF Mono", "JetBrains Mono", "Cascadia Code", Consolas, monospace';
    case "sf-pro":
    default:
      return '"SF Pro Display", "SF Pro Text", -apple-system, BlinkMacSystemFont, "Segoe UI Variable Display", sans-serif';
  }
}

export function resolveFontStack(family: ThemeFontFamily): string {
  switch (family) {
    case "inter":
      return '"SF Pro Display", "SF Pro Text", -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI Variable", "Segoe UI", sans-serif';
    case "segoe-ui":
      return '"Segoe UI Variable", "Segoe UI", "SF Pro Text", "Inter", sans-serif';
    case "mono":
      return '"JetBrains Mono", "Cascadia Mono", Consolas, monospace';
    case "system-sans":
    default:
      return '"SF Pro Display", "SF Pro Text", -apple-system, BlinkMacSystemFont, "Segoe UI Variable", "Segoe UI", sans-serif';
  }
}

export function hexToRgbTuple(hex: string): [number, number, number] | null {
  if (!HEX_COLOR_RE.test(hex)) {
    return null;
  }
  const clean = hex.slice(1);
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return [r, g, b];
}
