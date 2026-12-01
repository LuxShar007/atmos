export const GITHUB_OWNER = import.meta.env.VITE_GITHUB_OWNER || "LuxShar007";
export const GITHUB_REPO = import.meta.env.VITE_GITHUB_REPO || "atmos";
export const RELEASES_REPO = import.meta.env.VITE_RELEASES_REPO || "atmos-releases";

export const REPO_SLUG = `${GITHUB_OWNER}/${GITHUB_REPO}`;
export const RELEASES_REPO_SLUG = `${GITHUB_OWNER}/${RELEASES_REPO}`;
export const REPO_URL = `https://github.com/${REPO_SLUG}`;
export const RELEASES_URL = `https://github.com/${RELEASES_REPO_SLUG}/releases`;
export const LATEST_RELEASE_URL = `${RELEASES_URL}/latest`;
export const INSTALLER_FILENAME = "Atmos-Setup.exe";
export const LATEST_INSTALLER_URL = `${RELEASES_URL}/latest/download/${INSTALLER_FILENAME}`;
export const LATEST_MANIFEST_URL = `${RELEASES_URL}/latest/download/latest.json`;
export const CHECKSUMS_URL = `${RELEASES_URL}/latest/download/SHA256SUMS.txt`;

export const CURRENT_RELEASE = {
  version: "0.1.1",
  tag: "v0.1.1",
  channel: "Stable",
  publishedDate: "2026-12-01",
  architecture: "Windows x86_64 (64-bit)",
  installerFormat: "Atmos Setup (.exe)",
  requirements: [
    "Windows 10 (1903+) or Windows 11 (64-bit)",
    "Microsoft Edge WebView2 Runtime (Evergreen)",
    "DirectX 11 / WebGL2-capable GPU (integrated or discrete)",
    "~180 MB free disk space",
  ],
  notes: [
    "5 WebGL2/Canvas 2D atmospheric scenes (Drift, Aurora, Still, Pulse, Focus)",
    "Native Windows WASAPI loopback audio capture with Bass, Mid, and High sensitivity controls",
    "Windows Media (GSMTC) integration with 20 synced lyrics motion presets and LRC library",
    "Floating Atmos Orb companion window, desktop widgets, and Home Display wallpaper mode",
    "Signed automatic update client powered by Tauri v2 updater",
  ],
};

export interface ChangelogEntry {
  version: string;
  date: string;
  channel: "Stable" | "Beta";
  highlights: string[];
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: "0.1.1",
    date: "2026-12-01",
    channel: "Stable",
    highlights: [
      "Upgraded Star Nodes lyrics motion with 2D constellation word spreading and crosshair target reticle.",
      "Added Fisheye Lens lyrics motion preset and fixed partial-word sweep/glow rendering.",
      "Improved Windows GSMTC lyrics timeline sync and added multi-stage LRCLIB search fallback.",
      "Bundled WebView2Loader.dll cleanly inside standalone Atmos-Setup.exe.",
    ],
  },
  {
    version: "0.1.0",
    date: "2026-12-01",
    channel: "Stable",
    highlights: [
      "Initial Windows x86_64 desktop release with Tauri 2, Rust, React 19, and WebGL2.",
      "Added WASAPI loopback audio analyzer for real-time Pulse and Beat Orbit edge lighting.",
      "Added GSMTC media session tracking, synced `.lrc` lyrics engine with 20 motion presets, and tap-to-sync studio.",
      "Added SQLite schema migrations, `.atmos` theme validation, and Tauri signed auto-updater.",
    ],
  },
];

export interface ScreenshotItem {
  id: string;
  title: string;
  src: string;
  caption: string;
}

export const GENUINE_SCREENSHOTS: ScreenshotItem[] = [
  {
    id: "home",
    title: "Home Dashboard",
    src: "/screenshots/home.png",
    caption: "Quick launch for scenes, personal modes, active media controls, and display toggles.",
  },
  {
    id: "atmosphere",
    title: "Atmosphere Scenes",
    src: "/screenshots/atmosphere.png",
    caption: "Real-time WebGL2 shader and particle scenes with album-art color extraction.",
  },
  {
    id: "pulse",
    title: "Pulse Audio Engine",
    src: "/screenshots/pulse.png",
    caption: "Opt-in Windows WASAPI loopback capture with Bass, Mid, and High sensitivity tuning.",
  },
  {
    id: "lyrics",
    title: "Synced Lyrics",
    src: "/screenshots/lyrics.png",
    caption: "Live timeline-synced lyrics with 20 motion presets and an integrated `.lrc` offset editor.",
  },
  {
    id: "widgets",
    title: "Desktop Widgets",
    src: "/screenshots/widgets.png",
    caption: "Modular clock, focus timer, now-playing, and waveform widgets with opacity controls.",
  },
  {
    id: "companion",
    title: "Atmos Orb Companion",
    src: "/screenshots/companion.png",
    caption: "Floating translucent control orb with quick scene switching and playback transport.",
  },
  {
    id: "studio",
    title: "Theme Studio",
    src: "/screenshots/studio.png",
    caption: "Import, validate, customize, and export `.atmos.json` glass themes.",
  },
  {
    id: "settings",
    title: "Settings & Performance",
    src: "/screenshots/settings.png",
    caption: "Refresh-rate targets up to 144+ Hz, quality profiles, global hotkeys, and updates.",
  },
];
