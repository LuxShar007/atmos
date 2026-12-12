import { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Activity, Maximize2, Minimize2, Pause, Play } from "lucide-react";
import { GlassSurface } from "@/components/GlassSurface";
import { PeachNotice } from "@/components/PeachNotice";
import { SectionHeader } from "@/components/SectionHeader";
import { SliderControl } from "@/components/SliderControl";
import { ToggleSwitch } from "@/components/ToggleSwitch";
import { SceneCanvas } from "@/features/scenes/SceneCanvas";
import { SmartSessionsCard } from "@/features/atmosphere/SmartSessionsCard";
import { getSceneDescriptor, SCENE_CATALOG } from "@/features/scenes/sceneCatalog";
import { FREE_SCENES, isSceneUnlocked } from "@/lib/entitlements";
import { isDesktopRuntime } from "@/services/tauriBridge";
import type { AppSnapshot, MediaCommandAction, SceneId } from "@/types/contracts";

type DreamscapePreset = {
  id: string;
  name: string;
  mood: string;
  sceneId: SceneId;
  intensity: number;
  speed: number;
  albumArtTint: boolean;
  colors: [string, string, string];
};

const DREAMSCAPES: readonly DreamscapePreset[] = [
  {
    id: "midnight-cinema",
    name: "Midnight Cinema",
    mood: "Deep contrast · slow drifting light",
    sceneId: "drift",
    intensity: 0.82,
    speed: 0.68,
    albumArtTint: true,
    colors: ["#08070D", "#B46D85", "#F6C8CD"],
  },
  {
    id: "aurora-dream",
    name: "Aurora Dream",
    mood: "Liquid ribbons · spectral glow",
    sceneId: "aurora",
    intensity: 0.92,
    speed: 0.72,
    albumArtTint: true,
    colors: ["#061018", "#22B8A5", "#B7F3E5"],
  },
  {
    id: "rain-room",
    name: "Rain Room",
    mood: "Quiet horizon · low stimulation",
    sceneId: "still",
    intensity: 0.46,
    speed: 0.42,
    albumArtTint: false,
    colors: ["#080B12", "#506A86", "#A9C6D8"],
  },
  {
    id: "afterhours",
    name: "Afterhours",
    mood: "Bass-led energy · restrained pulse",
    sceneId: "pulse",
    intensity: 0.88,
    speed: 0.86,
    albumArtTint: true,
    colors: ["#10070F", "#E34D9A", "#F6B7D7"],
  },
  {
    id: "monochrome-focus",
    name: "Monochrome Focus",
    mood: "Soft graphite · distraction-free",
    sceneId: "focus",
    intensity: 0.34,
    speed: 0.3,
    albumArtTint: false,
    colors: ["#08090B", "#555B66", "#D6D9DF"],
  },
];

interface AtmospherePageProps {
  snapshot: AppSnapshot;
  onSelectScene: (sceneId: SceneId) => void;
  onUpdateSceneOptions: (patch: {
    intensity?: number;
    speed?: number;
    albumArtTint?: boolean;
  }) => void;
  onControlMedia: (action: MediaCommandAction) => void;
  onTogglePulse: (enabled: boolean) => void;
}

