import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type {
  AppSettings,
  AppSnapshot,
  AtmosTheme,
  AudioFeatures,
  LicenseState,
  MediaCommandAction,
  MediaState,
  MonitorInfo,
  PersonalModeId,
  PulseConfig,
  PulseState,
  QualityProfile,
  SceneConfig,
  SceneId,
  TargetFps,
  TrackLyricsLookupResult,
  TrackLyricsRecord,
  WidgetConfig,
  WindowVisibilityPayload,
  SystemMetrics,
  SystemVolumeState,
} from "@/types/contracts";

export const ATMOS_EVENTS = {
  STATE_UPDATED: "atmos://state-updated",
  MEDIA_UPDATED: "atmos://media-updated",
  AUDIO_FEATURES: "atmos://audio-features",
  PULSE_UPDATED: "atmos://pulse-updated",
  WINDOW_VISIBILITY: "atmos://window-visibility",
  LYRICS_UPDATED: "atmos://lyrics-updated",
} as const;

export function isDesktopRuntime(): boolean {
  return isTauri();
}

export async function getInitialSnapshot(): Promise<AppSnapshot> {
  if (!isDesktopRuntime()) {
    return createBrowserPreviewSnapshot();
  }
  return invoke<AppSnapshot>("get_app_snapshot");
}

export async function getLicenseState(): Promise<LicenseState> {
  if (!isDesktopRuntime()) {
    return {
      edition: "free",
      tier: null,
      status: "free",
      licenseKeyMasked: null,
      entitlements: [],
      activatedDevicesCount: 0,
      maxDevices: 0,
      currentDevice: {
        id: "preview",
        name: "Browser Preview",
        fingerprintShort: "preview",
        platform: "Windows",
        isCurrent: true,
        activatedAt: "",
      },
      devices: [],
      offlineGraceRemainingDays: null,
      lastValidatedAt: null,
      lastError: null,
    };
  }
  return invoke<LicenseState>("get_license_state");
}

export async function activatePeachLicense(licenseKey: string): Promise<LicenseState> {
  if (!isDesktopRuntime()) {
    throw new Error("License activation is available in the installed Windows desktop app.");
  }
  return invoke<LicenseState>("activate_peach_license", { licenseKey });
}

export async function deactivatePeachDevice(machineId?: string): Promise<LicenseState> {
  if (!isDesktopRuntime()) {
    return getLicenseState();
  }
  return invoke<LicenseState>("deactivate_peach_device", { machineId: machineId ?? null });
}

export async function revalidatePeachLicense(): Promise<LicenseState> {
  if (!isDesktopRuntime()) {
    return getLicenseState();
  }
  return invoke<LicenseState>("revalidate_peach_license");
}

export async function setActiveScene(sceneId: SceneId): Promise<SceneConfig> {
  if (!isDesktopRuntime()) {
    return updateBrowserScene({ activeSceneId: sceneId });
  }
  return invoke<SceneConfig>("set_active_scene", { sceneId });
}

export async function updateSceneConfig(patch: {
  intensity?: number;
  speed?: number;
  albumArtTint?: boolean;
  extractedPalette?: string[] | null;
}): Promise<SceneConfig> {
  if (!isDesktopRuntime()) {
    return updateBrowserScene(patch);
  }
  return invoke<SceneConfig>("update_scene_config", { patch });
}

export async function refreshMediaState(): Promise<MediaState> {
  if (!isDesktopRuntime()) {
    return browserUnsupportedMedia();
  }
  return invoke<MediaState>("refresh_media_state");
}

export async function selectMediaSession(sessionId: string): Promise<MediaState> {
  if (!isDesktopRuntime()) {
    return browserUnsupportedMedia();
  }
  return invoke<MediaState>("select_media_session", { sessionId });
}

export async function sendMediaCommand(action: MediaCommandAction): Promise<MediaState> {
  if (!isDesktopRuntime()) {
    return browserUnsupportedMedia();
  }
  return invoke<MediaState>("send_media_command", { action });
}

