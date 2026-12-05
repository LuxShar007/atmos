export interface LyricsContrastPalette {
  foreground: string;
  accent: string;
  muted: string;
  shadow: string;
}

function parseHex(hex: string): [number, number, number] | null {
  const normalized = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) return null;
  return [
    Number.parseInt(normalized.slice(0, 2), 16),
    Number.parseInt(normalized.slice(2, 4), 16),
    Number.parseInt(normalized.slice(4, 6), 16),
  ];
}

function luminance([r, g, b]: [number, number, number]): number {
  const linear = [r, g, b].map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!;
}

function toHex(value: number): string {
  return Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, "0");
}

function complementaryColor([r, g, b]: [number, number, number]): string {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const delta = max - min;
  let hue = 0;
  const lightness = (max + min) / 2;
  const saturation = delta === 0 ? 0 : delta / (1 - Math.abs(2 * lightness - 1));

  if (delta !== 0) {
    if (max === r / 255) hue = ((g - b) / 255 / delta) % 6;
    else if (max === g / 255) hue = (b - r) / 255 / delta + 2;
    else hue = (r - g) / 255 / delta + 4;
    hue = (hue * 60 + 360) % 360;
  }

  hue = (hue + 180) % 360;
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const x = chroma * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lightness - chroma / 2;
  const sector = Math.floor(hue / 60);
  const channels: [number, number, number] =
    sector === 0 ? [chroma, x, 0] :
    sector === 1 ? [x, chroma, 0] :
    sector === 2 ? [0, chroma, x] :
    sector === 3 ? [0, x, chroma] :
    sector === 4 ? [x, 0, chroma] : [chroma, 0, x];

  return `#${toHex((channels[0] + m) * 255)}${toHex((channels[1] + m) * 255)}${toHex((channels[2] + m) * 255)}`;
}

function contrastRatio(a: number, b: number): number {
  const lighter = Math.max(a, b);
  const darker = Math.min(a, b);
  return (lighter + 0.05) / (darker + 0.05);
}

export function createLyricsContrastPalette(colors: string[]): LyricsContrastPalette {
  const rgb = colors.map(parseHex).find((value): value is [number, number, number] => value !== null);
  if (!rgb) {
    return {
      foreground: "#F8FAFC",
      accent: "#D8B4FE",
      muted: "rgba(248,250,252,0.72)",
      shadow: "rgba(0,0,0,0.78)",
    };
  }

  const backgroundLuminance = luminance(rgb);
  const useDarkText = contrastRatio(backgroundLuminance, luminance([248, 250, 252])) <
    contrastRatio(backgroundLuminance, luminance([17, 24, 39]));
  const foreground = useDarkText ? "#111827" : "#F8FAFC";
  const foregroundLuminance = luminance(useDarkText ? [17, 24, 39] : [248, 250, 252]);
  const complementary = complementaryColor(rgb);
  const complementaryRgb = parseHex(complementary)!;
  const accent = contrastRatio(luminance(complementaryRgb), backgroundLuminance) >= 3
    ? complementary
    : foreground;
  return {
    foreground,
    accent,
    muted: useDarkText ? "rgba(17,24,39,0.72)" : "rgba(248,250,252,0.72)",
    shadow: useDarkText ? "rgba(255,255,255,0.28)" : "rgba(0,0,0,0.78)",
  };
}
