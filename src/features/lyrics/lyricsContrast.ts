export interface LyricsContrastPalette {
  foreground: string;
  accent: string;
  muted: string;
  shadow: string;
}

type RGB = [number, number, number];
const LIGHT_TEXT = "#F8FAFC";
const DARK_TEXT = "#111827";

function parseHex(hex: string): RGB | null {
  const normalized = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) return null;
  return [
    Number.parseInt(normalized.slice(0, 2), 16),
    Number.parseInt(normalized.slice(2, 4), 16),
    Number.parseInt(normalized.slice(4, 6), 16),
  ];
}

function luminance([r, g, b]: RGB): number {
  const linear = [r, g, b].map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!;
}

function toHex(value: number): string {
  return Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, "0");
}

function complementaryColor([r, g, b]: RGB): string {
  const channels = [r / 255, g / 255, b / 255];
  const max = Math.max(...channels);
  const min = Math.min(...channels);
  const delta = max - min;
  let hue = 0;
  const lightness = (max + min) / 2;
  const saturation = delta === 0 ? 0 : delta / (1 - Math.abs(2 * lightness - 1));

  if (delta !== 0) {
    if (max === channels[0]) hue = ((channels[1]! - channels[2]!) / delta) % 6;
    else if (max === channels[1]) hue = (channels[2]! - channels[0]!) / delta + 2;
    else hue = (channels[0]! - channels[1]!) / delta + 4;
    hue = (hue * 60 + 360) % 360;
  }

  hue = (hue + 180) % 360;
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const x = chroma * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lightness - chroma / 2;
  const sector = Math.floor(hue / 60);
  const out: RGB =
    sector === 0 ? [chroma, x, 0] :
    sector === 1 ? [x, chroma, 0] :
    sector === 2 ? [0, chroma, x] :
    sector === 3 ? [0, x, chroma] :
    sector === 4 ? [x, 0, chroma] : [chroma, 0, x];

  return "#" + out.map((channel) => toHex((channel + m) * 255)).join("");
}

function contrastRatio(a: number, b: number): number {
  const lighter = Math.max(a, b);
  const darker = Math.min(a, b);
  return (lighter + 0.05) / (darker + 0.05);
}

function minimumPaletteContrast(color: string, backgrounds: RGB[]): number {
  const parsed = parseHex(color);
  if (!parsed || backgrounds.length === 0) return 0;
  const fg = luminance(parsed);
  return Math.min(...backgrounds.map((background) => contrastRatio(fg, luminance(background))));
}

export function createLyricsContrastPalette(colors: string[]): LyricsContrastPalette {
  const backgrounds = colors
    .map(parseHex)
    .filter((value): value is RGB => value !== null)
    .slice(0, 8);

  if (backgrounds.length === 0) {
    return {
      foreground: LIGHT_TEXT,
      accent: "#D8B4FE",
      muted: "rgba(248,250,252,0.76)",
      shadow: "rgba(0,0,0,0.82)",
    };
  }

  // Score both foregrounds against every extracted palette swatch, not just
  // the first one. This is more robust for mixed-lightness portraits and covers.
  const lightScore = minimumPaletteContrast(LIGHT_TEXT, backgrounds);
  const darkScore = minimumPaletteContrast(DARK_TEXT, backgrounds);
  const useDarkText = darkScore > lightScore;
  const foreground = useDarkText ? DARK_TEXT : LIGHT_TEXT;
  const accentCandidate = complementaryColor(backgrounds[0]!);
  const accent = minimumPaletteContrast(accentCandidate, backgrounds) >= 3
    ? accentCandidate
    : foreground;

  return {
    foreground,
    accent,
    muted: useDarkText ? "rgba(17,24,39,0.76)" : "rgba(248,250,252,0.76)",
    shadow: useDarkText ? "rgba(255,255,255,0.26)" : "rgba(0,0,0,0.82)",
  };
}
