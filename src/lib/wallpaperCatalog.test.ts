import { describe, expect, it } from "vitest";
import {
  CURATED_4K_WALLPAPERS,
  getWallpaperThumbnailUrl,
} from "./wallpaperCatalog";

describe("curated 4K wallpaper catalog", () => {
  it("keeps every desktop wallpaper source at 3840px width", () => {
    expect(CURATED_4K_WALLPAPERS).toHaveLength(10);
    for (const wallpaper of CURATED_4K_WALLPAPERS) {
      const source = new URL(wallpaper.url);
      expect(source.hostname).toBe("images.unsplash.com");
      expect(source.searchParams.get("w")).toBe("3840");
      expect(source.searchParams.get("q")).toBe("85");
    }
  });

  it("generates smaller gallery previews without forcing a fixed height", () => {
    for (const wallpaper of CURATED_4K_WALLPAPERS) {
      const preview = new URL(getWallpaperThumbnailUrl(wallpaper));
      expect(preview.searchParams.get("w")).toBe("960");
      expect(preview.searchParams.get("q")).toBe("80");
      expect(preview.searchParams.get("auto")).toBe("format");
      expect(preview.searchParams.get("fit")).toBe("crop");
      expect(preview.searchParams.has("h")).toBe(false);
      expect(wallpaper.url).toContain("w=3840");
    }
  });
});
