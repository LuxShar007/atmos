import { useEffect, useState } from "react";
import {
  Activity,
  AppWindow,
  ArrowRight,
  Disc3,
  LayoutGrid,
  Lock,
  Monitor,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Sparkles,
} from "lucide-react";
import { GlassSurface } from "@/components/GlassSurface";
import { SectionHeader } from "@/components/SectionHeader";
import { SceneCanvas } from "@/features/scenes/SceneCanvas";
import { getSceneDescriptor, SCENE_CATALOG } from "@/features/scenes/sceneCatalog";
import { formatDurationSeconds, formatFriendlyAppName } from "@/lib/formatters";
import type {
  AppNavTab,
  AppSnapshot,
  MediaCommandAction,
  PersonalModeId,
  SceneId,
} from "@/types/contracts";

interface HomePageProps {
  snapshot: AppSnapshot;
  onNavigate: (tab: AppNavTab) => void;
  onSelectScene: (sceneId: SceneId) => void;
  onSelectMode: (modeId: PersonalModeId) => void;
  onControlMedia: (action: MediaCommandAction) => void;
  onTogglePulse: (enabled: boolean) => void;
  onToggleCompanion: () => void;
  onToggleWallpaper: () => void;
  onToggleLockscreen: () => void;
}

export function HomePage({
  snapshot,
  onNavigate,
  onSelectScene,
  onSelectMode,
  onControlMedia,
  onTogglePulse,
  onToggleCompanion,
  onToggleWallpaper,
  onToggleLockscreen,
}: HomePageProps) {
  const activeScene = getSceneDescriptor(snapshot.scene.activeSceneId);
  const activeTheme = snapshot.themes.find(
    (t) => t.theme.id === snapshot.settings.activeThemeId,
  )?.theme;
  const session = snapshot.media.activeSession;
  const isPlaying = session?.playbackStatus === "playing";
  const visibleWidgetCount = snapshot.widgets.filter((w) => w.visible).length;

  // Interpolate timeline progress cleanly per second while media is playing
  const basePosition = snapshot.media.positionSecs ?? 0;
  const duration = snapshot.media.durationSecs ?? 0;
  const [tickDelta, setTickDelta] = useState(0);

  useEffect(() => {
    const resetTimer = window.setTimeout(() => setTickDelta(0), 0);
    if (!isPlaying) {
      return () => window.clearTimeout(resetTimer);
    }
    const id = window.setInterval(() => {
      setTickDelta((prev) => prev + 1);
    }, 1000);
    return () => {
      window.clearTimeout(resetTimer);
      window.clearInterval(id);
    };
  }, [isPlaying, basePosition, session?.sessionId]);

  const livePosition = duration > 0 ? Math.min(duration, basePosition + tickDelta) : null;
  const progressPct =
    duration > 0 && livePosition !== null ? Math.min(100, Math.max(0, (livePosition / duration) * 100)) : 0;

  return (
    <div className="space-y-6">
      {/* Active Scene Canvas */}
      <GlassSurface className="relative overflow-hidden p-0">
        <div className="relative h-64 w-full">
          <SceneCanvas
            sceneId={snapshot.scene.activeSceneId}
            intensity={snapshot.scene.intensity}
            speed={snapshot.scene.speed ?? 1.0}
            qualityProfile={snapshot.settings.qualityProfile}
            reducedMotion={snapshot.settings.reducedMotion}
            accentHex={activeTheme?.colors.accent}
            highlightHex={activeTheme?.colors.highlight}
            paletteOverride={
              snapshot.scene.albumArtTint ? snapshot.scene.extractedPalette : null
            }
            pulseActive={snapshot.pulse.status === "active"}
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#09090B]/90 via-[#09090B]/15 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 p-6">
            <h1 className="text-[26px] leading-tight font-semibold tracking-[-0.02em] text-white">
              {activeScene.name}
            </h1>
            <button
              type="button"
              onClick={() => onNavigate("atmosphere")}
              className="pointer-events-auto inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/15 bg-black/45 px-4 py-2 text-[12px] font-medium text-white backdrop-blur-md transition-colors hover:border-[rgba(var(--atmos-accent-rgb),0.7)] hover:bg-black/65"
            >
              <Sparkles className="h-4 w-4" />
              Atmosphere
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </GlassSurface>

      {/* Now Playing & Quick Controls */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <GlassSurface className="lg:col-span-7 flex flex-col justify-between p-5">
          <SectionHeader title="Now Playing" />

          <div className="mt-4 flex-1">
            {session ? (
              <div className="space-y-3">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                  {snapshot.media.artworkDataUrl ? (
                    <img
                      src={snapshot.media.artworkDataUrl}
                      alt={session.album || session.title}
                      className="h-24 w-24 shrink-0 rounded-2xl border border-white/10 object-cover shadow-lg"
                    />
                  ) : (
                    <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl border border-[var(--atmos-border-subtle)] bg-white/[0.04] text-[var(--atmos-highlight)]">
                      <Disc3 className="h-8 w-8" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-medium text-[var(--atmos-highlight)]">
                      {formatFriendlyAppName(session.appId)}
                    </div>
                    <div className="mt-0.5 truncate text-[17px] font-semibold text-[var(--atmos-text-primary)]">
                      {session.title || "Untitled"}
                    </div>
                    {(session.artist || session.album) && (
                      <div className="truncate text-[13px] text-[var(--atmos-text-secondary)]">
                        {[session.artist, session.album].filter(Boolean).join(" · ")}
                      </div>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {snapshot.media.capabilities.canPrevious && (
                        <button
                          type="button"
                          aria-label="Previous track"
                          onClick={() => onControlMedia("previous")}
                          className="cursor-pointer rounded-xl border border-[var(--atmos-border-subtle)] bg-white/[0.04] p-2 text-[var(--atmos-text-secondary)] hover:text-white"
                        >
                          <SkipBack className="h-4 w-4" />
                        </button>
                      )}
                      {(isPlaying
                        ? snapshot.media.capabilities.canPause
                        : snapshot.media.capabilities.canPlay) && (
                        <button
                          type="button"
                          aria-label={isPlaying ? "Pause playback" : "Resume playback"}
                          onClick={() => onControlMedia(isPlaying ? "pause" : "play")}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--atmos-accent)] px-3.5 py-2 text-[12px] font-medium text-white transition-opacity hover:opacity-90"
                        >
                          {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                          {isPlaying ? "Pause" : "Play"}
                        </button>
                      )}
                      {snapshot.media.capabilities.canNext && (
                        <button
                          type="button"
                          aria-label="Next track"
                          onClick={() => onControlMedia("next")}
                          className="cursor-pointer rounded-xl border border-[var(--atmos-border-subtle)] bg-white/[0.04] p-2 text-[var(--atmos-text-secondary)] hover:text-white"
                        >
                          <SkipForward className="h-4 w-4" />
                        </button>
                      )}
                      {snapshot.media.durationSecs !== null && (
                        <span className="ml-auto font-mono text-[12px] tabular-nums text-[var(--atmos-text-secondary)]">
                          {formatDurationSeconds(livePosition)} /{" "}
                          {formatDurationSeconds(snapshot.media.durationSecs)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {snapshot.media.durationSecs !== null && snapshot.media.durationSecs > 0 && (
                  <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.08]">
                    <div
                      style={{ width: `${progressPct}%` }}
                      className="h-full rounded-full bg-gradient-to-r from-[var(--atmos-accent)] to-[var(--atmos-highlight)] transition-[width] duration-300"
                    />
                  </div>
                )}
              </div>
            ) : (
              <div className="flex h-full min-h-[112px] items-center gap-3.5 rounded-xl border border-[var(--atmos-border-subtle)] bg-black/25 px-4 py-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/[0.05] text-[var(--atmos-text-muted)]">
                  <Disc3 className="h-5 w-5" />
                </div>
                <div className="text-[13px] text-[var(--atmos-text-secondary)]">
                  {snapshot.media.statusMessage ?? "No media playing"}
                </div>
              </div>
            )}
          </div>
        </GlassSurface>

        <GlassSurface className="lg:col-span-5 flex flex-col justify-between p-5">
          <SectionHeader title="Quick Controls" />

          <div className="mt-4 grid grid-cols-1 gap-2.5">
            <div className="flex items-center gap-2 rounded-xl border border-[var(--atmos-border-subtle)] bg-white/[0.03] px-3.5 py-2.5 transition-colors hover:border-[rgba(var(--atmos-accent-rgb),0.4)]">
              <button
                type="button"
                onClick={() => onNavigate("pulse")}
                className="flex flex-1 cursor-pointer items-center gap-3 text-left"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[rgba(var(--atmos-accent-rgb),0.18)] text-[var(--atmos-highlight)]">
                  <Activity className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-[13px] font-medium text-[var(--atmos-text-primary)]">
                    Pulse
                  </div>
                  <div className="text-[11px] text-[var(--atmos-text-secondary)]">
                    {snapshot.pulse.status === "active"
                      ? snapshot.pulse.activeDeviceName ?? "Active"
                      : snapshot.pulse.status === "starting"
                        ? "Starting"
                        : snapshot.pulse.status === "disabled"
                          ? "Off"
                          : "Unavailable"}
                  </div>
                </div>
              </button>
              <button
                type="button"
                aria-label="Toggle Pulse audio capture"
                disabled={!snapshot.runtime.isTauri}
                onClick={() => onTogglePulse(!snapshot.pulse.config.enabled)}
                className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors disabled:opacity-40 ${
                  snapshot.pulse.config.enabled
                    ? "border-[rgba(var(--atmos-accent-rgb),0.6)] bg-[rgba(var(--atmos-accent-rgb),0.25)] text-white"
                    : "border-white/10 bg-white/[0.04] text-[var(--atmos-text-secondary)] hover:text-white"
                }`}
              >
                {snapshot.pulse.config.enabled ? "On" : "Off"}
              </button>
            </div>

            <button
              type="button"
              onClick={() => onNavigate("widgets")}
              className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--atmos-border-subtle)] bg-white/[0.03] px-3.5 py-3 text-left transition-colors hover:border-[rgba(var(--atmos-accent-rgb),0.45)] hover:bg-white/[0.05]"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.07] text-[var(--atmos-text-primary)]">
                  <LayoutGrid className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-[13px] font-medium text-[var(--atmos-text-primary)]">
                    Widgets
                  </div>
                  <div className="text-[11px] text-[var(--atmos-text-secondary)]">
                    {visibleWidgetCount} active
                  </div>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-[var(--atmos-text-muted)]" />
            </button>

            <button
              type="button"
              onClick={onToggleCompanion}
              className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--atmos-border-subtle)] bg-white/[0.03] px-3.5 py-3 text-left transition-colors hover:border-[rgba(var(--atmos-accent-rgb),0.45)] hover:bg-white/[0.05]"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.07] text-[var(--atmos-highlight)]">
                  <AppWindow className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-[13px] font-medium text-[var(--atmos-text-primary)]">
                    Atmos Orb
                  </div>
                  <div className="text-[11px] text-[var(--atmos-text-secondary)]">
                    {snapshot.settings.companionVisible ? "Top-center crystal orb" : "Hidden"}
                  </div>
                </div>
              </div>
              <span
                className={`h-2 w-2 rounded-full ${
                  snapshot.settings.companionVisible ? "bg-emerald-400" : "bg-white/20"
                }`}
              />
            </button>

            <button
              type="button"
              onClick={onToggleWallpaper}
              className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--atmos-border-subtle)] bg-white/[0.03] px-3.5 py-3 text-left transition-colors hover:border-[rgba(var(--atmos-accent-rgb),0.45)] hover:bg-white/[0.05]"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.07] text-[var(--atmos-highlight)]">
                  <Monitor className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-[13px] font-medium text-[var(--atmos-text-primary)]">
                    Home Screen Display
                  </div>
                  <div className="text-[11px] text-[var(--atmos-text-secondary)]">
                    {snapshot.settings.desktopWallpaperEnabled ? "Active on desktop" : "Off"}
                  </div>
                </div>
              </div>
              <span
                className={`h-2 w-2 rounded-full ${
                  snapshot.settings.desktopWallpaperEnabled ? "bg-emerald-400" : "bg-white/20"
                }`}
              />
            </button>

            <button
              type="button"
              onClick={onToggleLockscreen}
              className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--atmos-border-subtle)] bg-white/[0.03] px-3.5 py-3 text-left transition-colors hover:border-[rgba(var(--atmos-accent-rgb),0.45)] hover:bg-white/[0.05]"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.07] text-[var(--atmos-highlight)]">
                  <Lock className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-[13px] font-medium text-[var(--atmos-text-primary)]">
                    Lock Screen
                  </div>
                  <div className="text-[11px] text-[var(--atmos-text-secondary)]">
                    Fullscreen stage
                  </div>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-[var(--atmos-text-muted)]" />
            </button>
          </div>
        </GlassSurface>
      </div>

      {/* Scenes & Modes */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <GlassSurface className="lg:col-span-8 p-5">
          <SectionHeader title="Scenes" />

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
            {SCENE_CATALOG.map((scene) => {
              const isSelected = scene.id === snapshot.scene.activeSceneId;
              return (
                <button
                  key={scene.id}
                  type="button"
                  onClick={() => onSelectScene(scene.id)}
                  className={`cursor-pointer rounded-xl border p-3.5 text-left transition-all ${
                    isSelected
                      ? "border-[rgba(var(--atmos-accent-rgb),0.7)] bg-[rgba(var(--atmos-accent-rgb),0.16)] shadow-[var(--atmos-shadow-glow)]"
                      : "border-[var(--atmos-border-subtle)] bg-white/[0.025] hover:border-white/20 hover:bg-white/[0.05]"
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    {scene.palette.slice(1).map((hex) => (
                      <span
                        key={hex}
                        style={{ backgroundColor: hex }}
                        className="h-2.5 w-2.5 rounded-full border border-white/15"
                      />
                    ))}
                  </div>
                  <div className="mt-3 text-[13px] font-semibold text-[var(--atmos-text-primary)]">
                    {scene.name}
                  </div>
                </button>
              );
            })}
          </div>
        </GlassSurface>

        <GlassSurface className="lg:col-span-4 p-5">
          <SectionHeader title="Modes" />
          <div className="mt-4 flex flex-wrap gap-2">
            {snapshot.modes.map((mode) => {
              const active = mode.id === snapshot.settings.activeModeId;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => onSelectMode(mode.id)}
                  className={`cursor-pointer rounded-xl border px-3 py-2 text-[12px] font-medium transition-colors ${
                    active
                      ? "border-[rgba(var(--atmos-accent-rgb),0.75)] bg-[rgba(var(--atmos-accent-rgb),0.2)] text-white"
                      : "border-[var(--atmos-border-subtle)] bg-white/[0.03] text-[var(--atmos-text-secondary)] hover:text-white"
                  }`}
                >
                  {mode.name}
                </button>
              );
            })}
          </div>
        </GlassSurface>
      </div>
    </div>
  );
}