export async function setPulseEnabled(enabled: boolean): Promise<PulseState> {
  if (!isDesktopRuntime()) {
    return {
      status: "unavailable",
      config: {
        enabled: false,
        selectedDeviceId: null,
        sensitivity: 1.0,
        animationIntensity: 0.9,
        bassGain: 1.0,
        midGain: 1.0,
        highGain: 1.0,
      },
      activeDeviceName: null,
      message: "WASAPI loopback audio capture requires the native Windows Tauri desktop runtime.",
      devices: [],
    };
  }
  return invoke<PulseState>("set_pulse_enabled", { enabled });
}

export async function updatePulseConfig(patch: Partial<PulseConfig>): Promise<PulseState> {
  if (!isDesktopRuntime()) {
    return {
      status: "unavailable",
      config: {
        enabled: false,
        selectedDeviceId: patch.selectedDeviceId ?? null,
        sensitivity: patch.sensitivity ?? 1.0,
        animationIntensity: patch.animationIntensity ?? 0.9,
        bassGain: patch.bassGain ?? 1.0,
        midGain: patch.midGain ?? 1.0,
        highGain: patch.highGain ?? 1.0,
      },
      activeDeviceName: null,
      message: "WASAPI loopback audio capture requires the native Windows Tauri desktop runtime.",
      devices: [],
    };
  }
  return invoke<PulseState>("update_pulse_config", { patch });
}

export async function refreshAudioDevices(): Promise<PulseState> {
  if (!isDesktopRuntime()) {
    return {
      status: "unavailable",
      config: {
        enabled: false,
        selectedDeviceId: null,
        sensitivity: 1.0,
        animationIntensity: 0.9,
        bassGain: 1.0,
        midGain: 1.0,
        highGain: 1.0,
      },
      activeDeviceName: null,
      message: "Audio device enumeration requires the native Windows Tauri desktop runtime.",
      devices: [],
    };
  }
  return invoke<PulseState>("refresh_audio_devices");
}

export async function getSystemMetrics(): Promise<SystemMetrics | null> {
  if (!isDesktopRuntime()) return null;
  return invoke<SystemMetrics>("get_system_metrics");
}

export async function getSystemVolume(): Promise<SystemVolumeState> {
  if (!isDesktopRuntime()) {
    return { levelPercent: 50, muted: false, available: false };
  }
  return invoke<SystemVolumeState>("get_system_volume");
}

export async function setSystemVolume(
  levelPercent?: number,
  muted?: boolean,
): Promise<SystemVolumeState> {
  if (!isDesktopRuntime()) {
    return {
      levelPercent: typeof levelPercent === "number" ? levelPercent : 50,
      muted: typeof muted === "boolean" ? muted : false,
      available: false,
    };
  }
  return invoke<SystemVolumeState>("set_system_volume", {
    levelPercent: typeof levelPercent === "number" ? Math.max(0, Math.min(100, Math.round(levelPercent))) : null,
    muted: typeof muted === "boolean" ? muted : null,
  });
}

export async function saveWidgetConfig(widget: WidgetConfig): Promise<WidgetConfig[]> {
  if (!isDesktopRuntime()) {
    const snap = createBrowserPreviewSnapshot();
    const next = snap.widgets.map((w) => (w.id === widget.id ? widget : w));
    saveBrowserState({ widgets: next });
    return next;
  }
  return invoke<WidgetConfig[]>("save_widget_config", { widget });
}

export async function resetWidgetsLayout(): Promise<WidgetConfig[]> {
  if (!isDesktopRuntime()) {
    const defaults = defaultWidgets();
    saveBrowserState({ widgets: defaults });
    return defaults;
  }
  return invoke<WidgetConfig[]>("reset_widgets_layout");
}

export async function applyPersonalMode(modeId: PersonalModeId): Promise<AppSnapshot> {
  if (!isDesktopRuntime()) {
    const snap = createBrowserPreviewSnapshot();
    const mode = snap.modes.find((m) => m.id === modeId) ?? snap.modes[0]!;
    const nextWidgets = snap.widgets.map((w) => ({
      ...w,
      visible: mode.visibleWidgets.includes(w.kind),
    }));
    const nextSettings: AppSettings = {
      ...snap.settings,
      activeModeId: modeId,
      activeThemeId: mode.themeId,
    };
    const nextScene = {
      ...snap.scene,
      activeSceneId: mode.sceneId,
    };
    saveBrowserState({ settings: nextSettings, scene: nextScene, widgets: nextWidgets });
    return createBrowserPreviewSnapshot();
  }
  return invoke<AppSnapshot>("apply_personal_mode", { modeId });
}

