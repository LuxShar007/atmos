import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  FileCode2,
  Palette,
  Save,
  ShieldAlert,
  Sliders,
  Upload,
} from "lucide-react";
import { GlassSurface } from "@/components/GlassSurface";
import { PeachNotice } from "@/components/PeachNotice";
import { SectionHeader } from "@/components/SectionHeader";
import { SliderControl } from "@/components/SliderControl";
import { ToggleSwitch } from "@/components/ToggleSwitch";
import { SceneCanvas } from "@/features/scenes/SceneCanvas";
import { CURATED_4K_WALLPAPERS, getWallpaperThumbnailUrl } from "@/lib/wallpaperCatalog";
import { getSceneDescriptor } from "@/features/scenes/sceneCatalog";
import { hasEntitlement } from "@/lib/entitlements";
import { applyThemeCssVariables, validateAtmosThemeJson } from "@/lib/themeValidator";
import type {
  AppSettings,
  AppSnapshot,
  AtmosTheme,
  PersonalModeId,
  SceneId,
  ThemeFontFamily,
} from "@/types/contracts";
import { createExperiencePreset, parseExperiencePreset } from "@/lib/experiencePresets";

interface StudioPageProps {
  snapshot: AppSnapshot;
  onSelectMode: (modeId: PersonalModeId) => Promise<void>;
  onSelectTheme: (themeId: string) => Promise<void>;
  onImportTheme: (rawJson: string) => Promise<void>;
  onExportTheme: (themeId: string) => Promise<string>;
  onExportThemeFile: (themeId: string) => Promise<string | null>;
  onUpdateSceneOptions: (patch: { intensity?: number; speed?: number; albumArtTint?: boolean }) => Promise<void>;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onSelectScene: (sceneId: SceneId) => void;
}

function slugifyThemeId(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 42);
  return cleaned.length >= 2 ? cleaned : "custom-theme";
}

interface AtmosVisualPack {
  id: string;
  name: string;
  description: string;
  sceneId: SceneId;
  themeId: string;
  intensity: number;
  speed: number;
  settings: Partial<AppSettings>;
}

const ATMOS_VISUAL_PACKS: readonly AtmosVisualPack[] = [
  {
    id: "midnight-cinema",
    name: "Midnight Cinema",
    description: "Deep contrast, drifting cover art and a restrained filmic sweep.",
    sceneId: "drift",
    themeId: "atmos-obsidian",
    intensity: 0.82,
    speed: 0.72,
    settings: {
      wallpaperDepthEnabled: true, wallpaperAuraEnabled: true, wallpaperCinematicEnabled: true,
      wallpaperParticlesEnabled: true, wallpaperParticleStyle: "dust", adaptiveDesktopEnabled: false,
      desktopExperienceMode: "cinema", wallpaperParallaxIntensity: 0.48, motionBlurEnabled: true,
      motionBlurIntensity: 0.72, wallpaperCoverStyle: "moving-cover", screenEdgeLight: "steady",
    },
  },
  {
    id: "aurora-dream",
    name: "Aurora Dream",
    description: "Glacial colour, firefly particles and slow atmospheric movement.",
    sceneId: "aurora",
    themeId: "nordic-aurora",
    intensity: 1.0,
    speed: 0.86,
    settings: {
      wallpaperDepthEnabled: true, wallpaperAuraEnabled: true, wallpaperCinematicEnabled: true,
      wallpaperParticlesEnabled: true, wallpaperParticleStyle: "fireflies", adaptiveDesktopEnabled: false,
      desktopExperienceMode: "listening", wallpaperParallaxIntensity: 0.78, motionBlurEnabled: true,
      motionBlurIntensity: 0.58, wallpaperCoverStyle: "animated-cover", screenEdgeLight: "beat-orbit",
    },
  },
  {
    id: "rain-room",
    name: "Rain Room",
    description: "Soft rain, cool light and a quiet reflective desktop.",
    sceneId: "still",
    themeId: "nordic-aurora",
    intensity: 0.68,
    speed: 0.52,
    settings: {
      wallpaperDepthEnabled: true, wallpaperAuraEnabled: true, wallpaperCinematicEnabled: true,
      wallpaperParticlesEnabled: true, wallpaperParticleStyle: "rain", adaptiveDesktopEnabled: false,
      desktopExperienceMode: "night", wallpaperParallaxIntensity: 0.24, motionBlurEnabled: true,
      motionBlurIntensity: 0.38, wallpaperCoverStyle: "default-cover", screenEdgeLight: "off",
    },
  },
  {
    id: "monochrome-focus",
    name: "Monochrome Focus",
    description: "Minimal motion, quiet contrast and a clean work surface.",
    sceneId: "focus",
    themeId: "quiet-still",
    intensity: 0.42,
    speed: 0.35,
    settings: {
      wallpaperDepthEnabled: false, wallpaperAuraEnabled: false, wallpaperCinematicEnabled: false,
      wallpaperParticlesEnabled: false, wallpaperParticleStyle: "dust", adaptiveDesktopEnabled: false,
      desktopExperienceMode: "focus", wallpaperParallaxIntensity: 0.08, motionBlurEnabled: true,
      motionBlurIntensity: 0.24, wallpaperCoverStyle: "default-cover", screenEdgeLight: "off",
    },
  },
  {
    id: "afterhours",
    name: "Afterhours",
    description: "A dark late-night atmosphere with gentle glow and star-like particles.",
    sceneId: "pulse",
    themeId: "atmos-obsidian",
    intensity: 0.9,
    speed: 0.6,
    settings: {
      wallpaperDepthEnabled: true, wallpaperAuraEnabled: true, wallpaperCinematicEnabled: true,
      wallpaperParticlesEnabled: true, wallpaperParticleStyle: "stars", adaptiveDesktopEnabled: false,
      desktopExperienceMode: "night", wallpaperParallaxIntensity: 0.38, motionBlurEnabled: true,
      motionBlurIntensity: 0.52, wallpaperCoverStyle: "animated-cover", screenEdgeLight: "off",
    },
  },
];

