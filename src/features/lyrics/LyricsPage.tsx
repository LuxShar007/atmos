import { useCallback, useEffect, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Clock,
  Disc3,
  Globe,
  Maximize2,
  Minimize2,
  Move,
  Music2,
  Pause,
  Play,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import { GlassSurface } from "@/components/GlassSurface";
import { SectionHeader } from "@/components/SectionHeader";
import { SliderControl } from "@/components/SliderControl";
import { ToggleSwitch } from "@/components/ToggleSwitch";
import { LYRICS_MOTION_PRESETS } from "@/features/lyrics/lyricsMotions";
import {
  readAppleLyricsSettings,
  writeAppleLyricsSettings,
  type AppleBackgroundContrast,
  type AppleCameraDrift,
  type AppleLineSpacing,
  type AppleLyricsSettings,
  type AppleWordSweepStyle,
} from "@/lib/appleLyricsSettings";
import {
  readKineticTypographySettings,
  writeKineticTypographySettings,
  type KineticTransitionStyle,
  type KineticTypographySettings,
  type LyricsBackgroundContrast,
} from "@/lib/kineticTypographySettings";
import {
  LyricsStage,
  type LyricsAlignment,
  type LyricsSizeScale,
} from "@/features/lyrics/LyricsStage";
import { SceneCanvas } from "@/features/scenes/SceneCanvas";
import { CoverArtWallpaperEffect } from "@/features/wallpaper/CoverArtWallpaperEffect";
import { WidgetRenderer } from "@/features/widgets/WidgetRenderer";
import { useWindowSuspended } from "@/hooks/useHardwareCapabilities";
import { useLyricsEngine } from "@/hooks/useLyricsEngine";
import { formatFriendlyAppName } from "@/lib/formatters";
import { formatLrcTimestamp, stripLrcTimestamps } from "@/lib/lrcParser";
import { isDesktopRuntime } from "@/services/tauriBridge";
import type {
  AppSettings,
  AppSnapshot,
  LyricsMotionPreset,
  MediaCommandAction,
  SceneId,
  WidgetConfig,
} from "@/types/contracts";

interface LyricsPageProps {
  snapshot: AppSnapshot;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onControlMedia: (action: MediaCommandAction) => Promise<void>;
  onSaveWidget?: (widget: WidgetConfig) => Promise<void>;
  onSelectScene?: (sceneId: SceneId) => void;
}

export function LyricsPage({
  snapshot,
  onUpdateSettings,
  onControlMedia,
  onSaveWidget,
  onSelectScene,
}: LyricsPageProps) {
  const { media, settings } = snapshot;
  const session = media.activeSession;
  const isPlaying = session?.playbackStatus === "playing";
  const windowSuspended = useWindowSuspended();
  const activeTheme = snapshot.themes.find((t) => t.theme.id === settings.activeThemeId)?.theme;

  const {
    record,
    parsed,
    loading,
    statusMessage,
    clockAnchor,
    getPlaybackMs,
    lookupOnline,
    saveLyrics,
    setOffsetMs,
    deleteCurrentLyrics,
  } = useLyricsEngine(media);

  const motionPreset: LyricsMotionPreset = settings.lyricsMotionPreset ?? "fluid-focus";
  const [blurDepth, setBlurDepth] = useState(true);
  const [wordSweep, setWordSweep] = useState(true);
  const [beatReactive, setBeatReactive] = useState(true);
  const [motionIntensity, setMotionIntensity] = useState(1.0);
  const [starNodeSpacing, setStarNodeSpacing] = useState<number>(
    settings.lyricsStarNodeSpacing ?? 1.0,
  );
  const [lyricsScale, setLyricsScale] = useState<number>(settings.lyricsScale ?? 1.0);
  const [lyricsPosX, setLyricsPosX] = useState<number>(settings.lyricsPosX ?? 50);
  const [lyricsPosY, setLyricsPosY] = useState<number>(settings.lyricsPosY ?? 50);
  const [sizeScale, setSizeScale] = useState<LyricsSizeScale>("standard");
  const [alignment, setAlignment] = useState<LyricsAlignment>(
    settings.lyricsAlignment ?? "center",
  );
  const [kineticSettings, setKineticSettings] = useState<KineticTypographySettings>(() =>
    readKineticTypographySettings(),
  );
  const updateKineticSettings = (patch: Partial<KineticTypographySettings>) => {
    setKineticSettings((prev) => {
      const next = { ...prev, ...patch };
      writeKineticTypographySettings(next);
      return next;
    });
  };
  const [appleSettings, setAppleSettings] = useState<AppleLyricsSettings>(() =>
    readAppleLyricsSettings(),
  );
  const updateAppleSettings = (patch: Partial<AppleLyricsSettings>) => {
    setAppleSettings((prev) => {
      const next = { ...prev, ...patch };
      writeAppleLyricsSettings(next);
      return next;
    });
  };
  const padRef = useRef<HTMLDivElement | null>(null);
  const [fullscreen, setFullscreen] = useState(false);

  // Importer & Tap-to-Sync Studio
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorText, setEditorText] = useState("");
  const [tapSyncActive, setTapSyncActive] = useState(false);
  const [tapLines, setTapLines] = useState<string[]>([]);
  const [tapStamps, setTapStamps] = useState<Array<number | null>>([]);
  const [tapIndex, setTapIndex] = useState(0);
  const [editorStatus, setEditorStatus] = useState<string | null>(null);

  const hasPeachAccess =
    snapshot.license?.edition === "peach" &&
    (snapshot.license.status === "activated" || snapshot.license.status === "offline-grace");
  const [premiumNotice, setPremiumNotice] = useState<string | null>(null);

  const handleSelectPreset = (preset: LyricsMotionPreset) => {
    const descriptor = LYRICS_MOTION_PRESETS.find((item) => item.id === preset);
    if (descriptor?.tier === "peach" && !hasPeachAccess) {
      setPremiumNotice(
        `${descriptor.label} is part of Atmos Peach. Activate your purchase from Settings → License.`,
      );
      return;
    }
    setPremiumNotice(null);
    void onUpdateSettings({ lyricsMotionPreset: preset });
  };

  useEffect(() => {
    if (hasPeachAccess || (motionPreset !== "star-nodes" && motionPreset !== "lens-fisheye")) {
      return;
    }
    // Do not allow an already-saved Peach-only preset to remain active after
    // a license expires or is removed.
    void onUpdateSettings({ lyricsMotionPreset: "fluid-focus" });
  }, [hasPeachAccess, motionPreset, onUpdateSettings]);

  const lockedPremiumPreset =
    !hasPeachAccess && (motionPreset === "star-nodes" || motionPreset === "lens-fisheye");
  const displayedPremiumNotice = hasPeachAccess
    ? null
    : premiumNotice ??
      (lockedPremiumPreset
        ? "Star Nodes and Fisheye Lens require an active Atmos Peach license."
        : null);

  const setFullscreenStage = async (next: boolean) => {
    setFullscreen(next);
    if (isDesktopRuntime()) {
      try {
        await getCurrentWindow().setFullscreen(next);
      } catch {
        // Ignore if native fullscreen call rejected
      }
    } else if (next && document.documentElement.requestFullscreen) {
      void document.documentElement.requestFullscreen().catch(() => {});
    } else if (!next && document.fullscreenElement && document.exitFullscreen) {
      void document.exitFullscreen().catch(() => {});
    }
  };

  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        void setFullscreenStage(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fullscreen]);

  const handleImportFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setEditorText(reader.result);
        setEditorOpen(true);
        setEditorStatus(null);
      }
    };
    reader.readAsText(file);
  };

  const startTapSync = () => {
    const rawLines = stripLrcTimestamps(editorText || record?.rawLrc || "");
    if (rawLines.length === 0) {
      setEditorStatus("Paste plain lyric lines first before starting Tap Sync.");
      return;
    }
    setTapLines(rawLines);
    setTapStamps(new Array<number | null>(rawLines.length).fill(null));
    setTapIndex(0);
    setTapSyncActive(true);
    setEditorStatus("Tap Spacebar on each line as the track plays.");
  };

  const stampNextLine = useCallback(() => {
    if (!tapSyncActive || tapIndex >= tapLines.length) return;
    const nowMs = getPlaybackMs();
    const updated = [...tapStamps];
    updated[tapIndex] = nowMs;
    setTapStamps(updated);

    const nextIdx = tapIndex + 1;
    setTapIndex(nextIdx);
    if (nextIdx >= tapLines.length) {
      const built = tapLines
        .map((line, i) => `${formatLrcTimestamp(updated[i] ?? i * 3000)}${line}`)
        .join("\n");
      setEditorText(built);
      setTapSyncActive(false);
      setEditorStatus("All lines timestamped. Save to store synced lyrics.");
    }
  }, [tapSyncActive, tapIndex, tapLines, tapStamps, getPlaybackMs]);

  useEffect(() => {
    if (!tapSyncActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Space" && (e.target as HTMLElement)?.tagName !== "INPUT" && (e.target as HTMLElement)?.tagName !== "TEXTAREA") {
        e.preventDefault();
        stampNextLine();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [tapSyncActive, stampNextLine]);

  const handleSaveEditor = async () => {
    try {
      await saveLyrics(editorText);
      setEditorOpen(false);
      setTapSyncActive(false);
      setEditorStatus(null);
    } catch (err) {
      setEditorStatus(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div
      className="space-y-6"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const file = e.dataTransfer.files?.[0];
        if (file) handleImportFile(file);
      }}
    >
      <SectionHeader
        title="Lyrics"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (!editorOpen && record) setEditorText(record.rawLrc);
                setEditorOpen((v) => !v);
              }}
              className="cursor-pointer rounded-xl border border-[var(--atmos-border-subtle)] bg-white/[0.04] px-3 py-1.5 text-[12px] font-medium text-[var(--atmos-text-primary)] hover:border-[rgba(var(--atmos-accent-rgb),0.5)]"
            >
              {editorOpen ? "Close Editor" : "Import / Sync"}
            </button>
            <button
              type="button"
              onClick={() => void setFullscreenStage(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--atmos-border-subtle)] bg-white/[0.04] px-3 py-1.5 text-[12px] font-medium text-[var(--atmos-text-primary)] hover:border-[rgba(var(--atmos-accent-rgb),0.5)]"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              Stage
            </button>
          </div>
        }
      />

      {/* Motion Choreography Presets */}
      <GlassSurface className="space-y-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="text-[12px] font-semibold text-[var(--atmos-text-primary)]">
              Motion Style
            </span>
            <label className="flex items-center gap-2 text-[10px] font-medium text-[var(--atmos-text-secondary)]">
              Lyrics RGB
              <input
                type="color"
                aria-label="Lyrics RGB accent"
                value={settings.lyricsAccentColor ?? "#F5C1CB"}
                onChange={(event) => void onUpdateSettings({ lyricsAccentColor: event.target.value.toUpperCase() })}
                className="h-7 w-7 cursor-pointer rounded-full border-2 border-white/25 bg-transparent p-0 shadow-[0_0_16px_rgba(245,193,203,0.2)]"
              />
            </label>
          </div>
          <div className="mb-3 grid grid-cols-1 gap-3 md:grid-cols-2">
            <button
              type="button"
              onClick={() => handleSelectPreset("kinetic-typography")}
              className={`cursor-pointer rounded-xl border p-3 text-left transition-colors ${
                motionPreset === "kinetic-typography"
                  ? "border-[rgba(var(--atmos-accent-rgb),0.75)] bg-[rgba(var(--atmos-accent-rgb),0.18)]"
                  : "border-white/10 bg-white/[0.025] hover:border-white/25"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-semibold text-white">
                  Experience A · Kinetic Typography
                </span>
                <span className="rounded-full border border-[#F5C1CB]/35 bg-[#F5C1CB]/15 px-2 py-0.5 text-[9px] font-semibold text-[#FFE4E8]">
                  Ready
                </span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-[var(--atmos-text-secondary)]">
                Expressive layered typography with word-by-word scale, rotation, and focal emphasis synchronized to lyric timestamps.
              </p>
            </button>

            <button
              type="button"
              onClick={() => handleSelectPreset("reference-b-experience")}
              className={`cursor-pointer rounded-xl border p-3 text-left transition-colors ${
                motionPreset === "reference-b-experience"
                  ? "border-[rgba(var(--atmos-accent-rgb),0.75)] bg-[rgba(var(--atmos-accent-rgb),0.18)]"
                  : "border-white/10 bg-white/[0.025] hover:border-white/25"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-semibold text-white">
                  Experience B · Apple-Style Lyrics
                </span>
                <span className="rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[9px] font-semibold text-emerald-200">
                  Ready
                </span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-[var(--atmos-text-secondary)]">
                Apple Music-inspired vertical lyric stack with progressive silk word illumination, depth hierarchy, and subtle 3D camera drift.
              </p>
            </button>
          </div>

          {motionPreset === "reference-b-experience" && (
            <div className="mb-3 grid grid-cols-1 gap-3 rounded-xl border border-[rgba(var(--atmos-accent-rgb),0.3)] bg-[rgba(var(--atmos-accent-rgb),0.06)] p-3 md:grid-cols-4">
              <div className="space-y-1.5">
                <span className="block text-[11px] font-medium text-[var(--atmos-text-secondary)]">
                  Camera Drift
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: "still", label: "Still" },
                      { id: "subtle", label: "Subtle" },
                      { id: "cinematic", label: "Cinematic" },
                    ] as ReadonlyArray<{ id: AppleCameraDrift; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateAppleSettings({ cameraDrift: opt.id })}
                      className={`cursor-pointer rounded-lg border px-2 py-1 text-[10px] font-medium ${
                        appleSettings.cameraDrift === opt.id
                          ? "border-[rgba(var(--atmos-accent-rgb),0.7)] bg-[rgba(var(--atmos-accent-rgb),0.22)] text-white"
                          : "border-white/10 bg-white/[0.03] text-[var(--atmos-text-secondary)] hover:text-white"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <span className="block text-[11px] font-medium text-[var(--atmos-text-secondary)]">
                  Word Illumination
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: "silk-glow", label: "Silk Glow" },
                      { id: "crisp-fill", label: "Crisp Fill" },
                    ] as ReadonlyArray<{ id: AppleWordSweepStyle; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateAppleSettings({ wordSweepStyle: opt.id })}
                      className={`cursor-pointer rounded-lg border px-2 py-1 text-[10px] font-medium ${
                        appleSettings.wordSweepStyle === opt.id
                          ? "border-[rgba(var(--atmos-accent-rgb),0.7)] bg-[rgba(var(--atmos-accent-rgb),0.22)] text-white"
                          : "border-white/10 bg-white/[0.03] text-[var(--atmos-text-secondary)] hover:text-white"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <span className="block text-[11px] font-medium text-[var(--atmos-text-secondary)]">
                  Line Spacing
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: "tight", label: "Tight" },
                      { id: "balanced", label: "Balanced" },
                      { id: "airy", label: "Airy" },
                    ] as ReadonlyArray<{ id: AppleLineSpacing; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateAppleSettings({ lineSpacing: opt.id })}
                      className={`cursor-pointer rounded-lg border px-2 py-1 text-[10px] font-medium ${
                        appleSettings.lineSpacing === opt.id
                          ? "border-[rgba(var(--atmos-accent-rgb),0.7)] bg-[rgba(var(--atmos-accent-rgb),0.22)] text-white"
                          : "border-white/10 bg-white/[0.03] text-[var(--atmos-text-secondary)] hover:text-white"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <span className="block text-[11px] font-medium text-[var(--atmos-text-secondary)]">
                  Background Contrast
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: "none", label: "None" },
                      { id: "subtle-scrim", label: "Subtle" },
                      { id: "ambient-wash", label: "Ambient" },
                    ] as ReadonlyArray<{ id: AppleBackgroundContrast; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateAppleSettings({ backgroundContrast: opt.id })}
                      className={`cursor-pointer rounded-lg border px-2 py-1 text-[10px] font-medium ${
                        appleSettings.backgroundContrast === opt.id
                          ? "border-[rgba(var(--atmos-accent-rgb),0.7)] bg-[rgba(var(--atmos-accent-rgb),0.22)] text-white"
                          : "border-white/10 bg-white/[0.03] text-[var(--atmos-text-secondary)] hover:text-white"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {motionPreset === "kinetic-typography" && (
            <div className="mb-3 grid grid-cols-1 gap-3 rounded-xl border border-[rgba(var(--atmos-accent-rgb),0.3)] bg-[rgba(var(--atmos-accent-rgb),0.06)] p-3 md:grid-cols-3">
              <SliderControl
                label="Motion Speed"
                value={kineticSettings.motionSpeed}
                min={0.6}
                max={1.6}
                step={0.05}
                valueLabel={`${kineticSettings.motionSpeed.toFixed(2)}×`}
                onChange={(motionSpeed) => updateKineticSettings({ motionSpeed })}
              />
              <div className="space-y-1.5">
                <span className="block text-[11px] font-medium text-[var(--atmos-text-secondary)]">
                  Transition Style
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: "editorial-snap", label: "Editorial Snap" },
                      { id: "cinematic-drift", label: "Cinematic Drift" },
                      { id: "stagger-burst", label: "Stagger Burst" },
                    ] as ReadonlyArray<{ id: KineticTransitionStyle; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateKineticSettings({ transitionStyle: opt.id })}
                      className={`cursor-pointer rounded-lg border px-2 py-1 text-[10px] font-medium ${
                        kineticSettings.transitionStyle === opt.id
                          ? "border-[rgba(var(--atmos-accent-rgb),0.7)] bg-[rgba(var(--atmos-accent-rgb),0.22)] text-white"
                          : "border-white/10 bg-white/[0.03] text-[var(--atmos-text-secondary)] hover:text-white"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <span className="block text-[11px] font-medium text-[var(--atmos-text-secondary)]">
                  Background Contrast
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: "none", label: "None" },
                      { id: "subtle-scrim", label: "Subtle" },
                      { id: "cinema-vignette", label: "Cinema" },
                    ] as ReadonlyArray<{ id: LyricsBackgroundContrast; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateKineticSettings({ backgroundContrast: opt.id })}
                      className={`cursor-pointer rounded-lg border px-2 py-1 text-[10px] font-medium ${
                        kineticSettings.backgroundContrast === opt.id
                          ? "border-[rgba(var(--atmos-accent-rgb),0.7)] bg-[rgba(var(--atmos-accent-rgb),0.22)] text-white"
                          : "border-white/10 bg-white/[0.03] text-[var(--atmos-text-secondary)] hover:text-white"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1.5">
            {LYRICS_MOTION_PRESETS.map((preset) => {
              const active = motionPreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectPreset(preset.id)}
                  className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    active
                      ? "border-[rgba(var(--atmos-accent-rgb),0.75)] bg-[rgba(var(--atmos-accent-rgb),0.22)] text-white"
                      : "border-[var(--atmos-border-subtle)] bg-white/[0.03] text-[var(--atmos-text-secondary)] hover:text-white"
                  }`}
                >
                  {preset.label}
                  {preset.tier === "peach" ? " · PEACH" : ""}
                </button>
              );
            })}
          </div>
          {displayedPremiumNotice && (
            <div
              role="status"
              className="mt-2 rounded-xl border border-[#E88EAA]/25 bg-[#E88EAA]/[0.07] px-3 py-2 text-[11px] text-[#F4C3CE]"
            >
              {displayedPremiumNotice}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 border-t border-white/[0.07] pt-3.5 md:grid-cols-12 md:items-center">
          <div className="flex flex-wrap items-center gap-4 md:col-span-5">
            <ToggleSwitch label="Focus Blur" checked={blurDepth} onChange={setBlurDepth} />
            <ToggleSwitch label="Word Sweep" checked={wordSweep} onChange={setWordSweep} />
            <ToggleSwitch label="Beat React" checked={beatReactive} onChange={setBeatReactive} />
          </div>

          <div className="md:col-span-4 space-y-2.5">
            <SliderControl
              label="Motion Energy"
              value={motionIntensity}
              min={0.3}
              max={1.6}
              step={0.05}
              valueLabel={`${Math.round(motionIntensity * 100)}%`}
              onChange={setMotionIntensity}
            />
            <SliderControl
              label="Lyrics Scale"
              value={lyricsScale}
              min={0.6}
              max={2.4}
              step={0.05}
              valueLabel={`${Math.round(lyricsScale * 100)}%`}
              onChange={(val) => {
                setLyricsScale(val);
                void onUpdateSettings({ lyricsScale: val });
              }}
            />
            {motionPreset === "star-nodes" && (
              <SliderControl
                label="Star Node Distance"
                value={starNodeSpacing}
                min={0.6}
                max={2.6}
                step={0.1}
                valueLabel={`${Math.round(starNodeSpacing * 100)}%`}
                onChange={(val) => {
                  setStarNodeSpacing(val);
                  void onUpdateSettings({ lyricsStarNodeSpacing: val });
                }}
              />
            )}
          </div>

          <div className="flex items-center justify-end gap-1.5 md:col-span-3">
            {(["compact", "standard", "stage"] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => setSizeScale(sz)}
                className={`cursor-pointer rounded-lg border px-2 py-1 text-[11px] font-medium capitalize ${
                  sizeScale === sz
                    ? "border-[rgba(var(--atmos-accent-rgb),0.6)] bg-[rgba(var(--atmos-accent-rgb),0.2)] text-white"
                    : "border-white/10 bg-white/[0.03] text-[var(--atmos-text-secondary)]"
                }`}
              >
                {sz}
              </button>
            ))}
            <button
              type="button"
              aria-label="Align left"
              onClick={() => {
                setAlignment("left");
                void onUpdateSettings({ lyricsAlignment: "left" });
              }}
              className={`cursor-pointer rounded-lg border p-1.5 ${
                alignment === "left"
                  ? "border-[rgba(var(--atmos-accent-rgb),0.6)] bg-[rgba(var(--atmos-accent-rgb),0.2)] text-white"
                  : "border-white/10 text-[var(--atmos-text-secondary)]"
              }`}
            >
              <AlignLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label="Align center"
              onClick={() => {
                setAlignment("center");
                void onUpdateSettings({ lyricsAlignment: "center" });
              }}
              className={`cursor-pointer rounded-lg border p-1.5 ${
                alignment === "center"
                  ? "border-[rgba(var(--atmos-accent-rgb),0.6)] bg-[rgba(var(--atmos-accent-rgb),0.2)] text-white"
                  : "border-white/10 text-[var(--atmos-text-secondary)]"
              }`}
            >
              <AlignCenter className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label="Align right"
              onClick={() => {
                setAlignment("right");
                void onUpdateSettings({ lyricsAlignment: "right" });
              }}
              className={`cursor-pointer rounded-lg border p-1.5 ${
                alignment === "right"
                  ? "border-[rgba(var(--atmos-accent-rgb),0.6)] bg-[rgba(var(--atmos-accent-rgb),0.2)] text-white"
                  : "border-white/10 text-[var(--atmos-text-secondary)]"
              }`}
            >
              <AlignRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Interactive Desktop Screen Position & Layout Pad */}
        <div className="grid grid-cols-1 items-center gap-4 border-t border-white/[0.08] pt-4 md:grid-cols-12">
          <div className="md:col-span-5 space-y-1.5">
            <div className="flex items-center justify-between text-[12px]">
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--atmos-text-primary)]">
                <Move className="h-3.5 w-3.5 text-[var(--atmos-highlight)]" />
                On-Screen Lyrics Placement
              </span>
              <span className="font-mono text-[11px] text-[var(--atmos-text-secondary)]">
                X {Math.round(lyricsPosX)}% · Y {Math.round(lyricsPosY)}%
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1 pt-1">
              {[
                { label: "Top-L", x: 18, y: 20, align: "left" as const },
                { label: "Top", x: 50, y: 20, align: "center" as const },
                { label: "Top-R", x: 82, y: 20, align: "right" as const },
                { label: "Mid-L", x: 18, y: 50, align: "left" as const },
                { label: "Center", x: 50, y: 50, align: "center" as const },
                { label: "Mid-R", x: 82, y: 50, align: "right" as const },
                { label: "Bot-L", x: 18, y: 80, align: "left" as const },
                { label: "Bottom", x: 50, y: 80, align: "center" as const },
                { label: "Bot-R", x: 82, y: 80, align: "right" as const },
              ].map((anchor) => {
                const isMatch =
                  Math.abs(lyricsPosX - anchor.x) < 4 && Math.abs(lyricsPosY - anchor.y) < 4;
                return (
                  <button
                    key={anchor.label}
                    type="button"
                    onClick={() => {
                      setLyricsPosX(anchor.x);
                      setLyricsPosY(anchor.y);
                      setAlignment(anchor.align);
                      void onUpdateSettings({
                        lyricsPosX: anchor.x,
                        lyricsPosY: anchor.y,
                        lyricsAlignment: anchor.align,
                      });
                    }}
                    className={`cursor-pointer rounded-lg border py-1 text-[10px] font-medium transition-colors ${
                      isMatch
                        ? "border-[rgba(var(--atmos-accent-rgb),0.6)] bg-[rgba(var(--atmos-accent-rgb),0.2)] text-white"
                        : "border-white/10 bg-white/[0.03] text-[var(--atmos-text-secondary)] hover:text-white"
                    }`}
                  >
                    {anchor.label}
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <SliderControl
                label="Horizontal X"
                value={lyricsPosX}
                min={8}
                max={92}
                step={1}
                valueLabel={`${Math.round(lyricsPosX)}%`}
                onChange={(val) => {
                  setLyricsPosX(val);
                  void onUpdateSettings({ lyricsPosX: val });
                }}
              />
              <SliderControl
                label="Vertical Y"
                value={lyricsPosY}
                min={12}
                max={88}
                step={1}
                valueLabel={`${Math.round(lyricsPosY)}%`}
                onChange={(val) => {
                  setLyricsPosY(val);
                  void onUpdateSettings({ lyricsPosY: val });
                }}
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setLyricsPosX(50);
                setLyricsPosY(50);
                setLyricsScale(1.0);
                setAlignment("center");
                void onUpdateSettings({
                  lyricsPosX: 50,
                  lyricsPosY: 50,
                  lyricsScale: 1.0,
                  lyricsAlignment: "center",
                });
              }}
              className="mt-1 cursor-pointer rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] text-[var(--atmos-text-secondary)] hover:text-white"
            >
              Reset Position &amp; Scale
            </button>
          </div>

          <div className="md:col-span-7 space-y-3">
            <div
              ref={padRef}
              role="slider"
              aria-label="Screen lyrics placement pad"
              aria-valuetext={`X ${Math.round(lyricsPosX)}%, Y ${Math.round(lyricsPosY)}%`}
              tabIndex={0}
              onPointerDown={(e) => {
                const updateFromEvent = (clientX: number, clientY: number) => {
                  const rect = padRef.current?.getBoundingClientRect();
                  if (!rect || rect.width <= 0 || rect.height <= 0) return null;
                  const nx = Math.round(
                    Math.max(8, Math.min(92, ((clientX - rect.left) / rect.width) * 100)),
                  );
                  const ny = Math.round(
                    Math.max(12, Math.min(88, ((clientY - rect.top) / rect.height) * 100)),
                  );
                  setLyricsPosX(nx);
                  setLyricsPosY(ny);
                  return { nx, ny };
                };
                const initial = updateFromEvent(e.clientX, e.clientY);
                let latest = initial;
                const onMove = (mv: PointerEvent) => {
                  latest = updateFromEvent(mv.clientX, mv.clientY) ?? latest;
                };
                const onUp = () => {
                  window.removeEventListener("pointermove", onMove);
                  window.removeEventListener("pointerup", onUp);
                  if (latest) {
                    void onUpdateSettings({ lyricsPosX: latest.nx, lyricsPosY: latest.ny });
                  }
                };
                window.addEventListener("pointermove", onMove);
                window.addEventListener("pointerup", onUp);
              }}
              className="relative h-24 w-full cursor-crosshair overflow-hidden rounded-xl border border-white/12 bg-[radial-gradient(circle_at_50%_50%,rgba(var(--atmos-accent-rgb),0.12),rgba(0,0,0,0.45))]"
            >
              <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-white/10" />
              <div className="pointer-events-none absolute inset-y-0 left-1/2 border-l border-dashed border-white/10" />
              <div
                style={{
                  left: `${lyricsPosX}%`,
                  top: `${lyricsPosY}%`,
                  transform: `translate(-${lyricsPosX}%, -${lyricsPosY}%)`,
                }}
                className="pointer-events-none absolute flex items-center gap-1.5 rounded-lg border border-[rgba(var(--atmos-accent-rgb),0.7)] bg-[rgba(var(--atmos-accent-rgb),0.26)] px-2.5 py-1 text-[10px] font-semibold text-white shadow-[0_0_16px_rgba(var(--atmos-accent-rgb),0.45)]"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-white" />
                Lyrics ({Math.round(lyricsScale * 100)}%)
              </div>
            </div>

            {onSaveWidget && (
              <div className="rounded-xl border border-white/10 bg-white/[0.025] p-2.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="font-medium text-white/85">Screen Glass Widgets alongside Lyrics</span>
                  <button
                    type="button"
                    onClick={() =>
                      void onUpdateSettings({ wallpaperShowWidgets: !settings.wallpaperShowWidgets })
                    }
                    className={`cursor-pointer rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                      settings.wallpaperShowWidgets
                        ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
                        : "border-white/12 bg-white/[0.04] text-[var(--atmos-text-secondary)] hover:text-white"
                    }`}
                  >
                    {settings.wallpaperShowWidgets ? "Widgets Shown" : "Widgets Hidden"}
                  </button>
                </div>
                <div className="flex flex-wrap gap-1">
                  {snapshot.widgets
                    .filter((w) => w.kind !== "lyrics-sync")
                    .map((w) => (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => void onSaveWidget({ ...w, visible: !w.visible })}
                        className={`cursor-pointer rounded-lg border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                          w.visible
                            ? "border-[rgba(var(--atmos-accent-rgb),0.55)] bg-[rgba(var(--atmos-accent-rgb),0.2)] text-white"
                            : "border-white/10 bg-white/[0.02] text-[var(--atmos-text-secondary)] hover:text-white"
                        }`}
                      >
                        {w.title}
                      </button>
                    ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </GlassSurface>

      {/* Main Frosted Lyrics Stage */}
      <GlassSurface className="relative overflow-hidden p-0">
        {media.artworkDataUrl && (
          <img
            src={media.artworkDataUrl}
            alt=""
            className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-20 blur-3xl"
          />
        )}

        <div className="relative flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] bg-black/25 px-5 py-3">
          <div className="flex min-w-0 items-center gap-3">
            {media.artworkDataUrl ? (
              <img
                src={media.artworkDataUrl}
                alt={session?.album || session?.title || "Artwork"}
                className="h-9 w-9 rounded-lg border border-white/15 object-cover"
              />
            ) : (
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/[0.06] text-[var(--atmos-highlight)]">
                <Disc3 className="h-4 w-4" />
              </div>
            )}
            <div className="min-w-0">
              <div className="truncate text-[13px] font-semibold text-white">
                {session?.title || "No active track"}
              </div>
              <div className="truncate text-[11px] text-[var(--atmos-text-secondary)]">
                {session
                  ? [session.artist, formatFriendlyAppName(session.appId)].filter(Boolean).join(" · ")
                  : "Start playback in Spotify, browser, or VLC"}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {record && (
              <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-black/35 px-2 py-1 text-[11px] font-mono">
                <Clock className="h-3 w-3 text-[var(--atmos-text-secondary)]" />
                <button
                  type="button"
                  onClick={() => void setOffsetMs(record.offsetMs - 200)}
                  className="cursor-pointer px-1 text-[var(--atmos-text-secondary)] hover:text-white"
                >
                  -0.2s
                </button>
                <span className="min-w-[46px] text-center text-white">
                  {record.offsetMs >= 0 ? `+${(record.offsetMs / 1000).toFixed(1)}s` : `${(record.offsetMs / 1000).toFixed(1)}s`}
                </span>
                <button
                  type="button"
                  onClick={() => void setOffsetMs(record.offsetMs + 200)}
                  className="cursor-pointer px-1 text-[var(--atmos-text-secondary)] hover:text-white"
                >
                  +0.2s
                </button>
              </div>
            )}

            {session && snapshot.runtime.isTauri && (
              <button
                type="button"
                disabled={loading}
                onClick={() => void lookupOnline()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.06] px-2.5 py-1 text-[11px] font-medium text-white hover:border-[rgba(var(--atmos-accent-rgb),0.6)] disabled:opacity-50"
              >
                <Globe className="h-3 w-3" />
                Lookup LRCLIB
              </button>
            )}

            {session && (
              <button
                type="button"
                aria-label={isPlaying ? "Pause" : "Play"}
                onClick={() => void onControlMedia(isPlaying ? "pause" : "play")}
                className="cursor-pointer rounded-lg bg-[var(--atmos-accent)] p-1.5 text-white hover:opacity-90"
              >
                {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              </button>
            )}
          </div>
        </div>

        <div className="relative">
          {parsed ? (
            <LyricsStage
              accentHex={settings.lyricsAccentColor}
              parsed={parsed}
              motionPreset={motionPreset}
              clockAnchor={clockAnchor}
              getPlaybackMs={getPlaybackMs}
              blurDepth={blurDepth}
              wordSweep={wordSweep}
              beatReactive={beatReactive}
              motionIntensity={motionIntensity}
              starNodeSpacing={starNodeSpacing}
              scaleMultiplier={lyricsScale}
              posX={lyricsPosX}
              posY={lyricsPosY}
              sizeScale={sizeScale}
              alignment={alignment}
              reducedMotion={settings.reducedMotion}
              motionBlurEnabled={settings.motionBlurEnabled}
              qualityProfile={settings.qualityProfile}
              kineticSettings={kineticSettings}
              appleSettings={appleSettings}
              suspended={windowSuspended}
            />
          ) : (
            <div className="flex h-[430px] flex-col items-center justify-center gap-3 px-6 text-center">
              <Music2 className="h-7 w-7 text-[var(--atmos-text-muted)]" />
              <div className="max-w-md text-[13px] text-[var(--atmos-text-secondary)]">
                {loading
                  ? "Searching lyrics..."
                  : statusMessage ?? "Import a .lrc file or lookup LRCLIB for the current track."}
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditorOpen(true)}
                  className="cursor-pointer rounded-xl border border-white/15 bg-white/[0.06] px-3.5 py-1.5 text-[12px] font-medium text-white hover:border-[rgba(var(--atmos-accent-rgb),0.6)]"
                >
                  Paste or Import .lrc
                </button>
                {session && snapshot.runtime.isTauri && (
                  <button
                    type="button"
                    onClick={() => void lookupOnline()}
                    className="cursor-pointer rounded-xl bg-[var(--atmos-accent)] px-3.5 py-1.5 text-[12px] font-medium text-white hover:opacity-90"
                  >
                    Search LRCLIB
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </GlassSurface>

      {/* LRC Importer & Interactive Tap-to-Sync Studio */}
      {editorOpen && (
        <GlassSurface className="space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-[13px] font-semibold text-white">Lyrics Editor & Sync</div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1 text-[11px] font-medium text-[var(--atmos-text-primary)] hover:border-[rgba(var(--atmos-accent-rgb),0.6)]">
                <Upload className="h-3 w-3" />
                Open .lrc / .txt
                <input
                  type="file"
                  accept=".lrc,.txt"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleImportFile(f);
                  }}
                  className="hidden"
                />
              </label>

              <button
                type="button"
                onClick={tapSyncActive ? () => setTapSyncActive(false) : startTapSync}
                className={`cursor-pointer rounded-lg border px-3 py-1 text-[11px] font-medium ${
                  tapSyncActive
                    ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-200"
                    : "border-white/15 bg-white/[0.04] text-white"
                }`}
              >
                {tapSyncActive ? "Stop Tap Sync" : "Tap to Sync Time"}
              </button>

              {record && (
                <button
                  type="button"
                  onClick={() => void deleteCurrentLyrics()}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] text-[var(--atmos-text-secondary)] hover:text-amber-300"
                >
                  <Trash2 className="h-3 w-3" />
                  Clear
                </button>
              )}
            </div>
          </div>

          {tapSyncActive && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[rgba(var(--atmos-accent-rgb),0.45)] bg-[rgba(var(--atmos-accent-rgb),0.14)] px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="text-[11px] text-[var(--atmos-highlight)]">
                  Line {tapIndex + 1} of {tapLines.length}
                </div>
                <div className="truncate text-[14px] font-semibold text-white">
                  {tapLines[tapIndex] ?? "Done"}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={stampNextLine}
                  className="cursor-pointer rounded-lg bg-[var(--atmos-accent)] px-3.5 py-1.5 text-[12px] font-medium text-white"
                >
                  Stamp Now (Space)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTapIndex(0);
                    setTapStamps(new Array<number | null>(tapLines.length).fill(null));
                  }}
                  className="cursor-pointer rounded-lg border border-white/15 p-1.5 text-[var(--atmos-text-secondary)] hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          <textarea
            rows={7}
            value={editorText}
            onChange={(e) => setEditorText(e.target.value)}
            placeholder="[00:12.00]Paste LRC or plain lyrics here..."
            className="w-full rounded-xl border border-[var(--atmos-border-subtle)] bg-black/45 p-3 font-mono text-[12px] text-[var(--atmos-text-primary)] outline-none focus:border-[var(--atmos-accent)]"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-[11px] text-[var(--atmos-text-secondary)]">
              {editorStatus ?? ""}
            </span>
            <button
              type="button"
              disabled={!session?.title || editorText.trim().length === 0}
              onClick={() => void handleSaveEditor()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--atmos-accent)] px-4 py-1.5 text-[12px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              <Save className="h-3.5 w-3.5" />
              Save Lyrics
            </button>
          </div>
        </GlassSurface>
      )}

      {/* Fullscreen Spatial Lyrics Stage */}
      {fullscreen && (
        <div className="fixed inset-0 z-50 overflow-hidden bg-[#09090B]">
          <div className="pointer-events-none absolute inset-0">
            <SceneCanvas
              sceneId={snapshot.scene.activeSceneId}
              intensity={snapshot.scene.intensity}
              speed={snapshot.scene.speed ?? 1.0}
              qualityProfile={settings.qualityProfile}
              reducedMotion={settings.reducedMotion}
              accentHex={activeTheme?.colors.accent}
              highlightHex={activeTheme?.colors.highlight}
              paletteOverride={
                snapshot.scene.albumArtTint ? snapshot.scene.extractedPalette : null
              }
              pulseActive={snapshot.pulse.status === "active"}
            />
          </div>

          <CoverArtWallpaperEffect
            artworkDataUrl={media.artworkDataUrl}
            styleMode={settings.wallpaperCoverStyle ?? "none"}
            reducedMotion={settings.reducedMotion}
            suspended={windowSuspended}
            motionDirection={settings.wallpaperMotionDirection}
            accentColor={settings.wallpaperAccentColor}
          />

          <div className="relative z-10 flex h-full w-full flex-col bg-black/20">
            {settings.wallpaperShowWidgets &&
              snapshot.widgets
                .filter((w) => w.visible && w.kind !== "lyrics-sync")
                .map((widget) => (
                  <div
                    key={widget.id}
                    style={{
                      position: "fixed",
                      left: `${Math.max(2, Math.min(82, (widget.x / 680) * 100))}%`,
                      top: `${Math.max(2, Math.min(82, (widget.y / 480) * 100))}%`,
                      width: `${widget.width}px`,
                      maxWidth: "calc(100vw - 40px)",
                      height: `${widget.height}px`,
                      zIndex: 25,
                    }}
                  >
                    <WidgetRenderer
                      widget={widget}
                      media={media}
                      pulse={snapshot.pulse}
                      activeSceneId={snapshot.scene.activeSceneId}
                      onSelectScene={(id) => onSelectScene?.(id)}
                      onControlMedia={(action) => void onControlMedia(action)}
                      compact
                      suspended={windowSuspended}
                      reducedMotion={settings.reducedMotion}
                      motionPreset={motionPreset}
                    />
                  </div>
                ))}
            {parsed ? (
              <LyricsStage
              accentHex={settings.lyricsAccentColor}
                parsed={parsed}
                motionPreset={motionPreset}
                clockAnchor={clockAnchor}
                getPlaybackMs={getPlaybackMs}
                blurDepth={blurDepth}
                wordSweep={wordSweep}
                beatReactive={beatReactive}
                motionIntensity={motionIntensity}
                starNodeSpacing={starNodeSpacing}
                scaleMultiplier={lyricsScale}
                posX={lyricsPosX}
                posY={lyricsPosY}
                sizeScale="stage"
                alignment={alignment}
                desktopOneByOne
                reducedMotion={settings.reducedMotion}
                motionBlurEnabled={settings.motionBlurEnabled}
                qualityProfile={settings.qualityProfile}
                kineticSettings={kineticSettings}
                appleSettings={appleSettings}
                suspended={windowSuspended}
                fullscreen
              />
            ) : (
              <div className="flex flex-1 items-center justify-center text-[15px] text-white/60">
                {session?.title ? "No lyrics loaded for current track" : "No active media session"}
              </div>
            )}

            <div className="pointer-events-none fixed inset-x-0 bottom-6 flex justify-center px-6">
              <div className="atmos-glass pointer-events-auto flex flex-wrap items-center gap-2.5 rounded-2xl px-4 py-2.5">
                {LYRICS_MOTION_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPreset(preset.id)}
                    className={`cursor-pointer rounded-lg px-2 py-1 text-[11px] font-medium transition-colors ${
                      motionPreset === preset.id
                        ? "bg-[rgba(var(--atmos-accent-rgb),0.3)] text-white"
                        : "text-[var(--atmos-text-secondary)] hover:text-white"
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}

                <div className="h-4 w-px bg-white/15" />

                {session && (
                  <button
                    type="button"
                    onClick={() => void onControlMedia(isPlaying ? "pause" : "play")}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-medium text-white"
                  >
                    {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    <span className="max-w-[140px] truncate">{session.title}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void setFullscreenStage(false)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/15 bg-black/35 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-white/10"
                >
                  <Minimize2 className="h-3.5 w-3.5" />
                  Exit
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
