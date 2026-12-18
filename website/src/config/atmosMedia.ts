export type AtmosScreenshotCategory = "Workspace" | "Atmosphere" | "Companion";

export interface AtmosScreenshotItem {
  id: "home" | "atmosphere" | "companion";
  src: string;
  fallbackSrc: string;
  width: number;
  height: number;
  alt: string;
  title: string;
  shortLabel: string;
  subtitle: string;
  category: AtmosScreenshotCategory;
}

/**
 * Curated, visually verified product screenshots from genuine Atmos Desktop captures.
 * Duplicate Home-tab captures (pulse, lyrics, widgets, studio, settings) are intentionally
 * excluded so every gallery card and showcase surface depicts a distinct product view.
 */
export const ATMOS_SCREENSHOTS: AtmosScreenshotItem[] = [
  {
    id: "home",
    src: "/screenshots/home.webp",
    fallbackSrc: "/screenshots/home.png",
    width: 1920,
    height: 1080,
    alt: "Atmos desktop home workspace with live atmospheric backdrop and glass controls",
    title: "Living Desktop Workspace",
    shortLabel: "Workspace",
    subtitle:
      "Atmos Home dashboard showing the Notorious atmospheric backdrop, live Spotify playback controls, Quick Controls, and the top-center Crystal Orb.",
    category: "Workspace",
  },
  {
    id: "atmosphere",
    src: "/screenshots/atmosphere.webp",
    fallbackSrc: "/screenshots/atmosphere.png",
    width: 1920,
    height: 1080,
    alt: "Atmos fullscreen Oil Paint album-art adaptive atmosphere with synced lyrics and rainbow screen-edge glow",
    title: "Album-Art Adaptive Atmosphere",
    shortLabel: "Adaptive Scene",
    subtitle:
      "Album artwork dynamically transforms the fullscreen Oil Paint atmosphere, kinetic synced lyrics, floating glass controls, and rainbow Beat-Orbit screen-edge glow across Windows.",
    category: "Atmosphere",
  },
  {
    id: "companion",
    src: "/screenshots/companion.webp",
    fallbackSrc: "/screenshots/companion.png",
    width: 1920,
    height: 1080,
    alt: "Atmos compact Crystal Orb media companion expanded above the desktop workspace",
    title: "Crystal Orb Companion",
    shortLabel: "Crystal Orb",
    subtitle:
      "Expanded floating Crystal Orb controller with media transport, Drift/Aurora/Still/Pulse/Notorious/Focus scenes, Cover Background modes (Off, Oil Paint, Retro), and Wall, Orbit, Lyrics, Sleep, and Open toggles.",
    category: "Companion",
  },
];

export const ATMOS_SCREENSHOT_BY_ID: Record<AtmosScreenshotItem["id"], AtmosScreenshotItem> = {
  home: ATMOS_SCREENSHOTS[0]!,
  atmosphere: ATMOS_SCREENSHOTS[1]!,
  companion: ATMOS_SCREENSHOTS[2]!,
};

export const ATMOS_SCREENSHOT_URLS = ATMOS_SCREENSHOTS.map((item) => item.src);
export const ATMOS_SCREENSHOT_FALLBACK_URLS = ATMOS_SCREENSHOTS.map((item) => item.fallbackSrc);

/**
 * Official Windows 11 four-pane mark at 512x512 resolution for GlassSlabLogo.
 * High-resolution geometry ensures sharp glass ray-traced slicing.
 */
export const WINDOWS_LOGO_SVG_DATA_URL = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512" fill="#ffffff"><rect x="64" y="64" width="180" height="180" rx="6"/><rect x="268" y="64" width="180" height="180" rx="6"/><rect x="64" y="268" width="180" height="180" rx="6"/><rect x="268" y="268" width="180" height="180" rx="6"/></svg>',
)}`;

/**
 * Official Atmos ribbon silhouette for LiquidGlassLogo & EnamelBadge.
 */
export const ATMOS_MARK_SVG_DATA_URL = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="none"><g transform="translate(88, 94) scale(0.95)"><path d="M87.811 291.653L41.811 205.653C30.811 185.653 35.811 170.653 53.811 156.653L198.811 43.6533C215.811 30.6533 229.811 34.6533 242.811 52.6533L319.811 160.653C332.811 179.653 326.811 194.653 305.811 202.653C260.811 219.653 216.811 228.653 174.811 247.653" stroke="#ffffff" stroke-width="76" stroke-linecap="round" stroke-linejoin="round"/></g></svg>',
)}`;

/**
 * Single source of truth for the Windows installation destination.
 * Update this when the public Windows distribution channel goes live.
 */
export const WINDOWS_INSTALL_CONFIG = {
  status: "coming-soon" as const,
  route: "download" as const,
  headline: "Atmos for Windows",
  statusLabel: "Coming Soon",
  ctaLabel: "Install on Windows",
  platformNote: "Windows 10 & Windows 11 (64-bit)",
} as const;
