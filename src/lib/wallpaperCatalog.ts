export type WallpaperCategory =
  | "all"
  | "abstract"
  | "nature"
  | "minimal"
  | "space"
  | "cyber";

export interface Curated4KWallpaper {
  id: string;
  title: string;
  category: Exclude<WallpaperCategory, "all">;
  resolution: "4K UHD";
  url: string;
  accentHex: string;
}

export const WALLPAPER_CATEGORIES: ReadonlyArray<{
  id: WallpaperCategory;
  label: string;
}> = [
  { id: "all", label: "All 4K" },
  { id: "abstract", label: "Abstract" },
  { id: "nature", label: "Nature" },
  { id: "minimal", label: "Minimal" },
  { id: "space", label: "Space" },
  { id: "cyber", label: "Cyber" },
];

export const CURATED_4K_WALLPAPERS: ReadonlyArray<Curated4KWallpaper> = [
  {
    id: "liquid-obsidian",
    title: "Liquid Obsidian",
    category: "abstract",
    resolution: "4K UHD",
    url: "https://images.unsplash.com/photo-1668681919287-7367677cdc4c?fm=jpg&fit=crop&w=3840&q=88",
    accentHex: "#A855F7",
  },
  {
    id: "prism-silk",
    title: "Prism Silk",
    category: "abstract",
    resolution: "4K UHD",
    url: "https://images.unsplash.com/photo-1672009190560-12e7bade8d09?fm=jpg&fit=crop&w=3840&q=88",
    accentHex: "#06B6D4",
  },
  {
    id: "nordic-fjord",
    title: "Nordic Mist Fjord",
    category: "nature",
    resolution: "4K UHD",
    url: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?fm=jpg&fit=crop&w=3840&q=88",
    accentHex: "#38BDF8",
  },
  {
    id: "alpine-dusk",
    title: "Alpine Dusk",
    category: "nature",
    resolution: "4K UHD",
    url: "https://images.unsplash.com/photo-1470770841072-f978cf4d019e?fm=jpg&fit=crop&w=3840&q=88",
    accentHex: "#818CF8",
  },
  {
    id: "slate-arch",
    title: "Monolith Concrete",
    category: "minimal",
    resolution: "4K UHD",
    url: "https://images.unsplash.com/photo-1518005020951-eccb494ad742?fm=jpg&fit=crop&w=3840&q=88",
    accentHex: "#CBD5E1",
  },
  {
    id: "dune-shadow",
    title: "Quiet Dunes",
    category: "minimal",
    resolution: "4K UHD",
    url: "https://images.unsplash.com/photo-1473580044384-7ba9967e16a0?fm=jpg&fit=crop&w=3840&q=88",
    accentHex: "#F59E0B",
  },
  {
    id: "nebula-veil",
    title: "Orion Veil",
    category: "space",
    resolution: "4K UHD",
    url: "https://images.unsplash.com/photo-1462331940025-496dfbfc7564?fm=jpg&fit=crop&w=3840&q=88",
    accentHex: "#C084FC",
  },
  {
    id: "lunar-eclipse",
    title: "Deep Cosmos",
    category: "space",
    resolution: "4K UHD",
    url: "https://images.unsplash.com/photo-1451187580459-43490279c0fa?fm=jpg&fit=crop&w=3840&q=88",
    accentHex: "#60A5FA",
  },
  {
    id: "neon-tokyo",
    title: "Tokyo Rain Neon",
    category: "cyber",
    resolution: "4K UHD",
    url: "https://images.unsplash.com/photo-1545569341-9eb8b30979d9?fm=jpg&fit=crop&w=3840&q=88",
    accentHex: "#EC4899",
  },
  {
    id: "synth-grid",
    title: "Violet Pulse Grid",
    category: "cyber",
    resolution: "4K UHD",
    url: "https://images.unsplash.com/photo-1550745165-9bc0b252726f?fm=jpg&fit=crop&w=3840&q=88",
    accentHex: "#8B5CF6",
  },
];


/** Returns a small gallery preview while preserving the original 4K source URL for the desktop. */
export function getWallpaperThumbnailUrl(wallpaper: Curated4KWallpaper): string {
  try {
    const preview = new URL(wallpaper.url);
    preview.searchParams.set("fm", "jpg");
    preview.searchParams.set("w", "900");
    preview.searchParams.set("q", "72");
    preview.searchParams.set("fit", "crop");
    return preview.toString();
  } catch {
    return wallpaper.url;
  }
}