export function AtmospherePage({
  snapshot,
  onSelectScene,
  onUpdateSceneOptions,
  onControlMedia,
  onTogglePulse,
}: AtmospherePageProps) {
  const [immersive, setImmersive] = useState(false);
  const activeScene = getSceneDescriptor(snapshot.scene.activeSceneId);
  const activeTheme = snapshot.themes.find(
    (t) => t.theme.id === snapshot.settings.activeThemeId,
  )?.theme;

  const setImmersiveMode = async (next: boolean) => {
    setImmersive(next);
    if (isDesktopRuntime()) {
      try {
        await getCurrentWindow().setFullscreen(next);
      } catch {
        // Ignore if platform window fullscreen call is blocked
      }
    } else if (next && document.documentElement.requestFullscreen) {
      void document.documentElement.requestFullscreen().catch(() => {});
    } else if (!next && document.fullscreenElement && document.exitFullscreen) {
      void document.exitFullscreen().catch(() => {});
    }
  };

  useEffect(() => {
    if (!immersive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        void setImmersiveMode(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [immersive]);

  const session = snapshot.media.activeSession;
  const isPlaying = session?.playbackStatus === "playing";
  const speed = snapshot.scene.speed ?? 1.0;

  const applyDreamscape = (preset: DreamscapePreset) => {
    if (!isSceneUnlocked(snapshot, preset.sceneId)) return;
    onSelectScene(preset.sceneId);
    onUpdateSceneOptions({
      intensity: preset.intensity,
      speed: preset.speed,
      albumArtTint: preset.albumArtTint,
    });
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Atmosphere"
        action={
          <button
            type="button"
            onClick={() => void setImmersiveMode(true)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--atmos-border-subtle)] bg-white/[0.04] px-3.5 py-1.5 text-[12px] font-medium text-[var(--atmos-text-primary)] backdrop-blur-md hover:border-[rgba(var(--atmos-accent-rgb),0.5)]"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            Fullscreen
          </button>
        }
      />

      <GlassSurface className="overflow-hidden p-0">
        <div className="relative h-[400px] w-full">
          <SceneCanvas
            sceneId={snapshot.scene.activeSceneId}
            intensity={snapshot.scene.intensity}
            speed={speed}
            qualityProfile={snapshot.settings.qualityProfile}
            reducedMotion={snapshot.settings.reducedMotion}
            accentHex={activeTheme?.colors.accent}
            highlightHex={activeTheme?.colors.highlight}
            paletteOverride={
              snapshot.scene.albumArtTint ? snapshot.scene.extractedPalette : null
            }
            pulseActive={snapshot.pulse.status === "active"}
          />

          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between bg-gradient-to-t from-[#09090B]/90 via-[#09090B]/20 to-transparent p-6">
            <div className="text-[20px] font-semibold tracking-tight text-white">
              {activeScene.name}
            </div>
            {snapshot.scene.albumArtTint && snapshot.scene.extractedPalette && (
              <div className="flex items-center gap-1.5">
                {snapshot.scene.extractedPalette.map((hex) => (
                  <span
                    key={hex}
                    style={{ backgroundColor: hex }}
                    className="h-3 w-3 rounded-full border border-white/25"
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </GlassSurface>

      <GlassSurface className="space-y-4 p-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <div className="text-[13px] font-semibold text-[var(--atmos-text-primary)]">
              Dreamscapes
            </div>
            <p className="mt-1 text-[11px] text-[var(--atmos-text-secondary)]">
              One-tap atmosphere recipes. Each preset tunes scene, intensity, flow and album-art response together.
            </p>
          </div>
          <span className="rounded-full border border-[rgba(var(--atmos-accent-rgb),0.35)] bg-[rgba(var(--atmos-accent-rgb),0.1)] px-2.5 py-1 text-[10px] font-medium text-[var(--atmos-highlight)]">
            5 curated moods
          </span>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-5">
          {DREAMSCAPES.map((preset) => {
            const unlocked = isSceneUnlocked(snapshot, preset.sceneId);
            const selected =
              snapshot.scene.activeSceneId === preset.sceneId &&
              Math.abs(snapshot.scene.intensity - preset.intensity) < 0.03 &&
              Math.abs(speed - preset.speed) < 0.03 &&
              snapshot.scene.albumArtTint === preset.albumArtTint;
            return (
              <button
                key={preset.id}
                type="button"
                disabled={!unlocked}
                onClick={() => applyDreamscape(preset)}
                aria-pressed={selected}
                className={`group relative min-h-[116px] overflow-hidden rounded-xl border p-3 text-left transition-all duration-300 disabled:cursor-not-allowed disabled:opacity-55 ${
                  selected
                    ? "border-[rgba(var(--atmos-accent-rgb),0.75)] shadow-[0_0_24px_rgba(var(--atmos-accent-rgb),0.16)]"
                    : "border-[var(--atmos-border-subtle)] hover:-translate-y-0.5 hover:border-white/25"
                }`}
                style={{
                  backgroundImage: `radial-gradient(circle at 82% 15%, ${preset.colors[2]}55, transparent 48%), linear-gradient(135deg, ${preset.colors[0]}, ${preset.colors[1]}55 72%, #09090B)`,
                }}
              >
                <div className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100"
                  style={{ background: "linear-gradient(115deg, transparent 25%, rgba(255,255,255,0.12) 48%, transparent 70%)" }}
                />
                <div className="relative flex h-full flex-col justify-between gap-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1">
                      {preset.colors.map((color) => (
                        <span key={color} className="h-2 w-2 rounded-full border border-white/25" style={{ backgroundColor: color }} />
                      ))}
                    </div>
                    {!unlocked ? (
                      <span className="rounded-full border border-amber-200/30 bg-black/30 px-1.5 py-0.5 text-[9px] font-semibold text-amber-100">Peach</span>
                    ) : selected ? (
                      <span className="rounded-full bg-white/15 px-1.5 py-0.5 text-[9px] font-semibold text-white">Active</span>
                    ) : null}
                  </div>
                  <div>
                    <div className="text-[12px] font-semibold text-white">{preset.name}</div>
                    <div className="mt-1 text-[10px] leading-relaxed text-white/65">{preset.mood}</div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </GlassSurface>

      <SmartSessionsCard
        snapshot={snapshot}
        onSelectScene={onSelectScene}
        onUpdateSceneOptions={onUpdateSceneOptions}
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <GlassSurface className="lg:col-span-8 space-y-5 p-5">
          <div>
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-[13px] font-semibold text-[var(--atmos-text-primary)]">
                Free Scenes
              </span>
              <span className="rounded-full border border-white/12 bg-white/[0.04] px-2 py-0.5 text-[10px] font-medium text-[var(--atmos-text-secondary)]">
                Included
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {SCENE_CATALOG.filter((s) => FREE_SCENES.has(s.id)).map((scene) => {
                const selected = scene.id === snapshot.scene.activeSceneId;
                return (
                  <button
                    key={scene.id}
                    type="button"
                    disabled={!isSceneUnlocked(snapshot, scene.id)}
                    onClick={() => {
                      if (isSceneUnlocked(snapshot, scene.id)) onSelectScene(scene.id);
                    }}
                    className={`cursor-pointer rounded-xl border p-4 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                      selected
                        ? "border-[rgba(var(--atmos-accent-rgb),0.7)] bg-[rgba(var(--atmos-accent-rgb),0.16)]"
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
          </div>

          <div className="border-t border-white/[0.08] pt-4">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-[13px] font-semibold text-[var(--atmos-text-primary)]">
                Atmos Peach Scenes
              </span>
              <span className="rounded-full border border-amber-300/35 bg-amber-400/12 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                {isSceneUnlocked(snapshot, "aurora") ? "Peach Unlocked" : "Atmos Peach"}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {SCENE_CATALOG.filter((s) => !FREE_SCENES.has(s.id)).map((scene) => {
                const selected = scene.id === snapshot.scene.activeSceneId;
                const unlocked = isSceneUnlocked(snapshot, scene.id);
                return (
                  <button
                    key={scene.id}
                    type="button"
                    disabled={!unlocked}
                    title={unlocked ? scene.name : "Atmos Peach required"}
                    aria-label={unlocked ? scene.name : `${scene.name}, Atmos Peach required`}
                    onClick={() => {
                      if (unlocked) onSelectScene(scene.id);
                    }}
                    className={`cursor-pointer rounded-xl border p-4 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                      selected
                        ? "border-[rgba(var(--atmos-accent-rgb),0.7)] bg-[rgba(var(--atmos-accent-rgb),0.16)]"
                        : "border-[var(--atmos-border-subtle)] bg-white/[0.025] hover:border-white/20 hover:bg-white/[0.05]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5">
                        {scene.palette.slice(1).map((hex) => (
                          <span
                            key={hex}
                            style={{ backgroundColor: hex }}
                            className="h-2.5 w-2.5 rounded-full border border-white/15"
                          />
                        ))}
                      </div>
                      <span className="text-[10px] font-medium text-amber-200/80">Peach</span>
                    </div>
                    <div className="mt-3 text-[13px] font-semibold text-[var(--atmos-text-primary)]">
                      {scene.name}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
          {!isSceneUnlocked(snapshot, "aurora") && (
            <PeachNotice feature="Aurora & Pulse scenes" />
          )}
        </GlassSurface>

        <GlassSurface className="lg:col-span-4 space-y-5 p-5">
          <div className="text-[13px] font-semibold text-[var(--atmos-text-primary)]">
            Parameters
          </div>

          <SliderControl
            label="Intensity"
            value={snapshot.scene.intensity}
            min={0.2}
            max={1.4}
            step={0.05}
            valueLabel={`${Math.round(snapshot.scene.intensity * 100)}%`}
            onChange={(intensity) => onUpdateSceneOptions({ intensity })}
          />

          <SliderControl
            label="Flow Speed"
            value={speed}
            min={0.25}
            max={2.0}
            step={0.05}
            valueLabel={`${speed.toFixed(2)}x`}
            onChange={(nextSpeed) => onUpdateSceneOptions({ speed: nextSpeed })}
          />

          <ToggleSwitch
            label="Album-art tint"
            checked={snapshot.scene.albumArtTint}
            onChange={(albumArtTint) => onUpdateSceneOptions({ albumArtTint })}
          />
        </GlassSurface>
      </div>

      {/* Immersive Fullscreen Stage */}
      {immersive && (
        <div className="fixed inset-0 z-50 bg-[#09090B]">
          <SceneCanvas
            sceneId={snapshot.scene.activeSceneId}
            intensity={snapshot.scene.intensity}
            speed={speed}
            qualityProfile={snapshot.settings.qualityProfile}
            reducedMotion={snapshot.settings.reducedMotion}
            accentHex={activeTheme?.colors.accent}
            highlightHex={activeTheme?.colors.highlight}
            paletteOverride={
              snapshot.scene.albumArtTint ? snapshot.scene.extractedPalette : null
            }
            pulseActive={snapshot.pulse.status === "active"}
          />

          <div className="pointer-events-none fixed inset-x-0 bottom-6 flex justify-center px-6">
            <div className="atmos-glass pointer-events-auto flex flex-wrap items-center gap-3 rounded-2xl px-4 py-2.5">
              <div className="flex items-center gap-1">
                {SCENE_CATALOG.map((scene) => {
                  const active = scene.id === snapshot.scene.activeSceneId;
                  const unlocked = isSceneUnlocked(snapshot, scene.id);
                  return (
                    <button
                      key={scene.id}
                      type="button"
                      disabled={!unlocked}
                      title={unlocked ? scene.name : "Atmos Peach required"}
                      aria-label={unlocked ? scene.name : `${scene.name}, Atmos Peach required`}
                      onClick={() => {
                        if (unlocked) onSelectScene(scene.id);
                      }}
                      className={`rounded-lg px-2.5 py-1 text-[12px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${
                        active
                          ? "bg-[rgba(var(--atmos-accent-rgb),0.28)] text-white"
                          : "text-[var(--atmos-text-secondary)] hover:text-white"
                      }`}
                    >
                      {scene.name}
                      {!unlocked ? " · PEACH" : ""}
                    </button>
                  );
                })}
              </div>

              <div className="h-4 w-px bg-white/15" />

              {session && (
                <button
                  type="button"
                  aria-label={isPlaying ? "Pause playback" : "Resume playback"}
                  onClick={() => onControlMedia(isPlaying ? "pause" : "play")}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-white/[0.08] px-2.5 py-1 text-[12px] font-medium text-white hover:bg-white/[0.15]"
                >
                  {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  <span className="max-w-[160px] truncate">{session.title || "Media"}</span>
                </button>
              )}

              {snapshot.runtime.isTauri && (
                <button
                  type="button"
                  onClick={() => onTogglePulse(!snapshot.pulse.config.enabled)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-[12px] font-medium transition-colors ${
                    snapshot.pulse.config.enabled
                      ? "bg-[rgba(var(--atmos-accent-rgb),0.28)] text-white"
                      : "text-[var(--atmos-text-secondary)] hover:text-white"
                  }`}
                >
                  <Activity className="h-3.5 w-3.5" />
                  Pulse
                </button>
              )}

              <button
                type="button"
                aria-label="Exit fullscreen"
                onClick={() => void setImmersiveMode(false)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-black/30 px-2.5 py-1 text-[12px] font-medium text-white hover:bg-white/10"
              >
                <Minimize2 className="h-3.5 w-3.5" />
                Exit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
