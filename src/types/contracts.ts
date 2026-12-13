export type SceneId = "drift" | "aurora" | "still" | "pulse" | "focus" | "notorious";

export interface SceneDescriptor {
  id: SceneId;
  name: string;
  subtitle: string;
  description: string;
  palette: [string, string, string];
  supportsAudioReactivity: boolean;
  defaultIntensity: number;
}

export interface SceneConfig {
  activeSceneId: SceneId;
  recentSceneIds: SceneId[];
  intensity: number;
  speed?: number;
  albumArtTint: boolean;
  albumArtTintUserSet?: boolean;
  extractedPalette: string[] | null;
}

export type ThemeFontFamily = "inter" | "system-sans" | "segoe-ui" | "mono";

export interface AtmosThemeColors {
  background: string;
  surface: string;
  surfaceElevated: string;
  accent: string;
  highlight: string;
  textPrimary: string;
  textSecondary: string;
  border: string;
}

export interface AtmosThemeTypography {
  fontFamily: ThemeFontFamily;
  baseScale: number;
}

export interface AtmosThemeMotion {
  animationIntensity: number;
  glassOpacity: number;
  blurRadius: number;
}

export interface AtmosTheme {
  schemaVersion: 1;
  id: string;
  name: string;
  author: string;
  version: string;
  description: string;
  colors: AtmosThemeColors;
  typography: AtmosThemeTypography;
  motion: AtmosThemeMotion;
  defaultSceneId: SceneId;
}

export interface ThemeRecord {
  theme: AtmosTheme;
  isBuiltIn: boolean;
  importedAt: string | null;
}

export type PulseStatus = "disabled" | "starting" | "active" | "unavailable" | "error";

export interface AudioOutputDevice {
  id: string;
  name: string;
  isDefault: boolean;
}

export interface PulseConfig {
  enabled: boolean;
  selectedDeviceId: string | null;
  sensitivity: number;
  animationIntensity: number;
  bassGain: number;
  midGain: number;
  highGain: number;
}

export interface AudioFeatures {
  rms: number;
  peak: number;
  bass: number;
  mid: number;
  high: number;
  waveform: number[];
  timestampMs: number;
}

export interface PulseState {
  status: PulseStatus;
  config: PulseConfig;
  activeDeviceName: string | null;
  message: string | null;
  devices: AudioOutputDevice[];
}

export type MediaAvailability = "available" | "no_session" | "unsupported" | "error";

export type PlaybackStatus =
  | "closed"
  | "opened"
  | "changing"
  | "stopped"
  | "playing"
  | "paused"
  | "unknown";

export interface MediaCapabilities {
  canPlay: boolean;
  canPause: boolean;
  canNext: boolean;
  canPrevious: boolean;
}

export interface MediaSessionInfo {
  sessionId: string;
  appId: string;
  title: string;
  artist: string;
  album: string;
  playbackStatus: PlaybackStatus;
  isCurrent: boolean;
}

export interface MediaState {
  availability: MediaAvailability;
  statusMessage: string | null;
  activeSession: MediaSessionInfo | null;
  sessions: MediaSessionInfo[];
  artworkDataUrl: string | null;
  motionArtworkUrl?: string | null;
  positionSecs: number | null;
  durationSecs: number | null;
  playbackRate?: number | null;
  capabilities: MediaCapabilities;
}

export type WidgetKind =
  | "now-playing"
  | "album-artwork"
  | "ambient-clock"
  | "focus-timer"
  | "audio-waveform"
  | "scene-switcher"
  | "personal-quote"
  | "lyrics-sync"
  | "weather"
  | "calendar-agenda"
  | "system-hud"
  | "battery"
  | "countdown"
  | "custom-widget";

export type LyricsAlignmentMode = "left" | "center" | "right";

export type LyricsMotionPreset =
  | "kinetic-typography"
  | "reference-b-experience"
  | "fluid-focus"
  | "karaoke-glide"
  | "spring-wave"
  | "pulse-kinetic"
  | "cinematic-3d"
  | "typewriter-reveal"
  | "spotlight-stage"
  | "ambient-drift"
  | "paper-comic"
  | "star-nodes"
  | "cloud-drift"
  | "wind-sweep"
  | "orbit-drift"
  | "gravity-bounce"
  | "spiral-vortex"
  | "scatter-magnet"
  | "neon-echo"
  | "prism-split"
  | "wave-ribbon"
  | "ink-bloom"
  | "lens-fisheye"
  | "depth-focus"
  | "liquid-motion"
  | "minimal-lyrics";

