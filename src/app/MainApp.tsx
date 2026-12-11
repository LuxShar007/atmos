import { lazy, Suspense, useCallback, useEffect, useState, type CSSProperties } from "react";
import {
  Activity,
  BarChart3,
  AppWindow,
  Home,
  LayoutGrid,
  Minus,
  Monitor,
  Music2,
  Palette,
  Search,
  Settings,
  Sparkles,
  X,
} from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { listen } from "@tauri-apps/api/event";
import { AtmosIntroOverlay } from "@/components/AtmosIntroOverlay";
import { AtmosMark } from "@/components/AtmosMark";
import { UpdateModal } from "@/components/UpdateModal";
import { PeachUpgradeModal } from "@/components/PeachUpgradeModal";
import { PeachActivationCelebration } from "@/components/PeachActivationCelebration";
import { VolumeHud } from "@/components/VolumeHud";
import { MotionBlurFilters } from "@/components/MotionBlurFilters";
import { HomePage } from "@/features/home/HomePage";
import { SceneCanvas } from "@/features/scenes/SceneCanvas";
import { getSceneDescriptor } from "@/features/scenes/sceneCatalog";
import { useWindowSuspended } from "@/hooks/useHardwareCapabilities";
import { getEdition } from "@/lib/entitlements";
import { updaterService } from "@/services/updaterService";
import { useListeningTracker } from "@/lib/listeningIntelligence";
import { useSmartSessionsScheduler } from "@/lib/smartSessions";
import "@/styles/peach-motion.css";

const CommandPalette = lazy(async () => {
  const m = await import("@/components/CommandPalette");
  return { default: m.CommandPalette };
});

const AtmospherePage = lazy(async () => {
  const m = await import("@/features/atmosphere/AtmospherePage");
  return { default: m.AtmospherePage };
});
const ListeningInsightsPage = lazy(async () => {
  const module = await import("@/features/insights/ListeningInsightsPage");
  return { default: module.ListeningInsightsPage };
});
const PulsePage = lazy(async () => {
  const m = await import("@/features/pulse/PulsePage");
  return { default: m.PulsePage };
});
const LyricsPage = lazy(async () => {
  const m = await import("@/features/lyrics/LyricsPage");
  return { default: m.LyricsPage };
});
const WidgetsPage = lazy(async () => {
  const m = await import("@/features/widgets/WidgetsPage");
  return { default: m.WidgetsPage };
});
const StudioPage = lazy(async () => {
  const m = await import("@/features/studio/StudioPage");
  return { default: m.StudioPage };
});
const AtmosAIPage = lazy(async () => {
  const m = await import("@/features/ai/AtmosAIPage");
  return { default: m.AtmosAIPage };
});
const SettingsPage = lazy(async () => {
  const m = await import("@/features/settings/SettingsPage");
  return { default: m.SettingsPage };
});
import { useAtmosApp } from "@/hooks/useAtmosApp";
import { cn } from "@/lib/utils";
import { isDesktopRuntime } from "@/services/tauriBridge";
import type { AppNavTab, LicenseState } from "@/types/contracts";

function hexToRgbChannels(hex: string): string {
  const normalized = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) return "124, 92, 255";
  const value = Number.parseInt(normalized, 16);
  return `${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}`;
}

const NAV_ITEMS: ReadonlyArray<{
  id: AppNavTab;
  label: string;
  icon: typeof Home;
}> = [
  { id: "home", label: "Home", icon: Home },
  { id: "ai", label: "Atmos AI", icon: Sparkles },
  { id: "atmosphere", label: "Atmosphere", icon: Sparkles },
  { id: "pulse", label: "Pulse", icon: Activity },
  { id: "insights", label: "Insights", icon: BarChart3 },
  { id: "lyrics", label: "Lyrics", icon: Music2 },
  { id: "widgets", label: "Widgets", icon: LayoutGrid },
  { id: "studio", label: "Studio", icon: Palette },
  { id: "settings", label: "Settings", icon: Settings },
];