export async function selectTheme(themeId: string): Promise<AppSnapshot> {
  if (!isDesktopRuntime()) {
    const snap = createBrowserPreviewSnapshot();
    saveBrowserState({ settings: { ...snap.settings, activeThemeId: themeId } });
    return createBrowserPreviewSnapshot();
  }
  return invoke<AppSnapshot>("select_theme", { themeId });
}

export async function importAtmosTheme(rawJson: string): Promise<AppSnapshot> {
  if (!isDesktopRuntime()) {
    throw new Error("Theme import persistence to SQLite requires the Atmos desktop runtime.");
  }
  return invoke<AppSnapshot>("import_atmos_theme", { rawJson });
}

export async function exportAtmosTheme(themeId: string): Promise<string> {
  if (!isDesktopRuntime()) {
    const snap = createBrowserPreviewSnapshot();
    const found = snap.themes.find((t) => t.theme.id === themeId)?.theme ?? snap.themes[0]!.theme;
    return JSON.stringify(found, null, 2);
  }
  return invoke<string>("export_atmos_theme", { themeId });
}

export async function exportAtmosThemeFile(themeId: string): Promise<string | null> {
  if (!isDesktopRuntime()) {
    return null;
  }
  return invoke<string>("export_atmos_theme_file", { themeId });
}

function targetFpsForProfile(profile: QualityProfile): TargetFps {
  switch (profile) {
    case "power-saver":
      return 30;
    case "balanced":
      return 60;
    case "high-performance":
    case "auto":
      return 144;
  }
}

export async function updateAppSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  if (!isDesktopRuntime()) {
    const snap = createBrowserPreviewSnapshot();
    const nextQuality = patch.qualityProfile ?? snap.settings.qualityProfile;
    const next: AppSettings = {
      ...snap.settings,
      ...patch,
      qualityProfile: nextQuality,
      targetFps: patch.targetFps ?? (patch.qualityProfile ? targetFpsForProfile(nextQuality) : snap.settings.targetFps),
      lyricsOnlineLookupUserSet: patch.lyricsOnlineLookup !== undefined
        ? true
        : (snap.settings.lyricsOnlineLookupUserSet ?? false),
    };
    saveBrowserState({ settings: next });
    return next;
  }
  return invoke<AppSettings>("update_app_settings", { patch });
}

export async function toggleCompanionWindow(visible?: boolean): Promise<boolean> {
  if (!isDesktopRuntime()) {
    const snap = createBrowserPreviewSnapshot();
    const next = visible ?? !snap.settings.companionVisible;
    saveBrowserState({ settings: { ...snap.settings, companionVisible: next } });
    return next;
  }
  return invoke<boolean>("toggle_companion_window", { visible: visible ?? null });
}

export async function toggleWallpaperWindow(enabled?: boolean): Promise<boolean> {
  if (!isDesktopRuntime()) {
    const snap = createBrowserPreviewSnapshot();
    const next = enabled ?? !snap.settings.desktopWallpaperEnabled;
    saveBrowserState({ settings: { ...snap.settings, desktopWallpaperEnabled: next } });
    return next;
  }
  return invoke<boolean>("toggle_wallpaper_window", { enabled: enabled ?? null });
}

export async function toggleLockscreenWindow(visible?: boolean): Promise<boolean> {
  if (!isDesktopRuntime()) {
    return visible ?? true;
  }
  return invoke<boolean>("toggle_lockscreen_window", { visible: visible ?? null });
}

export async function showMainWindow(): Promise<void> {
  if (!isDesktopRuntime()) return;
  await invoke("show_main_window_cmd");
}

export async function listMonitors(): Promise<MonitorInfo[]> {
  if (!isDesktopRuntime()) {
    return [{ index: 0, name: "Display 1 (1920×1080)", width: 1920, height: 1080, isPrimary: true }];
  }
  return invoke("list_monitors");
}