export function StudioPage({
  snapshot,
  onSelectMode,
  onSelectTheme,
  onImportTheme,
  onExportTheme,
  onExportThemeFile,
  onUpdateSceneOptions,
  onUpdateSettings,
  onSelectScene,
}: StudioPageProps) {
  const [importText, setImportText] = useState("");
  const [statusMessage, setStatusMessage] = useState<{ ok: boolean; message: string } | null>(null);

  const activeTheme =
    snapshot.themes.find((t) => t.theme.id === snapshot.settings.activeThemeId)?.theme ??
    snapshot.themes[0]?.theme;
  const activeScenePalette = getSceneDescriptor(snapshot.scene.activeSceneId).palette;
  const activeRecord = snapshot.themes.find(
    (t) => t.theme.id === snapshot.settings.activeThemeId,
  );

  const [presetStatus, setPresetStatus] = useState<{ ok: boolean; message: string } | null>(null);

  const handleApplyVisualPack = async (pack: AtmosVisualPack) => {
    try {
      await onUpdateSettings(pack.settings);
      await onUpdateSceneOptions({ intensity: pack.intensity, speed: pack.speed });
      onSelectScene(pack.sceneId);
      if (snapshot.themes.some((entry) => entry.theme.id === pack.themeId)) {
        await onSelectTheme(pack.themeId);
      }
      setPresetStatus({ ok: true, message: "Applied " + pack.name + "." });
    } catch (error) {
      setPresetStatus({ ok: false, message: error instanceof Error ? error.message : "Could not apply visual pack." });
    }
  };

  const handleExportExperience = () => {
    const preset = createExperiencePreset(snapshot, "Atmos Experience");
    const blob = new Blob([JSON.stringify(preset, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "atmos-experience.atmos-scene.json";
    anchor.click();
    URL.revokeObjectURL(url);
    setPresetStatus({ ok: true, message: "Exported atmos-experience.atmos-scene.json" });
  };

  const handleImportExperience = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const raw = await file.text();
      const result = parseExperiencePreset(raw);
      if (!result.valid || !result.preset) {
        setPresetStatus({ ok: false, message: result.errors.join(" ") });
        return;
      }
      const preset = result.preset;
      await onUpdateSettings(preset.settings);
      await onUpdateSceneOptions(preset.scene);
      onSelectScene(preset.scene.id);
      if (snapshot.themes.some((entry) => entry.theme.id === preset.themeId)) {
        await onSelectTheme(preset.themeId);
      }
      setPresetStatus({ ok: true, message: "Imported " + preset.name + "." });
    } catch (error) {
      setPresetStatus({ ok: false, message: error instanceof Error ? error.message : "Could not import this preset." });
    } finally {
      event.target.value = "";
    }
  };

  const handleImportSubmit = async () => {
    const check = validateAtmosThemeJson(importText);
    if (!check.valid || !check.theme) {
      setStatusMessage({
        ok: false,
        message: check.errors.join(" "),
      });
      return;
    }

    try {
      await onImportTheme(importText);
      setStatusMessage({
        ok: true,
        message: `Imported "${check.theme.name}".`,
      });
      setImportText("");
    } catch (err) {
      setStatusMessage({
        ok: false,
        message: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const handleExport = async () => {
    if (!activeTheme) return;
    try {
      const savedPath = await onExportThemeFile(activeTheme.id);
      if (savedPath) {
        setStatusMessage({
          ok: true,
          message: `Saved ${savedPath}`,
        });
        return;
      }

      const json = await onExportTheme(activeTheme.id);
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${activeTheme.id}.atmos.json`;
      anchor.click();
      URL.revokeObjectURL(url);
      setStatusMessage({
        ok: true,
        message: `Exported ${activeTheme.id}.atmos.json`,
      });
    } catch (err) {
      setStatusMessage({
        ok: false,
        message: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setImportText(reader.result);
        setStatusMessage(null);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Studio"
        action={
          <button
            type="button"
            onClick={() => void handleExport()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--atmos-border-subtle)] bg-white/[0.04] px-3.5 py-1.5 text-[12px] font-medium text-[var(--atmos-text-primary)] backdrop-blur-md hover:border-[rgba(var(--atmos-accent-rgb),0.5)]"
          >
            <Download className="h-3.5 w-3.5" />
            Export .atmos
          </button>
        }
      />

      {hasEntitlement(snapshot, "peach.scene_studio") ? (
        <GlassSurface className="space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[13px] font-semibold text-[var(--atmos-text-primary)]">Atmos Peach · Scene Studio</div>
              <p className="mt-1 text-[10px] text-[var(--atmos-text-secondary)]">Tune the ambient desktop, then carry the whole experience to another install with a portable preset.</p>
            </div>
            <span className="rounded-full border border-[#F2A1C6]/25 bg-[#F2A1C6]/[0.08] px-2 py-1 text-[9px] font-semibold text-[#F4B7D0]">PEACH</span>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <ToggleSwitch label="Depth Parallax" checked={snapshot.settings.wallpaperDepthEnabled} onChange={(wallpaperDepthEnabled) => void onUpdateSettings({ wallpaperDepthEnabled })} />
            <ToggleSwitch label="Aura Ambient Lighting" checked={snapshot.settings.wallpaperAuraEnabled} onChange={(wallpaperAuraEnabled) => void onUpdateSettings({ wallpaperAuraEnabled })} />
            <ToggleSwitch label="Cinematic Finish" checked={snapshot.settings.wallpaperCinematicEnabled} onChange={(wallpaperCinematicEnabled) => void onUpdateSettings({ wallpaperCinematicEnabled })} />
            <ToggleSwitch label="Environmental Particles" checked={snapshot.settings.wallpaperParticlesEnabled} onChange={(wallpaperParticlesEnabled) => void onUpdateSettings({ wallpaperParticlesEnabled })} />
            <ToggleSwitch label="Adaptive Day / Night" checked={snapshot.settings.adaptiveDesktopEnabled} onChange={(adaptiveDesktopEnabled) => void onUpdateSettings({ adaptiveDesktopEnabled })} />
            <ToggleSwitch label="Motion Blur" checked={snapshot.settings.motionBlurEnabled} onChange={(motionBlurEnabled) => void onUpdateSettings({ motionBlurEnabled })} />
          </div>
          <div className="space-y-2 rounded-xl border border-white/10 bg-black/15 p-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[12px] font-semibold text-[var(--atmos-text-primary)]">Atmos Signature Packs</div>
                <div className="text-[10px] text-[var(--atmos-text-secondary)]">One-click combinations of scene, lighting, particles and motion</div>
              </div>
              <span className="text-[9px] font-semibold uppercase tracking-wider text-[var(--atmos-highlight)]">Peach</span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {ATMOS_VISUAL_PACKS.map((pack) => (
                <button
                  key={pack.id}
                  type="button"
                  onClick={() => void handleApplyVisualPack(pack)}
                  className="group rounded-xl border border-white/10 bg-white/[0.025] p-3 text-left transition hover:border-[rgba(var(--atmos-accent-rgb),0.55)] hover:bg-white/[0.06]"
                >
                  <div className="text-[11px] font-semibold text-white group-hover:text-[var(--atmos-highlight)]">{pack.name}</div>
                  <div className="mt-1 text-[10px] leading-relaxed text-[var(--atmos-text-secondary)]">{pack.description}</div>
                  <div className="mt-2 text-[9px] font-medium text-white/35">Apply visual pack →</div>
                </button>
              ))}
            </div>
          </div>
          <SliderControl label="Parallax Depth" value={snapshot.settings.wallpaperParallaxIntensity} min={0} max={1} step={0.05} valueLabel={Math.round(snapshot.settings.wallpaperParallaxIntensity * 100) + "%"} onChange={(wallpaperParallaxIntensity) => void onUpdateSettings({ wallpaperParallaxIntensity })} />
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <label className="space-y-1 text-[10px] text-[var(--atmos-text-secondary)]">Experience mode
              <select value={snapshot.settings.desktopExperienceMode} onChange={(event) => void onUpdateSettings({ desktopExperienceMode: event.target.value })} className="w-full rounded-lg border border-[var(--atmos-border-subtle)] bg-black/40 px-2.5 py-2 text-[11px] text-white">
                <option value="auto">Auto</option><option value="listening">Listening</option><option value="focus">Focus</option><option value="cinema">Cinema</option><option value="night">Night</option><option value="desktop">4K Static Wallpaper</option>
              </select>
            </label>
            <label className="space-y-1 text-[10px] text-[var(--atmos-text-secondary)]">Particle field
              <select value={snapshot.settings.wallpaperParticleStyle} onChange={(event) => void onUpdateSettings({ wallpaperParticleStyle: event.target.value })} className="w-full rounded-lg border border-[var(--atmos-border-subtle)] bg-black/40 px-2.5 py-2 text-[11px] text-white">
                <option value="dust">Dust</option><option value="snow">Snow</option><option value="rain">Rain</option><option value="fireflies">Fireflies</option><option value="stars">Stars</option>
              </select>
            </label>
            <label className="space-y-1 text-[10px] text-[var(--atmos-text-secondary)]">Wallpaper
              <select
                value={snapshot.settings.wallpaperCoverStyle}
                onChange={(event) => {
                  const wallpaperCoverStyle = event.target.value as AppSettings["wallpaperCoverStyle"];
                  void onUpdateSettings({
                    wallpaperCoverStyle,
                    ...(wallpaperCoverStyle !== "none" && snapshot.settings.desktopExperienceMode === "desktop"
                      ? { desktopExperienceMode: "cinema" }
                      : {}),
                  });
                }}
                className="w-full rounded-lg border border-[var(--atmos-border-subtle)] bg-black/40 px-2.5 py-2 text-[11px] text-white"
              >
                <option value="none">Off</option><option value="oil-paint">Oil Paint</option><option value="retro">Retro</option><option value="ascii">ASCII</option>
              </select>
            </label>
          </div>
          <div className="space-y-3 rounded-xl border border-white/10 bg-black/15 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[12px] font-semibold text-[var(--atmos-text-primary)]">4K Wallpaper Library</div>
                <div className="text-[10px] text-[var(--atmos-text-secondary)]">Choose a full-resolution desktop background. Your selection is applied immediately.</div>
              </div>
              {snapshot.settings.desktopWallpaperImageUrl && (
                <button
                  type="button"
                  onClick={() => void onUpdateSettings({ desktopWallpaperImageUrl: "" })}
                  className="rounded-lg border border-white/10 px-2.5 py-1.5 text-[10px] text-white/65 transition hover:border-white/25 hover:text-white"
                >
                  Clear wallpaper
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
              {CURATED_4K_WALLPAPERS.map((wallpaper) => {
                const selected = snapshot.settings.desktopWallpaperImageUrl === wallpaper.url;
                return (
                  <button
                    key={wallpaper.id}
                    type="button"
                    aria-pressed={selected}
                    aria-label={`Apply ${wallpaper.title} 4K wallpaper`}
                    onClick={() => void onUpdateSettings({
                      desktopWallpaperImageUrl: wallpaper.url,
                      desktopExperienceMode: "desktop",
                    })}
                    className={`group relative overflow-hidden rounded-lg border text-left transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_30px_rgba(0,0,0,.3)] ${selected ? "border-[var(--atmos-highlight)] ring-1 ring-[var(--atmos-highlight)]" : "border-white/10 hover:border-white/30"}`}
                  >
                    <img
                      src={getWallpaperThumbnailUrl(wallpaper)}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="aspect-video w-full object-cover transition duration-500 group-hover:scale-[1.04]"
                    />
                    <span className="block truncate bg-black/65 px-2 py-1.5 text-[9px] font-medium text-white">{wallpaper.title}</span>
                    {selected && <span className="absolute right-1.5 top-1.5 rounded-full bg-black/75 px-1.5 py-0.5 text-[8px] font-semibold text-white">Applied</span>}
                  </button>
                );
              })}
            </div>
            <div className="text-[9px] leading-relaxed text-[var(--atmos-text-secondary)]">Wallpapers are loaded from the original 4K source. If a source fails to load, use Retry from the desktop layer.</div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
            <div className="text-[10px] text-[var(--atmos-text-secondary)]">Portable scene file · theme, scene and effect settings · no cloud account required</div>
            <div className="flex items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--atmos-border-subtle)] bg-white/[0.04] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-white/[0.08]">
                <Upload className="h-3 w-3" /> Import preset
                <input type="file" accept=".json,.atmos-scene.json" onChange={(event) => void handleImportExperience(event)} className="hidden" />
              </label>
              <button type="button" onClick={handleExportExperience} className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--atmos-accent)] px-3 py-1.5 text-[11px] font-semibold text-white">
                <Download className="h-3 w-3" /> Export preset
              </button>
            </div>
          </div>
          {presetStatus && <div className={"text-[11px] " + (presetStatus.ok ? "text-emerald-300" : "text-amber-300")}>{presetStatus.message}</div>}
        </GlassSurface>
      ) : (
        <PeachNotice feature="Atmos Peach Scene Studio and portable experience presets" />
      )}

      {/* Personal Modes */}
      <GlassSurface className="p-5">
        <div className="mb-3 text-[13px] font-semibold text-[var(--atmos-text-primary)]">
          Modes
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {snapshot.modes.map((mode) => {
            const active = mode.id === snapshot.settings.activeModeId;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => void onSelectMode(mode.id)}
                className={`cursor-pointer rounded-xl border px-3.5 py-3 text-left transition-colors ${
                  active
                    ? "border-[rgba(var(--atmos-accent-rgb),0.7)] bg-[rgba(var(--atmos-accent-rgb),0.18)]"
                    : "border-[var(--atmos-border-subtle)] bg-white/[0.03] hover:bg-white/[0.06]"
                }`}
              >
                <span className="text-[13px] font-semibold text-[var(--atmos-text-primary)]">
                  {mode.name}
                </span>
              </button>
            );
          })}
        </div>
      </GlassSurface>

      {/* Themes, Workshop & Live Preview */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <GlassSurface className="lg:col-span-5 space-y-4 p-5">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--atmos-text-primary)]">
            <Palette className="h-4 w-4 text-[var(--atmos-highlight)]" />
            <span>Themes</span>
          </div>

          <div className="space-y-2">
            {snapshot.themes.map(({ theme }) => {
              const active = theme.id === snapshot.settings.activeThemeId;
              return (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => {
                    setStatusMessage(null);
                    void onSelectTheme(theme.id);
                  }}
                  className={`flex w-full cursor-pointer items-center justify-between rounded-xl border px-3.5 py-3 text-left transition-colors ${
                    active
                      ? "border-[rgba(var(--atmos-accent-rgb),0.7)] bg-[rgba(var(--atmos-accent-rgb),0.16)]"
                      : "border-[var(--atmos-border-subtle)] bg-white/[0.025] hover:bg-white/[0.05]"
                  }`}
                >
                  <span className="text-[13px] font-medium text-[var(--atmos-text-primary)]">
                    {theme.name}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span
                      style={{ backgroundColor: theme.colors.accent }}
                      className="h-3 w-3 rounded-full border border-white/20"
                    />
                    <span
                      style={{ backgroundColor: theme.colors.highlight }}
                      className="h-3 w-3 rounded-full border border-white/20"
                    />
                  </div>
                </button>
              );
            })}
          </div>

          <div className="space-y-4 border-t border-[var(--atmos-border-subtle)] pt-4">
            <ToggleSwitch
              label="Album Art RGB Sync"
              checked={snapshot.scene.albumArtTint}
              onChange={(albumArtTint) => void onUpdateSceneOptions({ albumArtTint })}
            />
            <SliderControl
              label="Animation Intensity"
              value={snapshot.scene.intensity}
              min={0.2}
              max={1.4}
              step={0.05}
              valueLabel={`${Math.round(snapshot.scene.intensity * 100)}%`}
              onChange={(intensity) => void onUpdateSceneOptions({ intensity })}
            />
          </div>
        </GlassSurface>

        <div className="space-y-5 lg:col-span-7">
          <GlassSurface className="overflow-hidden p-0">
            <div className="border-b border-[var(--atmos-border-subtle)] px-5 py-3 text-[12px] font-medium text-[var(--atmos-text-primary)]">
              {activeTheme?.name ?? "Preview"}
            </div>
            <div className="h-52 w-full">
              <SceneCanvas
                sceneId={snapshot.scene.activeSceneId}
                intensity={snapshot.scene.intensity}
                speed={snapshot.scene.speed ?? 1.0}
                qualityProfile={snapshot.settings.qualityProfile}
                reducedMotion={snapshot.settings.reducedMotion}
                accentHex={activeScenePalette[1]}
                highlightHex={activeScenePalette[2]}
                paletteOverride={
                  snapshot.scene.albumArtTint ? snapshot.scene.extractedPalette : null
                }
                pulseActive={snapshot.pulse.status === "active"}
              />
            </div>
          </GlassSurface>

          {activeTheme && (
            <ThemeWorkshop
              key={activeTheme.id}
              activeTheme={activeTheme}
              isBuiltIn={activeRecord?.isBuiltIn ?? true}
              onSaveCustomTheme={async (nextTheme) => {
                const raw = JSON.stringify(nextTheme, null, 2);
                await onImportTheme(raw);
                setStatusMessage({
                  ok: true,
                  message: `Saved theme "${nextTheme.name}".`,
                });
              }}
              onError={(message) => setStatusMessage({ ok: false, message })}
            />
          )}

          <GlassSurface className="space-y-3 p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--atmos-text-primary)]">
                <FileCode2 className="h-4 w-4 text-[var(--atmos-highlight)]" />
                <span>Import Theme</span>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--atmos-border-subtle)] bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-[var(--atmos-text-secondary)] hover:text-white">
                <Upload className="h-3 w-3" />
                Open File
                <input
                  type="file"
                  accept=".json,.atmos,.atmos.json"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>

            <textarea
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              rows={4}
              placeholder="Paste .atmos JSON"
              className="w-full rounded-xl border border-[var(--atmos-border-subtle)] bg-black/45 p-3 font-mono text-[11px] text-[var(--atmos-text-primary)] outline-none focus:border-[var(--atmos-accent)]"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                {statusMessage && (
                  <div
                    className={`flex items-center gap-1.5 text-[11px] ${
                      statusMessage.ok ? "text-emerald-300" : "text-amber-300"
                    }`}
                  >
                    {statusMessage.ok ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span className="truncate">{statusMessage.message}</span>
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={importText.trim().length === 0 || !hasEntitlement(snapshot, "peach.theme_studio")}
                onClick={() => void handleImportSubmit()}
                className="cursor-pointer rounded-xl bg-[var(--atmos-accent)] px-4 py-1.5 text-[12px] font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Import
              </button>
            </div>
            {!hasEntitlement(snapshot, "peach.theme_studio") && (
              <PeachNotice feature="Theme import & export" />
            )}
          </GlassSurface>
        </div>
      </div>
    </div>
  );
}

function ThemeWorkshop({
  activeTheme,
  isBuiltIn,
  onSaveCustomTheme,
  onError,
}: {
  activeTheme: AtmosTheme;
  isBuiltIn: boolean;
  onSaveCustomTheme: (theme: AtmosTheme) => Promise<void>;
  onError: (msg: string) => void;
}) {
  const [name, setName] = useState(() => (isBuiltIn ? `${activeTheme.name} Custom` : activeTheme.name));
  const [accent, setAccent] = useState(() => activeTheme.colors.accent);
  const [highlight, setHighlight] = useState(() => activeTheme.colors.highlight);
  const [surface, setSurface] = useState(() => activeTheme.colors.surface);
  const [glassOpacity, setGlassOpacity] = useState(() => activeTheme.motion.glassOpacity);
  const [blurRadius, setBlurRadius] = useState(() => activeTheme.motion.blurRadius);
  const [fontFamily, setFontFamily] = useState<ThemeFontFamily>(() => activeTheme.typography.fontFamily);
  const [saving, setSaving] = useState(false);

  // Live preview glass & accent tokens as user edits in Studio; restore persisted theme cleanly on exit
  useEffect(() => {
    const draft: AtmosTheme = {
      ...activeTheme,
      colors: {
        ...activeTheme.colors,
        accent,
        highlight,
        surface,
      },
      typography: {
        ...activeTheme.typography,
        fontFamily,
      },
      motion: {
        ...activeTheme.motion,
        glassOpacity,
        blurRadius,
      },
    };
    applyThemeCssVariables(draft);
    return () => {
      applyThemeCssVariables(activeTheme);
    };
  }, [activeTheme, accent, highlight, surface, glassOpacity, blurRadius, fontFamily]);

  const handleSave = async () => {
    const cleanName = name.trim() || "Custom Theme";
    const id = isBuiltIn ? slugifyThemeId(cleanName) : activeTheme.id;
    const candidate: AtmosTheme = {
      ...activeTheme,
      id,
      name: cleanName,
      author: isBuiltIn ? "Custom" : activeTheme.author,
      colors: {
        ...activeTheme.colors,
        accent: accent.toUpperCase(),
        highlight: highlight.toUpperCase(),
        surface: surface.toUpperCase(),
      },
      typography: {
        ...activeTheme.typography,
        fontFamily,
      },
      motion: {
        ...activeTheme.motion,
        glassOpacity,
        blurRadius,
      },
    };

    const validated = validateAtmosThemeJson(JSON.stringify(candidate));
    if (!validated.valid || !validated.theme) {
      onError(validated.errors.join(" "));
      return;
    }

    setSaving(true);
    try {
      await onSaveCustomTheme(validated.theme);
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <GlassSurface className="space-y-4 p-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--atmos-text-primary)]">
          <Sliders className="h-4 w-4 text-[var(--atmos-highlight)]" />
          <span>Customize Theme</span>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--atmos-accent)] px-3.5 py-1.5 text-[12px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          <Save className="h-3.5 w-3.5" />
          Save Theme
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block space-y-1">
          <span className="text-[11px] font-medium text-[var(--atmos-text-secondary)]">Name</span>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-xl border border-[var(--atmos-border-subtle)] bg-black/40 px-3 py-1.5 text-[12px] text-[var(--atmos-text-primary)] outline-none focus:border-[var(--atmos-accent)]"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-[11px] font-medium text-[var(--atmos-text-secondary)]">Font</span>
          <select
            value={fontFamily}
            onChange={(e) => setFontFamily(e.target.value as ThemeFontFamily)}
            className="w-full rounded-xl border border-[var(--atmos-border-subtle)] bg-black/45 px-3 py-1.5 text-[12px] text-[var(--atmos-text-primary)] outline-none focus:border-[var(--atmos-accent)]"
          >
            <option value="inter">Inter</option>
            <option value="system-sans">System Sans</option>
            <option value="segoe-ui">Segoe UI</option>
            <option value="mono">Monospace</option>
          </select>
        </label>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <ColorPickerField label="Accent" value={accent} onChange={setAccent} />
        <ColorPickerField label="Highlight" value={highlight} onChange={setHighlight} />
        <ColorPickerField label="Surface" value={surface} onChange={setSurface} />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <SliderControl
          label="Glass Opacity"
          value={glassOpacity}
          min={0.35}
          max={0.92}
          step={0.02}
          valueLabel={`${Math.round(glassOpacity * 100)}%`}
          onChange={setGlassOpacity}
        />
        <SliderControl
          label="Glass Blur"
          value={blurRadius}
          min={8}
          max={36}
          step={1}
          valueLabel={`${blurRadius} px`}
          onChange={setBlurRadius}
        />
      </div>
    </GlassSurface>
  );
}

function ColorPickerField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (hex: string) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--atmos-border-subtle)] bg-white/[0.03] px-3 py-2">
      <div>
        <div className="text-[11px] font-medium text-[var(--atmos-text-secondary)]">{label}</div>
        <div className="font-mono text-[11px] uppercase text-[var(--atmos-text-primary)]">
          {value}
        </div>
      </div>
      <input
        type="color"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-6 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
      />
    </label>
  );
}
