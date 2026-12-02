export const GITHUB_OWNER = import.meta.env.VITE_GITHUB_OWNER || "LuxShar007";
export const GITHUB_REPO = import.meta.env.VITE_GITHUB_REPO || "atmos";
export const RELEASES_REPO = import.meta.env.VITE_RELEASES_REPO || "atmos-releases";

export const REPO_SLUG = `${GITHUB_OWNER}/${GITHUB_REPO}`;
export const RELEASES_REPO_SLUG = `${GITHUB_OWNER}/${RELEASES_REPO}`;
export const REPO_URL = `https://github.com/${REPO_SLUG}`;
export const ISSUES_URL = `${REPO_URL}/issues`;
export const CONTRIBUTING_URL = `${REPO_URL}/blob/main/docs/CONTRIBUTING.md`;
export const RELEASES_URL = `https://github.com/${RELEASES_REPO_SLUG}/releases`;
export const LATEST_RELEASE_URL = `${RELEASES_URL}/latest`;
export const INSTALLER_FILENAME = "Atmos-Setup.exe";
export const LATEST_INSTALLER_URL = `${RELEASES_URL}/latest/download/${INSTALLER_FILENAME}`;
export const LATEST_MANIFEST_URL = `${RELEASES_URL}/latest/download/latest.json`;
export const CHECKSUMS_URL = `${RELEASES_URL}/latest/download/SHA256SUMS.txt`;

export interface PublishedReleaseInfo {
  version: string;
  tag: string;
  publishedDate: string;
  architecture: string;
  installerFormat: string;
  installerSizeBytes: number | null;
  installerSizeLabel: string;
  installerAvailable: boolean;
  installerUrl: string | null;
  releaseUrl: string;
  checksumsAvailable: boolean;
  checksumsUrl: string | null;
  updaterManifestAvailable: boolean;
  sha256: string | null;
  notes: string[];
  requirements: string[];
}

export const STABLE_FALLBACK_RELEASE: PublishedReleaseInfo = {
  version: "0.1.0",
  tag: "v0.1.0",
  publishedDate: "2026-12-01",
  architecture: "Windows x86_64 (64-bit)",
  installerFormat: "Atmos Setup (.exe)",
  installerSizeBytes: 13_406_960,
  installerSizeLabel: "12.79 MB",
  installerAvailable: true,
  installerUrl: LATEST_INSTALLER_URL,
  releaseUrl: LATEST_RELEASE_URL,
  checksumsAvailable: true,
  checksumsUrl: CHECKSUMS_URL,
  updaterManifestAvailable: false,
  sha256: null,
  requirements: [
    "Windows 10 (1903+) or Windows 11 (64-bit)",
    "Microsoft Edge WebView2 Runtime (Evergreen)",
    "DirectX 11 / WebGL2-capable GPU (integrated or discrete)",
    "~180 MB free disk space",
  ],
  notes: [
    "5 real-time WebGL2/Canvas 2D atmospheric scenes (Drift, Aurora, Still, Pulse, Focus)",
    "Opt-in Windows WASAPI loopback audio reactivity with Bass, Mid, and High sensitivity controls",
    "Windows GSMTC media integration with local .lrc playback, offset editor, and 21 lyrics motion presets",
    "Floating Atmos Orb companion, desktop widgets, Home Display stage (HWND_BOTTOM), and Theme Studio",
    "Signed in-app updates via Tauri v2 updater",
  ],
};

export interface ChangelogEntry {
  version: string;
  date: string;
  channel: "Stable" | "Release Candidate";
  highlights: string[];
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: "0.1.0",
    date: "2026-12-01",
    channel: "Stable",
    highlights: [
      "Initial Windows x86_64 desktop release built with Tauri 2, Rust, React 19, and WebGL2.",
      "WASAPI loopback audio analyzer for real-time Pulse scenes and Beat Orbit edge lighting.",
      "GSMTC media session tracking, synced .lrc lyrics engine, and tap-to-sync timing editor.",
      "SQLite schema migrations, .atmos theme validation, and standalone Atmos-Setup.exe installer.",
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
    caption: "Scene quick-switch, personal modes, active media transport, and surface controls.",
  },
  {
    id: "atmosphere",
    title: "Atmosphere Scenes",
    src: "/screenshots/atmosphere.png",
    caption: "WebGL2 shader scenes with Canvas 2D fallback, refresh-rate targets, and album-art tinting.",
  },
  {
    id: "pulse",
    title: "Pulse Audio Engine",
    src: "/screenshots/pulse.png",
    caption: "Opt-in Windows WASAPI loopback capture with Bass, Mid, and High sensitivity sliders.",
  },
  {
    id: "lyrics",
    title: "Synced Lyrics",
    src: "/screenshots/lyrics.png",
    caption: "Timeline-synced .lrc playback, offset calibration, and 21 motion presets.",
  },
  {
    id: "widgets",
    title: "Desktop Widgets",
    src: "/screenshots/widgets.png",
    caption: "Clock, focus timer, now-playing, album artwork, waveform, and quote widgets.",
  },
  {
    id: "companion",
    title: "Atmos Orb",
    src: "/screenshots/companion.png",
    caption: "Translucent floating orb with Mini Dot collapse, playback ring, and quick actions.",
  },
  {
    id: "studio",
    title: "Theme Studio",
    src: "/screenshots/studio.png",
    caption: "Import, schema-validate, customize, and export .atmos.json glass themes.",
  },
  {
    id: "settings",
    title: "Settings & Performance",
    src: "/screenshots/settings.png",
    caption: "Quality profiles, global hotkeys, Windows startup toggle, and signed update checks.",
  },
];
