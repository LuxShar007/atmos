export function extractPaletteFromDataUrl(dataUrl: string): Promise<string[]> {
  return new Promise((resolve) => {
    if (!dataUrl.startsWith("data:image/")) {
      resolve([]);
      return;
    }

    const img = new Image();
    img.onload = () => {
      try {
        const size = 24;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve([]);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);
        resolve(computeDominantColors(data));
      } catch {
        resolve([]);
      }
    };
    img.onerror = () => resolve([]);
    img.src = dataUrl;
  });
}

export function computeDominantColors(rgba: Uint8ClampedArray): string[] {
  const buckets = new Map<string, { r: number; g: number; b: number; weight: number }>();

  for (let i = 0; i + 3 < rgba.length; i += 4) {
    const r = rgba[i] ?? 0;
    const g = rgba[i + 1] ?? 0;
    const b = rgba[i + 2] ?? 0;
    const a = rgba[i + 3] ?? 0;
    if (a < 128) continue;

    // Ignore near-black and near-white pixels so atmospheric tints remain expressive.
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const saturation = max === 0 ? 0 : (max - min) / max;
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    if (luminance < 0.08 || luminance > 0.92) continue;

    const qr = Math.round(r / 32) * 32;
    const qg = Math.round(g / 32) * 32;
    const qb = Math.round(b / 32) * 32;
    const key = `${qr},${qg},${qb}`;
    const weight = 1 + saturation * 2.5;
    const prev = buckets.get(key);
    if (prev) {
      prev.r += r * weight;
      prev.g += g * weight;
      prev.b += b * weight;
      prev.weight += weight;
    } else {
      buckets.set(key, { r: r * weight, g: g * weight, b: b * weight, weight });
    }
  }

  return Array.from(buckets.values())
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 3)
    .map((bucket) => {
      const r = clampChannel(Math.round(bucket.r / bucket.weight));
      const g = clampChannel(Math.round(bucket.g / bucket.weight));
      const b = clampChannel(Math.round(bucket.b / bucket.weight));
      return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
    });
}

function clampChannel(val: number): number {
  return Math.max(24, Math.min(235, val));
}

function toHex(val: number): string {
  return val.toString(16).padStart(2, "0").toUpperCase();
}
