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
    url: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=3840&q=85",
    accentHex: "#A855F7",
  },
  {
    id: "prism-silk",
    title: "Prism Silk",
    category: "abstract",
    resolution: "4K UHD",
    url: "https://images.unsplash.com/photo-1634017839464-5c339ebe3cb4?auto=format&fit=crop&w=3840&q=85",
    accentHex: "#06B6D4",
  },
  {
    id: "nordic-fjord",
    title: "Nordic Mist Fjord",
    category: "nature",
    resolution: "4K UHD",
    url: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=3840&q=85",
    accentHex: "#38BDF8",
  },
  {
    id: "alpine-dusk",
    title: "Alpine Dusk",
    category: "nature",
    resolution: "4K UHD",
    url: "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=3840&q=85",
    accentHex: "#818CF8",
  },
  {
    id: "slate-arch",
    title: "Monolith Concrete",
    category: "minimal",
    resolution: "4K UHD",
    url: "https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&w=3840&q=85",
    accentHex: "#CBD5E1",
  },
  {
    id: "dune-shadow",
    title: "Quiet Dunes",
    category: "minimal",
    resolution: "4K UHD",
    url: "https://images.unsplash.com/photo-1509316975850-ff9c5deb0cd9?auto=format&fit=crop&w=3840&q=85",
    accentHex: "#F59E0B",
  },
  {
    id: "nebula-veil",
    title: "Orion Veil",
    category: "space",
    resolution: "4K UHD",
    url: "https://images.unsplash.com/photo-1462331940025-496dfbfc7564?auto=format&fit=crop&w=3840&q=85",
    accentHex: "#C084FC",
  },
  {
    id: "lunar-eclipse",
    title: "Deep Cosmos",
    category: "space",
    resolution: "4K UHD",
    url: "https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=3840&q=85",
    accentHex: "#60A5FA",
  },
  {
    id: "neon-tokyo",
    title: "Tokyo Rain Neon",
    category: "cyber",
    resolution: "4K UHD",
    url: "https://images.unsplash.com/photo-1545569341-9eb8b30979d9?auto=format&fit=crop&w=3840&q=85",
    accentHex: "#EC4899",
  },
  {
    id: "synth-grid",
    title: "Rose Pulse Grid",
    category: "cyber",
    resolution: "4K UHD",
    url: "https://images.unsplash.com/photo-1550745165-9bc0b252726f?auto=format&fit=crop&w=3840&q=85",
    accentHex: "#E88EAA",
  },
];


/** Returns a small gallery preview while preserving the original 4K source URL for the desktop. */
export function getWallpaperThumbnailUrl(wallpaper: Curated4KWallpaper): string {
  try {
    const preview = new URL(wallpaper.url);
    // Use Unsplash's width-only resizing so it can choose a valid source
    // crop for the image. Avoid forcing a second, hard-coded height.
    preview.searchParams.set("auto", "format");
    preview.searchParams.set("w", "960");
    preview.searchParams.delete("h");
    preview.searchParams.set("q", "80");
    preview.searchParams.set("fit", "crop");
    return preview.toString();
  } catch {
    return wallpaper.url;
  }
}