export interface TrackLyricsRecord {
  trackKey: string;
  title: string;
  artist: string;
  rawLrc: string;
  source: string;
  offsetMs: number;
  updatedAt: string;
}

export interface TrackLyricsLookupResult {
  record: TrackLyricsRecord | null;
  message: string | null;
}

export interface WidgetConfig {
  id: string;
  kind: WidgetKind;
  title: string;
  visible: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  opacity: number;
  customText: string | null;
  useThemeAccent: boolean;
}

export type PersonalModeId = "listening" | "studying" | "gaming" | "working" | "personal";

export interface PersonalModePreset {
  id: PersonalModeId;
  name: string;
  description: string;
  sceneId: SceneId;
  themeId: string;
  pulseRecommended: boolean;
  visibleWidgets: WidgetKind[];
}

export type QualityProfile = "auto" | "power-saver" | "balanced" | "high-performance";

export type ScreenEdgeLightMode = "off" | "steady" | "beat-orbit";

export type WallpaperCoverStyle =
  | "none"
  | "default-cover"
  | "moving-cover"
  | "flow-cover"
  | "animated-cover"
  | "retro"
  | "oil-paint"
  | "ascii"
  | "motion-video"
  | "crumpled-paper";

export type MotionVideoLayoutMode =
  | "auto"
  | "fullscreen-fill"
  | "center-video"
  | "adaptive-blur-fill";

export type AliveMotionSource = "auto" | "native" | "atmos" | "custom";

export type WallpaperShowcaseMode = "none" | "lyrics" | "cover-art" | "vinyl" | "video";

export type WallpaperMotionDirection = "auto" | "left" | "right" | "up" | "down" | "up-left" | "up-right" | "down-left" | "down-right" | "diagonal";

export type AppFontStyle =
  | "sf-pro"
  | "geometric"
  | "editorial-serif"
  | "modern-grotesk"
  | "mono-tech";

export type TargetFps = 30 | 60 | 120 | 144 | 240;

export interface AppSettings {
  targetFps: TargetFps;
  qualityProfile: QualityProfile;
  reducedMotion: boolean;
  motionBlurEnabled: boolean;
  motionBlurIntensity: number;
  wallpaperDepthEnabled: boolean;
  wallpaperAuraEnabled: boolean;
  wallpaperCinematicEnabled: boolean;
  wallpaperParticlesEnabled: boolean;
  wallpaperParticleStyle: string;
  adaptiveDesktopEnabled: boolean;
  desktopExperienceMode: string;
  wallpaperParallaxIntensity: number;
  minimizeToTray: boolean;
  companionVisible: boolean;
  companionAlwaysOnTop: boolean;
  companionSkipTaskbar: boolean;
  companionTransparency: number;
  activeModeId: PersonalModeId;
  activeThemeId: string;
  autoModeOnPlayback: boolean;
  lyricsOnlineLookup: boolean;
  lyricsOnlineLookupUserSet?: boolean;
  lyricsMotionPreset: LyricsMotionPreset;
  lyricsStarNodeSpacing?: number;
  lyricsScale?: number;
  lyricsPosX?: number;
  lyricsPosY?: number;
  lyricsAlignment?: LyricsAlignmentMode;
  desktopWallpaperEnabled: boolean;
  wallpaperShowLyrics: boolean;
  wallpaperShowWidgets: boolean;
  companionClickThrough: boolean;
  screenEdgeLight: ScreenEdgeLightMode;
  companionMiniDot: boolean;
  wallpaperMonitorIndex: number | null;
  wallpaperCoverStyle: WallpaperCoverStyle;
  aliveMotionSource?: AliveMotionSource;
  aliveMotionIntensity?: number;
  aliveMotionSpeed?: number;
  aliveCustomVideoUrl?: string;
  wallpaperMotionDirection: WallpaperMotionDirection;
  wallpaperAccentColor: string;
  lyricsAccentColor: string;
  appFontFamily: AppFontStyle;
  autoEdgeLightOnPlayback: boolean;
  wallpaperShowcaseMode: WallpaperShowcaseMode;
  wallpaperYoutubeVideoUrl: string;
  launchOnStartup: boolean;
  wallpaperEditMode: boolean;
  volumeHudEnabled?: boolean;
  oilPaintIntensity?: number;
  oilPaintScale?: number;
  retroDistortionIntensity?: number;
  retroContourDensity?: number;
  retroLiquidSpeed?: number;
  retroHighlightIntensity?: number;
  retroColorIntensity?: number;
  retroBackgroundDarkness?: number;
  retroGrainIntensity?: number;
  retroMotionIntensity?: number;
  motionVideoLayoutMode?: MotionVideoLayoutMode;
  motionVideoBlur?: number;
  motionVideoForegroundScale?: number;
  motionVideoBrightness?: number;
  motionVideoSaturation?: number;
  motionVideoColorMatch?: number;
  artistSpotlightEnabled?: boolean;
  artistSpotlightDurationSecs?: number;
  artistSpotlightReplayNonce?: number;
  dockEnabled?: boolean;
  dockScale?: number;
  dockPosX?: number;
  dockPosY?: number;
  edgeLightDirection?: "clockwise" | "anticlockwise";
  edgeLightRgbColor?: string;
  desktopWallpaperImageUrl?: string;
}

