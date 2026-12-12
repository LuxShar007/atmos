export interface SpotlightTypographyStyle {
  fontFamily: string;
  fontWeight: number;
  letterSpacing: string;
  accentColor: string;
}

/**
 * Selects a clean, legally usable Apple-editorial typography treatment
 * and artwork-derived accent color without claiming proprietary font identification.
 */
export function resolveSpotlightTypography(options: {
  genreOrIdentity: string | null;
  extractedPalette?: string[] | null;
  fallbackAccent?: string;
}): SpotlightTypographyStyle {
  const identity = (options.genreOrIdentity ?? "").toLowerCase();
  const accentColor = options.extractedPalette?.[0] || options.fallbackAccent || "#F1A4B7";

  if (/classical|jazz|orchestra|acoustic|folk|opera|piano|indie/.test(identity)) {
    return {
      fontFamily: "Georgia, 'Times New Roman', serif",
      fontWeight: 500,
      letterSpacing: "-0.02em",
      accentColor,
    };
  }

  if (/electronic|synth|techno|ambient|house|cyber|experimental/.test(identity)) {
    return {
      fontFamily: "'Segoe UI Variable Display', 'Inter', system-ui, sans-serif",
      fontWeight: 600,
      letterSpacing: "0.04em",
      accentColor,
    };
  }

  return {
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI Variable Display', 'Inter', sans-serif",
    fontWeight: 600,
    letterSpacing: "-0.03em",
    accentColor,
  };
}