const BROWSER_LYRICS_KEY = "atmos.browser-lyrics.v1";

function readBrowserLyricsMap(): Record<string, TrackLyricsRecord> {
  try {
    const raw = localStorage.getItem(BROWSER_LYRICS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, TrackLyricsRecord>) : {};
  } catch {
    return {};
  }
}

function writeBrowserLyricsMap(map: Record<string, TrackLyricsRecord>): void {
  try {
    localStorage.setItem(BROWSER_LYRICS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage unavailability
  }
}

function browserTrackKey(title: string, artist: string): string {
  const clean = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  const a = clean(artist);
  const t = clean(title);
  return a ? `${a}::${t}` : t;
}

export async function getTrackLyrics(params: {
  title: string;
  artist: string;
  album?: string | null;
  durationSecs?: number | null;
  forceOnline?: boolean;
}): Promise<TrackLyricsLookupResult> {
  if (!isDesktopRuntime()) {
    const key = browserTrackKey(params.title, params.artist);
    const map = readBrowserLyricsMap();
    const hit = key ? map[key] ?? null : null;
    return {
      record: hit,
      message: hit ? null : "Requires Windows desktop app or manual .lrc import",
    };
  }
  return invoke<TrackLyricsLookupResult>("get_track_lyrics", {
    title: params.title,
    artist: params.artist,
    album: params.album ?? null,
    durationSecs: params.durationSecs ?? null,
    forceOnline: params.forceOnline ?? null,
  });
}

export async function saveTrackLyrics(params: {
  title: string;
  artist: string;
  rawLrc: string;
  offsetMs?: number;
}): Promise<TrackLyricsRecord> {
  if (!isDesktopRuntime()) {
    const key = browserTrackKey(params.title, params.artist);
    const record: TrackLyricsRecord = {
      trackKey: key,
      title: params.title,
      artist: params.artist,
      rawLrc: params.rawLrc,
      source: "manual",
      offsetMs: params.offsetMs ?? 0,
      updatedAt: "saved",
    };
    const map = readBrowserLyricsMap();
    map[key] = record;
    writeBrowserLyricsMap(map);
    return record;
  }
  return invoke<TrackLyricsRecord>("save_track_lyrics", {
    title: params.title,
    artist: params.artist,
    rawLrc: params.rawLrc,
    offsetMs: params.offsetMs ?? 0,
  });
}

export async function updateLyricsOffset(
  trackKey: string,
  offsetMs: number,
): Promise<TrackLyricsRecord | null> {
  if (!isDesktopRuntime()) {
    const map = readBrowserLyricsMap();
    const existing = map[trackKey];
    if (!existing) return null;
    const updated = { ...existing, offsetMs };
    map[trackKey] = updated;
    writeBrowserLyricsMap(map);
    return updated;
  }
  return invoke<TrackLyricsRecord | null>("update_lyrics_offset", { trackKey, offsetMs });
}

export async function deleteTrackLyrics(trackKey: string): Promise<void> {
  if (!isDesktopRuntime()) {
    const map = readBrowserLyricsMap();
    delete map[trackKey];
    writeBrowserLyricsMap(map);
    return;
  }
  await invoke("delete_track_lyrics", { trackKey });
}

export async function listSavedLyrics(): Promise<TrackLyricsRecord[]> {
  if (!isDesktopRuntime()) {
    return Object.values(readBrowserLyricsMap());
  }
  return invoke<TrackLyricsRecord[]>("list_saved_lyrics");
}

export async function subscribeAtmosEvents(handlers: {
  onSnapshot?: (snapshot: AppSnapshot) => void;
  onMedia?: (media: MediaState) => void;
  onAudio?: (features: AudioFeatures) => void;
  onPulse?: (pulse: PulseState) => void;
  onWindowVisibility?: (visibility: WindowVisibilityPayload) => void;
  onLyricsUpdated?: (trackKey: string) => void;
}): Promise<() => void> {
  if (!isDesktopRuntime()) {
    return () => {};
  }

  const unlisteners: UnlistenFn[] = [];
  if (handlers.onSnapshot) {
    unlisteners.push(
      await listen<AppSnapshot>(ATMOS_EVENTS.STATE_UPDATED, (e) => handlers.onSnapshot?.(e.payload)),
    );
  }
  if (handlers.onMedia) {
    unlisteners.push(
      await listen<MediaState>(ATMOS_EVENTS.MEDIA_UPDATED, (e) => handlers.onMedia?.(e.payload)),
    );
  }
  if (handlers.onAudio) {
    unlisteners.push(
      await listen<AudioFeatures>(ATMOS_EVENTS.AUDIO_FEATURES, (e) => handlers.onAudio?.(e.payload)),
    );
  }
  if (handlers.onPulse) {
    unlisteners.push(
      await listen<PulseState>(ATMOS_EVENTS.PULSE_UPDATED, (e) => handlers.onPulse?.(e.payload)),
    );
  }
  if (handlers.onWindowVisibility) {
    unlisteners.push(
      await listen<WindowVisibilityPayload>(ATMOS_EVENTS.WINDOW_VISIBILITY, (e) =>
        handlers.onWindowVisibility?.(e.payload),
      ),
    );
  }
  if (handlers.onLyricsUpdated) {
    unlisteners.push(
      await listen<string>(ATMOS_EVENTS.LYRICS_UPDATED, (e) => handlers.onLyricsUpdated?.(e.payload)),
    );
  }

  return () => {
    for (const unlisten of unlisteners) {
      unlisten();
    }
  };
}

// --- Browser-only preview state (strictly reports native integrations as unavailable) ---

const BROWSER_KEY = "atmos.browser-preview.v1";

interface BrowserStoredState {
  settings?: AppSettings;
  scene?: SceneConfig;
  widgets?: WidgetConfig[];
}

function readBrowserState(): BrowserStoredState {
  try {
    const raw = localStorage.getItem(BROWSER_KEY);
    return raw ? (JSON.parse(raw) as BrowserStoredState) : {};
  } catch {
    return {};
  }
}

function saveBrowserState(patch: BrowserStoredState): void {
  try {
    const current = readBrowserState();
    localStorage.setItem(BROWSER_KEY, JSON.stringify({ ...current, ...patch }));
  } catch {
    // Ignore storage unavailability in sandboxed contexts
  }
}

function updateBrowserScene(patch: Partial<SceneConfig>): SceneConfig {
  const current = createBrowserPreviewSnapshot().scene;
  const activeSceneId = patch.activeSceneId ?? current.activeSceneId;
  const recent = [activeSceneId, ...current.recentSceneIds.filter((id) => id !== activeSceneId)].slice(
    0,
    4,
  );
  const next: SceneConfig = {
    ...current,
    ...patch,
    activeSceneId,
    recentSceneIds: recent,
    albumArtTintUserSet:
      patch.albumArtTint !== undefined
        ? true
        : (current.albumArtTintUserSet ?? false),
  };
  saveBrowserState({ scene: next });
  return next;
}

function browserUnsupportedMedia(): MediaState {
  return {
    availability: "unsupported",
    statusMessage: "Requires Windows desktop app",
    activeSession: null,
    sessions: [],
    artworkDataUrl: null,
    positionSecs: null,
    durationSecs: null,
    playbackRate: null,
    capabilities: { canPlay: false, canPause: false, canNext: false, canPrevious: false },
  };
}

function defaultThemes(): AtmosTheme[] {
  return [
    {
      schemaVersion: 1,
      id: "atmos-obsidian",
      name: "Atmos Obsidian",
      author: "Project Atmos",
      version: "1.0.0",
      description: "Default obsidian palette with deep graphite surfaces and electric violet accents.",
      colors: {
        background: "#09090B",
        surface: "#121216",
        surfaceElevated: "#18181D",
        accent: "#7C5CFF",
        highlight: "#B8A9FF",
        textPrimary: "#F5F5F7",
        textSecondary: "#9A9AA6",
        border: "#26262E",
      },
      typography: { fontFamily: "inter", baseScale: 1.0 },
      motion: { animationIntensity: 0.85, glassOpacity: 0.72, blurRadius: 20 },
      defaultSceneId: "drift",
    },
    {
      schemaVersion: 1,
      id: "nordic-aurora",
      name: "Nordic Aurora",
      author: "Project Atmos",
      version: "1.0.0",
      description: "Midnight slate paired with cool iris violet and glacial mist highlights.",
      colors: {
        background: "#07090E",
        surface: "#0F131C",
        surfaceElevated: "#161C28",
        accent: "#6E7BFF",
        highlight: "#A5C4FF",
        textPrimary: "#F3F6FC",
        textSecondary: "#8F9BB0",
        border: "#232B3A",
      },
      typography: { fontFamily: "inter", baseScale: 1.0 },
      motion: { animationIntensity: 0.95, glassOpacity: 0.68, blurRadius: 24 },
      defaultSceneId: "aurora",
    },
    {
      schemaVersion: 1,
      id: "quiet-still",
      name: "Quiet Still",
      author: "Project Atmos",
      version: "1.0.0",
      description: "Restrained warm charcoal palette for minimal distraction.",
      colors: {
        background: "#0A0A0C",
        surface: "#131317",
        surfaceElevated: "#1A1A20",
        accent: "#8B6DFF",
        highlight: "#C7BAFF",
        textPrimary: "#EDEDEF",
        textSecondary: "#8C8C98",
        border: "#24242B",
      },
      typography: { fontFamily: "system-sans", baseScale: 1.0 },
      motion: { animationIntensity: 0.45, glassOpacity: 0.8, blurRadius: 16 },
      defaultSceneId: "still",
    },
  ];
}

function defaultWidgets(): WidgetConfig[] {
  return [
    {
      id: "w-now-playing",
      kind: "now-playing",
      title: "Now Playing",
      visible: false,
      x: 20,
      y: 20,
      width: 312,
      height: 124,
      opacity: 0.88,
      customText: null,
      useThemeAccent: true,
    },
    {
      id: "w-album-artwork",
      kind: "album-artwork",
      title: "Album Artwork",
      visible: false,
      x: 20,
      y: 158,
      width: 150,
      height: 150,
      opacity: 0.92,
      customText: null,
      useThemeAccent: true,
    },
    {
      id: "w-ambient-clock",
      kind: "ambient-clock",
      title: "Ambient Clock",
      visible: false,
      x: 348,
      y: 20,
      width: 312,
      height: 124,
      opacity: 0.86,
      customText: null,
      useThemeAccent: false,
    },
    {
      id: "w-focus-timer",
      kind: "focus-timer",
      title: "Focus Timer",
      visible: false,
      x: 184,
      y: 158,
      width: 148,
      height: 150,
      opacity: 0.88,
      customText: "25",
      useThemeAccent: true,
    },
    {
      id: "w-audio-waveform",
      kind: "audio-waveform",
      title: "Audio Waveform",
      visible: false,
      x: 348,
      y: 158,
      width: 312,
      height: 150,
      opacity: 0.88,
      customText: null,
      useThemeAccent: true,
    },
    {
      id: "w-scene-switcher",
      kind: "scene-switcher",
      title: "Scene Switcher",
      visible: false,
      x: 20,
      y: 322,
      width: 312,
      height: 112,
      opacity: 0.84,
      customText: null,
      useThemeAccent: true,
    },
    {
      id: "w-personal-quote",
      kind: "personal-quote",
      title: "Personal Quote",
      visible: false,
      x: 348,
      y: 322,
      width: 312,
      height: 112,
      opacity: 0.84,
      customText: "Quiet clarity beats constant noise.",
      useThemeAccent: false,
    },
    {
      id: "w-lyrics-sync",
      kind: "lyrics-sync",
      title: "Synced Lyrics",
      visible: false,
      x: 184,
      y: 322,
      width: 312,
      height: 124,
      opacity: 0.88,
      customText: null,
      useThemeAccent: true,
    },
    {
      id: "w-weather",
      kind: "weather",
      title: "Weather",
      visible: false,
      x: 684,
      y: 20,
      width: 240,
      height: 124,
      opacity: 0.88,
      customText: "Navi Mumbai",
      useThemeAccent: true,
    },
    {
      id: "w-calendar",
      kind: "calendar-agenda",
      title: "Calendar",
      visible: false,
      x: 684,
      y: 158,
      width: 260,
      height: 240,
      opacity: 0.88,
      customText: "month",
      useThemeAccent: true,
    },
    {
      id: "w-system-hud",
      kind: "system-hud",
      title: "System HUD",
      visible: false,
      x: 20,
      y: 460,
      width: 312,
      height: 124,
      opacity: 0.88,
      customText: "compact",
      useThemeAccent: true,
    },
    {
      id: "w-battery",
      kind: "battery",
      title: "Battery",
      visible: false,
      x: 348,
      y: 460,
      width: 220,
      height: 112,
      opacity: 0.88,
      customText: "compact",
      useThemeAccent: true,
    },
  ];
}

function createBrowserPreviewSnapshot(): AppSnapshot {
  const stored = readBrowserState();
  const themes = defaultThemes();

  const defaultSettings: AppSettings = {
    targetFps: 60,
    qualityProfile: "auto",
    reducedMotion: false,
    motionBlurEnabled: true,
    motionBlurIntensity: 0.65,
    wallpaperDepthEnabled: true,
    wallpaperAuraEnabled: true,
    wallpaperCinematicEnabled: false,
    wallpaperParticlesEnabled: false,
    wallpaperParticleStyle: "dust",
    adaptiveDesktopEnabled: true,
    desktopExperienceMode: "auto",
    wallpaperParallaxIntensity: 0.55,
    minimizeToTray: true,
    companionVisible: false,
    companionAlwaysOnTop: true,
    companionSkipTaskbar: true,
    companionTransparency: 0.82,
    activeModeId: "listening",
    activeThemeId: "atmos-obsidian",
    autoModeOnPlayback: false,
    lyricsOnlineLookup: true,
    lyricsOnlineLookupUserSet: false,
    lyricsMotionPreset: "fluid-focus",
    lyricsStarNodeSpacing: 1.0,
    lyricsScale: 1.0,
    lyricsPosX: 50,
    lyricsPosY: 50,
    lyricsAlignment: "center",
    desktopWallpaperEnabled: false,
    wallpaperShowLyrics: false,
    wallpaperShowWidgets: false,
    companionClickThrough: false,
    screenEdgeLight: "off",
    companionMiniDot: false,
    wallpaperMonitorIndex: null,
    wallpaperCoverStyle: "none",
    aliveMotionSource: "auto",
    aliveMotionIntensity: 0.75,
    aliveMotionSpeed: 0.85,
    aliveCustomVideoUrl: "",
    wallpaperMotionDirection: "auto",
    wallpaperAccentColor: "#8B5CF6",
    lyricsAccentColor: "#B8A9FF",
    appFontFamily: "sf-pro",
    autoEdgeLightOnPlayback: false,
    wallpaperShowcaseMode: "none",
    wallpaperYoutubeVideoUrl: "",
    launchOnStartup: false,
    wallpaperEditMode: false,
    dockEnabled: true,
    dockScale: 1.0,
    dockPosX: 50,
    dockPosY: 94,
    edgeLightDirection: "clockwise",
    edgeLightRgbColor: "#A855F7",
    desktopWallpaperImageUrl: "",
  };

  return {
    settings: {
      ...defaultSettings,
      ...stored.settings,
      lyricsOnlineLookupUserSet: stored.settings?.lyricsOnlineLookupUserSet ?? false,
      lyricsOnlineLookup: stored.settings?.lyricsOnlineLookupUserSet
        ? stored.settings.lyricsOnlineLookup
        : true,
    },
    scene: {
      activeSceneId: "drift",
      recentSceneIds: ["drift", "aurora", "still"],
      intensity: 0.82,
      speed: 1.0,
      albumArtTint: true,
      albumArtTintUserSet: false,
      extractedPalette: null,
      ...stored.scene,
      albumArtTintUserSet: stored.scene?.albumArtTintUserSet ?? false,
      albumArtTint: stored.scene?.albumArtTintUserSet
        ? stored.scene.albumArtTint
        : true,
      extractedPalette:
        stored.scene?.albumArtTint === false && !stored.scene?.albumArtTintUserSet
          ? null
          : stored.scene?.albumArtTintUserSet && stored.scene.albumArtTint === false
            ? null
            : (stored.scene?.extractedPalette ?? null),
    },
    pulse: {
      status: "unavailable",
      config: {
        enabled: false,
        selectedDeviceId: null,
        sensitivity: 1.0,
        animationIntensity: 0.9,
        bassGain: 1.0,
        midGain: 1.0,
        highGain: 1.0,
      },
      activeDeviceName: null,
      message: "Requires Windows desktop app",
      devices: [],
    },
    media: browserUnsupportedMedia(),
    widgets: stored.widgets ?? defaultWidgets(),
    themes: themes.map((theme) => ({ theme, isBuiltIn: true, importedAt: null })),
    modes: [
      {
        id: "listening",
        name: "Listening",
        description: "Highlights media artwork, audio reactivity, and warm atmospheric drift.",
        sceneId: "drift",
        themeId: "atmos-obsidian",
        pulseRecommended: true,
        visibleWidgets: ["now-playing", "audio-waveform", "scene-switcher"],
      },
      {
        id: "studying",
        name: "Studying",
        description: "Pairs Focus Timer and Ambient Clock with low-motion quiet horizons.",
        sceneId: "still",
        themeId: "quiet-still",
        pulseRecommended: false,
        visibleWidgets: ["ambient-clock", "focus-timer", "personal-quote"],
      },
      {
        id: "gaming",
        name: "Gaming",
        description: "High-contrast Pulse field and compact audio waveform telemetry.",
        sceneId: "pulse",
        themeId: "nordic-aurora",
        pulseRecommended: true,
        visibleWidgets: ["now-playing", "audio-waveform"],
      },
      {
        id: "working",
        name: "Working",
        description: "Distraction-free Focus canvas with minimal clock and session controls.",
        sceneId: "focus",
        themeId: "quiet-still",
        pulseRecommended: false,
        visibleWidgets: ["ambient-clock", "focus-timer", "now-playing"],
      },
      {
        id: "personal",
        name: "Personal",
        description: "Balanced Aurora waves with personal reflection note and ambient clock.",
        sceneId: "aurora",
        themeId: "atmos-obsidian",
        pulseRecommended: false,
        visibleWidgets: ["ambient-clock", "personal-quote", "scene-switcher", "now-playing"],
      },
    ],
    runtime: {
      isTauri: false,
      platform: "browser",
      mediaAdapterStatus: "Unavailable",
      audioAdapterStatus: "Unavailable",
      lyricsStatus: "Unavailable",
      appVersion: "1.1.0",
      distributionChannel: "direct",
    },
  };
}

export interface WallpaperInteractiveRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export async function setWallpaperInteractiveRects(
  rects: WallpaperInteractiveRect[],
): Promise<void> {
  if (!isDesktopRuntime()) return;
  await invoke("set_wallpaper_interactive_rects", { rects }).catch(() => {});
}

export interface CompanionScreenBounds {
  cx: number;
  cy: number;
  radius: number;
  visible: boolean;
}

export async function reportCompanionBounds(bounds: CompanionScreenBounds): Promise<void> {
  if (!isDesktopRuntime()) return;
  await invoke("report_companion_bounds", { bounds }).catch(() => {});
}

export async function openExternalUrl(rawUrl: string): Promise<void> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return;
  }

  const approvedHost = ["a5mos.vercel.app", "a5mosstdio.vercel.app"].includes(
    parsed.hostname.toLowerCase(),
  );
  if (
    parsed.protocol !== "https:" ||
    !approvedHost ||
    parsed.username.length > 0 ||
    parsed.password.length > 0
  ) {
    return;
  }

  const safeUrl = parsed.toString();
  if (isTauri()) {
    await invoke("open_external_url", { url: safeUrl });
    return;
  }

  if (typeof window !== "undefined") {
    window.open(safeUrl, "_blank", "noopener,noreferrer");
  }
}