export interface MonitorInfo {
  index: number;
  name: string;
  width: number;
  height: number;
  isPrimary: boolean;
}

export interface WindowVisibilityPayload {
  window: string;
  visible: boolean;
  minimized: boolean;
  focused: boolean;
}

export type DistributionChannel = "direct" | "msix";

export interface RuntimeEnvironment {
  isTauri: boolean;
  platform: string;
  mediaAdapterStatus: string;
  audioAdapterStatus: string;
  lyricsStatus: string;
  appVersion: string;
  distributionChannel?: DistributionChannel;
}

export type Edition = "free" | "peach";

export type PeachTier = "PEACH_1_DEVICE" | "PEACH_3_DEVICES" | "PEACH_5_DEVICES";

export type EntitlementId =
  | "peach.premium_scenes"
  | "peach.advanced_visualizer"
  | "peach.multi_monitor"
  | "peach.scene_studio"
  | "peach.advanced_widgets"
  | "peach.theme_studio";

export type LicenseStatus =
  | "free"
  | "activated"
  | "offline-grace"
  | "expired-grace"
  | "invalid";

export interface ActivatedDeviceInfo {
  id: string;
  name: string;
  fingerprintShort: string;
  platform: string;
  isCurrent: boolean;
  activatedAt: string;
}

export interface LicenseState {
  edition: Edition;
  tier: PeachTier | null;
  status: LicenseStatus;
  licenseKeyMasked: string | null;
  entitlements: EntitlementId[];
  activatedDevicesCount: number;
  maxDevices: number;
  currentDevice: ActivatedDeviceInfo;
  devices: ActivatedDeviceInfo[];
  offlineGraceRemainingDays: number | null;
  lastValidatedAt: number | null;
  lastError: string | null;
}

export interface SystemVolumeState {
  levelPercent: number;
  muted: boolean;
  available: boolean;
}

export interface SystemMetrics {
  cpuUsagePercent: number;
  usedMemoryBytes: number;
  totalMemoryBytes: number;
  coreCount: number;
  batteryPresent: boolean | null;
  batteryPercent: number | null;
  acConnected: boolean | null;
  charging: boolean | null;
  batterySaver: boolean | null;
  gpuMemoryUsedBytes: number | null;
  gpuMemoryBudgetBytes: number | null;
  gpuAdapterName: string | null;
}

export interface AppSnapshot {
  settings: AppSettings;
  scene: SceneConfig;
  pulse: PulseState;
  media: MediaState;
  widgets: WidgetConfig[];
  themes: ThemeRecord[];
  modes: PersonalModePreset[];
  runtime: RuntimeEnvironment;
  license?: LicenseState;
}

export type MediaCommandAction = "play" | "pause" | "next" | "previous";

export type AppNavTab =
  | "home"
  | "atmosphere"
  | "pulse"
  | "insights"
  | "lyrics"
  | "widgets"
  | "studio"
  | "settings";