export function MainApp() {
  const [activeTab, setActiveTab] = useState<AppNavTab>("home");
  const [aiPageVisited, setAiPageVisited] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const navigateToTab = (tab: AppNavTab) => {
    if (tab === "ai") setAiPageVisited(true);
    setActiveTab(tab);
  };
  const [peachUpgradeOpen, setPeachUpgradeOpen] = useState(false);
  const [peachActivationLicense, setPeachActivationLicense] = useState<LicenseState | null>(null);
  const windowSuspended = useWindowSuspended();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => updaterService.startLifecycle(), []);

  useEffect(() => {
    if (!isDesktopRuntime()) return;
    let unlisten: (() => void) | undefined;
    let disposed = false;
    void listen("atmos://open-ai", () => {
      setAiPageVisited(true);
      setActiveTab("ai");
    }).then((stop) => {
      if (disposed) stop(); else unlisten = stop;
    }).catch(() => {
      // The native event bridge can be unavailable during desktop startup or preview.
    });
    return () => { disposed = true; unlisten?.(); };
  }, []);
  const {
    snapshot,
    loading,
    error,
    setScene,
    updateSceneOptions,
    refreshMedia,
    refreshLicense,
    selectSession,
    controlMedia,
    togglePulse,
    updatePulse,
    refreshDevices,
    saveWidget,
    resetWidgets,
    selectMode,
    chooseTheme,
    importTheme,
    exportTheme,
    exportThemeFile,
    updateSettings,
    toggleCompanion,
    toggleWallpaper,
    toggleLockscreen,
    clearError,
  } = useAtmosApp();

  const handlePeachActivated = useCallback((license: LicenseState) => {
    setPeachActivationLicense(license);
    setPeachUpgradeOpen(false);
    void refreshLicense();
  }, [refreshLicense]);
  const dismissPeachCelebration = useCallback(() => setPeachActivationLicense(null), []);

  useListeningTracker(snapshot?.media);
  useSmartSessionsScheduler(snapshot, setScene, updateSceneOptions);

  useEffect(() => {
    document.body.classList.remove("atmos-companion-body");
    document.body.classList.add("atmos-main-body");
  }, []);

  if (loading || !snapshot) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[var(--atmos-bg)]">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-white/10 border-t-[var(--atmos-accent)]" />
      </div>
    );
  }

  const reducedMotion = snapshot.settings.reducedMotion;
  const isPeachEdition = getEdition(snapshot) === "peach";
  const peachMotionBlur = isPeachEdition && snapshot.settings.motionBlurEnabled && !reducedMotion && snapshot.settings.qualityProfile !== "power-saver";
  const activeScenePalette = getSceneDescriptor(snapshot.scene.activeSceneId).palette;
  const activeTheme =
    snapshot.themes.find((entry) => entry.theme.id === snapshot.settings.activeThemeId)?.theme ??
    snapshot.themes[0]?.theme;
  const albumPaletteActive = Boolean(
    snapshot.scene.albumArtTint && snapshot.scene.extractedPalette?.length,
  );
  const appAccent = albumPaletteActive
    ? snapshot.scene.extractedPalette?.[0] ?? activeTheme?.colors.accent ?? activeScenePalette[1]
    : activeTheme?.colors.accent ?? activeScenePalette[1];
  const appHighlight = albumPaletteActive
    ? snapshot.scene.extractedPalette?.[1] ?? activeTheme?.colors.highlight ?? activeScenePalette[2]
    : activeTheme?.colors.highlight ?? activeScenePalette[2];
  const appAccentStyle = {
    "--atmos-accent": appAccent,
    "--atmos-highlight": appHighlight,
    "--atmos-accent-rgb": hexToRgbChannels(appAccent),
    "--atmos-highlight-rgb": hexToRgbChannels(appHighlight),
  } as CSSProperties;

  const handleTitleBarDrag = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button")) return;
    if (!isDesktopRuntime()) return;
    void getCurrentWindow().startDragging();
  };

  return (
    <MotionConfig
      reducedMotion={reducedMotion ? "always" : "user"}
      transition={{ duration: isPeachEdition ? 0.34 : 0.28, ease: [0.22, 1, 0.36, 1] }}
    >
    <MotionBlurFilters intensity={snapshot.settings.motionBlurIntensity} />
    <div
      className="atmos-app-shell relative flex h-screen w-screen flex-col overflow-hidden bg-[var(--atmos-bg)] text-[var(--atmos-text-primary)]"
      data-edition={isPeachEdition ? "peach" : "free"}
      style={appAccentStyle}
    >
      <AtmosIntroOverlay reducedMotion={reducedMotion} />
      <UpdateModal />
      <PeachUpgradeModal
        open={peachUpgradeOpen}
        feature="Advanced Audio Visualizer"
        onClose={() => setPeachUpgradeOpen(false)}
        onActivated={handlePeachActivated}
      />
      <PeachActivationCelebration
        license={peachActivationLicense}
        reducedMotion={reducedMotion}
        onComplete={dismissPeachCelebration}
      />
      <VolumeHud
        enabled={(snapshot.settings.volumeHudEnabled ?? true) && !snapshot.settings.desktopWallpaperEnabled}
        reducedMotion={reducedMotion}
        suspended={windowSuspended}
        accentHex={appAccent}
        highlightHex={appHighlight}
      />
      <Suspense fallback={null}>
        <CommandPalette
          open={commandOpen}
          onClose={() => setCommandOpen(false)}
          snapshot={snapshot}
          onNavigate={navigateToTab}
          onSelectScene={(id) => void setScene(id)}
          onSelectTheme={(id) => void chooseTheme(id)}
          onUpdateSettings={(patch) => void updateSettings(patch)}
          onToggleWallpaper={() => void toggleWallpaper()}
          onToggleCompanion={() => void toggleCompanion()}
          onToggleLockscreen={() => void toggleLockscreen(true)}
        />
      </Suspense>

      {/* Live atmospheric ambient layer without expensive full-screen double backdrop-blur */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <SceneCanvas
          sceneId={snapshot.scene.activeSceneId}
          intensity={snapshot.scene.intensity * 0.72}
          speed={snapshot.scene.speed ?? 1.0}
          qualityProfile={
            snapshot.settings.qualityProfile === "high-performance" ? "balanced" : "power-saver"
          }
          reducedMotion={reducedMotion}
          accentHex={activeScenePalette[1]}
          highlightHex={activeScenePalette[2]}
          paletteOverride={
            snapshot.scene.albumArtTint ? snapshot.scene.extractedPalette : null
          }
          pulseActive={snapshot.pulse.status === "active"}
          suspended={windowSuspended || activeTab === "home"}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 28% 12%, color-mix(in srgb, var(--atmos-surface) 38%, transparent), color-mix(in srgb, var(--atmos-bg) 78%, transparent) 72%)",
          }}
        />
      </div>

      {isPeachEdition && !reducedMotion && (
        <div className="atmos-peach-motion-field" aria-hidden="true">
          <div className="atmos-peach-motion-halo" />
          <div className="atmos-peach-motion-ring" />
          <div className="atmos-peach-motion-orb" />
        </div>
      )}

      {/* Unified Glass Window Titlebar */}
      <header
        onMouseDown={handleTitleBarDrag}
        className="relative z-20 flex h-9 shrink-0 items-center justify-between border-b border-white/[0.08] px-4 select-none"
        style={{
          background: "color-mix(in srgb, var(--atmos-surface) calc(var(--atmos-glass-opacity) * 82%), transparent)",
          backdropFilter: "blur(10px) saturate(135%)",
          WebkitBackdropFilter: "blur(10px) saturate(135%)",
        }}
      >
        <div className="flex items-center gap-2">
          <AtmosMark className="h-3.5 w-3.5 shrink-0" />
          <span className="text-[12px] font-medium tracking-tight text-white/85">Atmos</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Quick command assistant"
            onClick={() => setCommandOpen(true)}
            className="mr-1.5 flex h-6 cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2 text-[11px] text-white/65 transition-colors hover:border-white/20 hover:text-white"
          >
            <Search className="h-3 w-3" />
            <span>Ctrl+K</span>
          </button>
          <button
            type="button"
            aria-label="Minimize window"
            onClick={() => isDesktopRuntime() && void getCurrentWindow().minimize()}
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-white/65 transition-colors hover:bg-white/[0.08] hover:text-white"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Close window"
            onClick={() => isDesktopRuntime() && void getCurrentWindow().close()}
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-white/65 transition-colors hover:bg-red-500/25 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      <div className="relative z-10 flex min-h-0 flex-1 overflow-hidden">
      {/* Navigation Sidebar (Compact Icon Rail on square 680x660 window, expands on wide screens) */}
      <motion.aside
        initial={reducedMotion ? false : { opacity: 0, x: -12 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: reducedMotion ? 0 : 0.35, ease: [0.22, 1, 0.36, 1] }}
        className={`atmos-glass-sidebar relative z-10 flex w-16 lg:w-52 shrink-0 flex-col justify-between px-2 py-4 lg:px-3.5 lg:py-5 ${snapshot.settings.motionBlurEnabled && !reducedMotion ? "atmos-motion-blur-ui-entry" : ""}`}
      >
        <div className="space-y-5">
          <div className="flex items-center justify-center lg:justify-between gap-2 lg:px-2">
            <div className="flex items-center gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#111116]">
                <AtmosMark className="h-4 w-4 shrink-0" />
              </div>
              <span className="hidden lg:inline text-[15px] font-semibold tracking-tight text-white">Atmos</span>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab("settings")}
              title={
                getEdition(snapshot) === "peach"
                  ? `Atmos Peach Active · v${snapshot.runtime.appVersion}`
                  : `Atmos Free · v${snapshot.runtime.appVersion}`
              }
              className={cn(
                "hidden lg:inline-flex cursor-pointer rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide border transition-colors",
                getEdition(snapshot) === "peach"
                  ? "border-[#F2A1C6]/35 bg-[#F2A1C6]/[0.12] text-[#F4B7D0] hover:bg-[#F2A1C6]/[0.20]"
                  : "border-white/12 bg-white/[0.05] text-[var(--atmos-text-secondary)] hover:text-white",
              )}
            >
              {getEdition(snapshot) === "peach"
                ? `Peach · ${snapshot.runtime.appVersion}`
                : snapshot.runtime.appVersion}
            </button>
          </div>

          <nav aria-label="Primary" className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-label={item.label}
                  title={item.label}
                  onClick={() => navigateToTab(item.id)}
                  className={cn(
                    "atmos-accent-ring relative flex w-full cursor-pointer items-center justify-center lg:justify-start gap-3 rounded-xl px-2.5 py-2.5 lg:px-3 lg:py-2 text-[13px] font-medium transition-colors",
                    isActive
                      ? "text-white"
                      : "text-[var(--atmos-text-secondary)] hover:bg-white/[0.03] hover:text-white",
                  )}
                >
                  {isActive && (
                    <motion.span
                      layoutId={reducedMotion ? undefined : "atmos-nav-active"}
                      transition={{ duration: reducedMotion ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
                      className="absolute inset-0 rounded-xl border border-[rgba(var(--atmos-accent-rgb),0.38)] bg-[rgba(var(--atmos-accent-rgb),0.15)]"
                    />
                  )}
                  <Icon
                    className={cn(
                      "relative z-10 h-4 w-4 shrink-0",
                      isActive ? "text-[var(--atmos-highlight)]" : "text-current",
                    )}
                  />
                  <span className="relative z-10 hidden lg:inline">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Desktop Wallpaper & Companion Overlay Shortcuts */}
        <div className="space-y-1.5 lg:space-y-2">
          <div className="hidden lg:grid grid-cols-2 gap-1 rounded-xl border border-[var(--atmos-border-subtle)] bg-white/[0.02] p-1">
            <button
              type="button"
              onClick={() => void updateSettings({ desktopExperienceMode: "wall" })}
              className={cn(
                "cursor-pointer rounded-lg py-1 text-[11px] font-medium transition-colors",
                snapshot.settings.desktopExperienceMode !== "desktop"
                  ? "bg-[rgba(var(--atmos-accent-rgb),0.22)] text-white"
                  : "text-[var(--atmos-text-secondary)] hover:text-white",
              )}
            >
              Wall
            </button>
            <button
              type="button"
              onClick={() => void updateSettings({ desktopExperienceMode: "desktop" })}
              className={cn(
                "cursor-pointer rounded-lg py-1 text-[11px] font-medium transition-colors",
                snapshot.settings.desktopExperienceMode === "desktop"
                  ? "bg-[rgba(var(--atmos-accent-rgb),0.22)] text-white"
                  : "text-[var(--atmos-text-secondary)] hover:text-white",
              )}
            >
              Desktop
            </button>
          </div>
          <button
            type="button"
            title="Home Display"
            aria-label="Home Display"
            onClick={() => void toggleWallpaper()}
            className="atmos-accent-ring flex w-full cursor-pointer items-center justify-center lg:justify-between rounded-xl border border-[var(--atmos-border-subtle)] bg-white/[0.025] px-2 lg:px-3 py-2.5 text-left transition-colors hover:border-[rgba(var(--atmos-accent-rgb),0.45)]"
          >
            <div className="flex items-center gap-2.5">
              <Monitor className="h-4 w-4 shrink-0 text-[var(--atmos-highlight)]" />
              <span className="hidden lg:inline text-[12px] font-medium text-[var(--atmos-text-primary)]">
                Home Display
              </span>
            </div>
            <span
              className={cn(
                "hidden lg:inline h-2 w-2 rounded-full",
                snapshot.settings.desktopWallpaperEnabled ? "bg-emerald-400" : "bg-white/20",
              )}
            />
          </button>

          <button
            type="button"
            title="Atmos Orb"
            aria-label="Atmos Orb"
            onClick={() => void toggleCompanion()}
            className="atmos-accent-ring flex w-full cursor-pointer items-center justify-center lg:justify-between rounded-xl border border-[var(--atmos-border-subtle)] bg-white/[0.025] px-2 lg:px-3 py-2.5 text-left transition-colors hover:border-[rgba(var(--atmos-accent-rgb),0.45)]"
          >
            <div className="flex items-center gap-2.5">
              <AppWindow className="h-4 w-4 shrink-0 text-[var(--atmos-highlight)]" />
              <span className="hidden lg:inline text-[12px] font-medium text-[var(--atmos-text-primary)]">
                Atmos Orb
              </span>
            </div>
            <span
              className={cn(
                "hidden lg:inline h-2 w-2 rounded-full",
                snapshot.settings.companionVisible ? "bg-emerald-400" : "bg-white/20",
              )}
            />
          </button>
        </div>
      </motion.aside>

      {/* Main Content */}
      <main className="relative z-10 flex-1 overflow-y-auto px-4 py-4 lg:px-7 lg:py-6">
        {error && (
          <div className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-[12px] text-amber-200">
            <span>{error}</span>
            <button
              type="button"
              aria-label="Dismiss error"
              onClick={clearError}
              className="cursor-pointer rounded p-0.5 hover:bg-white/10"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <Suspense fallback={null}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activeTab}
            initial={
              reducedMotion
                ? false
                : isPeachEdition
                  ? { opacity: 0, y: 18, scale: 0.985, filter: peachMotionBlur ? "blur(10px)" : "blur(0px)" }
                  : { opacity: 0, y: 8, scale: 0.995 }
            }
            animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
            exit={
              reducedMotion
                ? undefined
                : isPeachEdition
                  ? { opacity: 0, y: -10, scale: 0.99, filter: peachMotionBlur ? "blur(8px)" : "blur(0px)" }
                  : { opacity: 0, y: -5, scale: 0.995 }
            }
            transition={
              reducedMotion
                ? { duration: 0 }
                : isPeachEdition
                  ? { duration: 0.42, ease: [0.22, 1, 0.36, 1] }
                  : { type: "spring", stiffness: 390, damping: 32, mass: 0.82 }
            }
          >
            {activeTab === "home" && (
              <HomePage
                snapshot={snapshot}
                onNavigate={navigateToTab}
                onSelectScene={(id) => void setScene(id)}
                onSelectMode={(modeId) => void selectMode(modeId)}
                onControlMedia={(action) => void controlMedia(action)}
                onTogglePulse={(enabled) => void togglePulse(enabled)}
                onToggleCompanion={() => void toggleCompanion()}
                onToggleWallpaper={() => void toggleWallpaper()}
                onToggleLockscreen={() => void toggleLockscreen(true)}
              />
            )}
            {activeTab === "atmosphere" && (
              <AtmospherePage
                snapshot={snapshot}
                onSelectScene={(id) => void setScene(id)}
                onUpdateSceneOptions={(patch) => void updateSceneOptions(patch)}
                onControlMedia={(action) => void controlMedia(action)}
                onTogglePulse={(enabled) => void togglePulse(enabled)}
              />
            )}
            {activeTab === "insights" && (
              <ListeningInsightsPage media={snapshot.media} />
            )}
            {activeTab === "pulse" && (
              <PulsePage
                snapshot={snapshot}
                onTogglePulse={togglePulse}
                onUpdatePulse={updatePulse}
                onRefreshDevices={refreshDevices}
                onRequestPeachUpgrade={() => setPeachUpgradeOpen(true)}
              />
            )}
            {activeTab === "lyrics" && (
              <LyricsPage
                snapshot={snapshot}
                onUpdateSettings={updateSettings}
                onControlMedia={controlMedia}
                onSaveWidget={saveWidget}
                onSelectScene={(id) => void setScene(id)}
              />
            )}
            {activeTab === "widgets" && (
              <WidgetsPage
                widgets={snapshot.widgets}
                settings={snapshot.settings}
                media={snapshot.media}
                pulse={snapshot.pulse}
                activeSceneId={snapshot.scene.activeSceneId}
                onSaveWidget={saveWidget}
                onResetWidgets={resetWidgets}
                onSelectScene={(id) => void setScene(id)}
                onControlMedia={(action) => void controlMedia(action)}
                onToggleCompanion={toggleCompanion}
                onToggleWallpaper={toggleWallpaper}
                onToggleLockscreen={() => toggleLockscreen(true)}
                onUpdateSettings={updateSettings}
              />
            )}
            {activeTab === "studio" && (
              <StudioPage
                snapshot={snapshot}
                onSelectMode={selectMode}
                onSelectTheme={chooseTheme}
                onImportTheme={importTheme}
                onExportTheme={exportTheme}
                onExportThemeFile={exportThemeFile}
                onUpdateSceneOptions={updateSceneOptions}
                onUpdateSettings={updateSettings}
                onSelectScene={(id) => void setScene(id)}
              />
            )}
            {activeTab === "settings" && (
              <SettingsPage
                snapshot={snapshot}
                onUpdateSettings={updateSettings}
                onSelectTheme={chooseTheme}
                onRefreshMedia={refreshMedia}
                onSelectSession={selectSession}
                onControlMedia={controlMedia}
                onPeachActivated={handlePeachActivated}
              />
            )}
          </motion.div>
        </AnimatePresence>
          {aiPageVisited && (
            <div hidden={activeTab !== "ai"} aria-hidden={activeTab !== "ai"} className="min-h-full">
              <AtmosAIPage
                active={activeTab === "ai"}
                reducedMotion={reducedMotion}
                snapshot={snapshot}
                onSelectScene={(id) => void setScene(id)}
                onUpdateSceneOptions={updateSceneOptions}
                onToggleWallpaper={toggleWallpaper}
                onSelectTheme={chooseTheme}
                onSelectMode={selectMode}
                onControlMedia={controlMedia}
                onUpdateSettings={updateSettings}
              />
            </div>
          )}
        </Suspense>
      </main>
      </div>
    </div>
    </MotionConfig>
  );
}
