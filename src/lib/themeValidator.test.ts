import { describe, expect, it } from "vitest";
import { MAX_THEME_BYTES, validateAtmosThemeJson } from "@/lib/themeValidator";

const VALID_THEME = JSON.stringify({
  schemaVersion: 1,
  id: "midnight-violet",
  name: "Midnight Violet",
  author: "Atmos QA",
  version: "1.0.0",
  description: "Declarative test theme",
  colors: {
    background: "#09090b",
    surface: "#121216",
    surfaceElevated: "#18181d",
    accent: "#7c5cff",
    highlight: "#b8a9ff",
    textPrimary: "#f5f5f7",
    textSecondary: "#9a9aa6",
    border: "#26262e",
  },
  typography: {
    fontFamily: "inter",
    baseScale: 1.0,
  },
  motion: {
    animationIntensity: 0.85,
    glassOpacity: 0.72,
    blurRadius: 20,
  },
  defaultSceneId: "drift",
});

describe("validateAtmosThemeJson", () => {
  it("accepts and normalizes valid declarative themes", () => {
    const res = validateAtmosThemeJson(VALID_THEME);
    expect(res.valid).toBe(true);
    expect(res.errors).toHaveLength(0);
    expect(res.theme?.colors.accent).toBe("#7C5CFF");
  });

  it("rejects executable script or CSS url injections", () => {
    const injected = VALID_THEME.replace("Midnight Violet", "<script>alert(1)</script>");
    const res = validateAtmosThemeJson(injected);
    expect(res.valid).toBe(false);
    expect(res.errors.join(" ")).toMatch(/disallowed/i);

    const cssUrl = VALID_THEME.replace("Declarative test theme", "url(https://evil.test/x.css)");
    const resCss = validateAtmosThemeJson(cssUrl);
    expect(resCss.valid).toBe(false);
  });

  it("rejects unknown properties, invalid colors, and oversized payloads", () => {
    const extra = JSON.parse(VALID_THEME) as Record<string, unknown>;
    extra.customJs = "alert(1)";
    expect(validateAtmosThemeJson(JSON.stringify(extra)).valid).toBe(false);

    const badHex = VALID_THEME.replace("#7c5cff", "violet");
    expect(validateAtmosThemeJson(badHex).valid).toBe(false);

    const oversized = " ".repeat(MAX_THEME_BYTES + 10);
    expect(validateAtmosThemeJson(oversized).valid).toBe(false);
  });
});
