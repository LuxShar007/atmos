import { useEffect, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { AppWindow, ArrowDown, ArrowUp, Download, Eye, EyeOff, LayoutGrid, Lock, Monitor, RotateCcw, Save, Upload } from "lucide-react";
import { GlassSurface } from "@/components/GlassSurface";
import { SectionHeader } from "@/components/SectionHeader";
import { SliderControl } from "@/components/SliderControl";
import { ToggleSwitch } from "@/components/ToggleSwitch";
import { WidgetRenderer } from "@/features/widgets/WidgetRenderer";
import { FREE_WIDGETS } from "@/lib/entitlements";
import {
  readArtistSpotlightSide,
  writeArtistSpotlightSide,
  type ArtistSpotlightSide,
} from "@/lib/artistSpotlightCache";
import { RETRO_DEFAULTS } from "@/lib/retroAnalyzer";
import { setFocusTimerDurationMinutes } from "@/lib/focusTimerStore";
import { clamp } from "@/lib/formatters";
import {
  computeAlignmentGuides,
  exportLayoutJson,
  GRID_SPACING_OPTIONS,
  parseImportedLayoutJson,
  readGridSnapEnabled,
  readGridSpacing,
  readSavedLayouts,
  readWidgetOverrides,
  snapToGrid,
  WIDGET_SIZE_DIMENSIONS,
  writeGridSnapEnabled,
  writeGridSpacing,
  writeSavedLayouts,
  writeWidgetOverrides,
  type DesktopWidgetLayoutPreset,
  type WidgetSizePreset,
  type WidgetVisualOverride,
} from "@/lib/widgetLayouts";
import {
  CURATED_4K_WALLPAPERS,
  WALLPAPER_CATEGORIES,
  type WallpaperCategory,
} from "@/lib/wallpaperCatalog";
import { listMonitors } from "@/services/tauriBridge";
import type {
  AliveMotionSource,
  AppSettings,
  MediaCommandAction,
  MediaState,
  MonitorInfo,
  PulseState,
  SceneId,
  ScreenEdgeLightMode,
  WallpaperCoverStyle,
  WallpaperShowcaseMode,
  WallpaperMotionDirection,
  WidgetConfig,
  WidgetKind,
} from "@/types/contracts";

const WIDGET_SUB_OPTIONS: Partial<
  Record<WidgetKind, ReadonlyArray<{ id: string; label: string }>>
> = {
  "now-playing": [
    { id: "standard", label: "Standard" },
    { id: "compact", label: "Compact" },
    { id: "art-focus", label: "Art Focus" },
    { id: "apple-pill", label: "Apple Pill" },
  ],
  "album-artwork": [
    { id: "card", label: "Card" },
    { id: "vinyl", label: "Vinyl" },
    { id: "bleed", label: "Full" },
  ],
  "ambient-clock": [
    { id: "analog", label: "Water Ripple Analog" },
    { id: "orbital", label: "Orbital" },
    { id: "24h", label: "24-Hour" },
    { id: "12h", label: "12-Hour" },
    { id: "seconds", label: "Seconds" },
    { id: "minimal", label: "Minimal" },
    { id: "macos-lock", label: "macOS" },
    { id: "flip", label: "Flip" },
    { id: "editorial", label: "Editorial" },
    { id: "world", label: "World" },
  ],
  "calendar-agenda": [
    { id: "month", label: "Month" },
    { id: "agenda", label: "Agenda" },
    { id: "editorial", label: "Editorial" },
  ],
  "system-hud": [
    { id: "compact", label: "Compact" },
    { id: "detailed", label: "Detailed" },
  ],
  battery: [
    { id: "compact", label: "Compact" },
    { id: "detailed", label: "Detailed" },
  ],
  "audio-waveform": [
    { id: "bars", label: "Bars" },
    { id: "mirror", label: "Mirror" },
    { id: "dots", label: "Dots" },
  ],
  "scene-switcher": [
    { id: "grid", label: "Grid" },
    { id: "row", label: "Row" },
  ],
  "lyrics-sync": [
    { id: "dual", label: "Dual" },
    { id: "single", label: "Single" },
  ],
};

interface WidgetsPageProps {
  widgets: WidgetConfig[];
  settings: AppSettings;
  media: MediaState;
  pulse: PulseState;
  activeSceneId: SceneId;
  onSaveWidget: (widget: WidgetConfig) => Promise<void>;
  onResetWidgets: () => Promise<void>;
  onSelectScene: (sceneId: SceneId) => void;
  onControlMedia: (action: MediaCommandAction) => void;
  onToggleCompanion: (visible?: boolean) => Promise<void>;
  onToggleWallpaper: (enabled?: boolean) => Promise<void>;
  onToggleLockscreen: () => Promise<void>;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
}

export function WidgetsPage({
  widgets,
  settings,
  media,
  pulse,
  activeSceneId,
  onSaveWidget,
  onResetWidgets,
  onSelectScene,
  onControlMedia,
  onToggleCompanion,
  onToggleWallpaper,
  onToggleLockscreen,
  onUpdateSettings,
}: WidgetsPageProps) {
  const [selectedId, setSelectedId] = useState<string>(widgets[0]?.id ?? "w-now-playing");
  const [monitors, setMonitors] = useState<MonitorInfo[]>([]);
  const [gridSnap, setGridSnap] = useState<boolean>(() => readGridSnapEnabled());
  const [gridSpacing, setGridSpacing] = useState<number>(() => readGridSpacing());
  const [previewMode, setPreviewMode] = useState<"expanded" | "compact">("expanded");
  const [activeGuides, setActiveGuides] = useState<{ x: number | null; y: number | null }>({
    x: null,
    y: null,
  });
  const [spotlightSide, setSpotlightSide] = useState<ArtistSpotlightSide>(() =>
    readArtistSpotlightSide(),
  );
  const [overrides, setOverrides] = useState<Record<string, WidgetVisualOverride>>(() =>
    readWidgetOverrides(),
  );
  const [savedLayouts, setSavedLayouts] = useState<DesktopWidgetLayoutPreset[]>(() =>
    readSavedLayouts(),
  );
  const [layoutName, setLayoutName] = useState("Studio Setup");
  const [layoutStatus, setLayoutStatus] = useState<string | null>(null);
  const [wallpaperCat, setWallpaperCat] = useState<WallpaperCategory>("all");
  const [widgetCat, setWidgetCat] = useState<"all" | "media" | "productivity" | "system">("all");
  const layoutImportRef = useRef<HTMLInputElement | null>(null);

  const updateOverride = (widgetId: string, patch: Partial<WidgetVisualOverride>) => {
    setOverrides((prev) => {
      const next = {
        ...prev,
        [widgetId]: { ...prev[widgetId], ...patch },
      };
      writeWidgetOverrides(next);
      return next;
    });
  };
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const selected = widgets.find((w) => w.id === selectedId) ?? widgets[0] ?? null;

  useEffect(() => {
    void listMonitors().then(setMonitors).catch(() => {});
  }, []);

  const handleDragStart = (widget: WidgetConfig, e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest("button, input, select, [data-resize-handle='true']")) return;
    e.preventDefault();
    setSelectedId(widget.id);

    const startX = e.clientX;
    const startY = e.clientY;
    const originX = widget.x;
    const originY = widget.y;

    const handleMove = (moveEvent: PointerEvent) => {
      const bounds = canvasRef.current?.getBoundingClientRect();
      const canvasW = bounds?.width ?? 760;
      const canvasH = bounds?.height ?? 470;
      const maxX = Math.max(0, canvasW - widget.width);
      const maxY = Math.max(0, canvasH - widget.height);
      const rawX = Math.round(clamp(originX + (moveEvent.clientX - startX), 8, maxX));
      const rawY = Math.round(clamp(originY + (moveEvent.clientY - startY), 8, maxY));
      const aligned = computeAlignmentGuides(
        widget.id,
        rawX,
        rawY,
        widget.width,
        widget.height,
        canvasW,
        canvasH,
        widgets,
      );
      setActiveGuides({ x: aligned.guideX, y: aligned.guideY });
      const el = document.getElementById(`widget-preview-${widget.id}`);
      if (el) {
        el.style.left = `${aligned.x}px`;
        el.style.top = `${aligned.y}px`;
      }
    };

    const handleUp = (upEvent: PointerEvent) => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      setActiveGuides({ x: null, y: null });
      const bounds = canvasRef.current?.getBoundingClientRect();
      const canvasW = bounds?.width ?? 760;
      const canvasH = bounds?.height ?? 470;
      const maxX = Math.max(0, canvasW - widget.width);
      const maxY = Math.max(0, canvasH - widget.height);
      const rawX = Math.round(clamp(originX + (upEvent.clientX - startX), 8, maxX));
      const rawY = Math.round(clamp(originY + (upEvent.clientY - startY), 8, maxY));
      const aligned = computeAlignmentGuides(
        widget.id,
        rawX,
        rawY,
        widget.width,
        widget.height,
        canvasW,
        canvasH,
        widgets,
      );
      const nextX = aligned.guideX !== null ? aligned.x : snapToGrid(aligned.x, gridSpacing, gridSnap);
      const nextY = aligned.guideY !== null ? aligned.y : snapToGrid(aligned.y, gridSpacing, gridSnap);
      if (nextX !== originX || nextY !== originY) {
        void onSaveWidget({ ...widget, x: nextX, y: nextY });
      }
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
  };

  const handleResizeStart = (widget: WidgetConfig, e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.preventDefault();
    setSelectedId(widget.id);
    const startX = e.clientX;
    const startY = e.clientY;
    const originW = widget.width;
    const originH = widget.height;

    const handleMove = (moveEvent: PointerEvent) => {
      const nextW = Math.round(clamp(originW + (moveEvent.clientX - startX), 140, 460));
      const nextH = Math.round(clamp(originH + (moveEvent.clientY - startY), 84, 280));
      const el = document.getElementById(`widget-preview-${widget.id}`);
      if (el) {
        el.style.width = `${nextW}px`;
        el.style.height = `${nextH}px`;
      }
    };

    const handleUp = (upEvent: PointerEvent) => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      const nextW = Math.round(clamp(originW + (upEvent.clientX - startX), 140, 460));
      const nextH = Math.round(clamp(originH + (upEvent.clientY - startY), 84, 280));
      if (nextW !== originW || nextH !== originH) {
        void onSaveWidget({ ...widget, width: nextW, height: nextH });
      }
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
  };

  const handleAutoArrange = async () => {
    const visibleList = widgets.filter((w) => w.visible);
    const colWidth = 304;
    const rowHeight = 128;
    const gapX = 20;
    const gapY = 18;
    const marginX = 20;
    const marginY = 20;

    await Promise.all(
      visibleList.map((w, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        return onSaveWidget({
          ...w,
          x: marginX + col * (colWidth + gapX),
          y: marginY + row * (rowHeight + gapY),
          width: colWidth,
          height: rowHeight,
        });
      }),
    );
  };

  const setDesktopWidgets = async (enabled: boolean) => {
    if (!enabled) {
      await onUpdateSettings({ wallpaperShowWidgets: false });
      return;
    }

    const hasVisibleFreeWidget = widgets.some((widget) => widget.visible && FREE_WIDGETS.has(widget.kind));
    if (!hasVisibleFreeWidget) {
      const starterKinds = new Set<WidgetKind>(["now-playing", "album-artwork", "ambient-clock"]);
      await Promise.all(
        widgets
          .filter((widget) => starterKinds.has(widget.kind) && FREE_WIDGETS.has(widget.kind))
          .map((widget) => onSaveWidget({ ...widget, visible: true })),
      );
    }

    await onUpdateSettings({ wallpaperShowWidgets: true });
    if (!settings.desktopWallpaperEnabled) {
      await onToggleWallpaper(true);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Widgets"
        action={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleAutoArrange()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--atmos-border-subtle)] bg-white/[0.03] px-3 py-1.5 text-[12px] font-medium text-[var(--atmos-text-secondary)] hover:text-white"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Auto Arrange
            </button>
            <button
              type="button"
              onClick={() => void onResetWidgets()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--atmos-border-subtle)] bg-white/[0.03] px-3 py-1.5 text-[12px] font-medium text-[var(--atmos-text-secondary)] hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restore Default
            </button>
            <button
              type="button"
              onClick={() => void onToggleCompanion()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[rgba(var(--atmos-accent-rgb),0.45)] bg-[rgba(var(--atmos-accent-rgb),0.18)] px-3.5 py-1.5 text-[12px] font-medium text-[var(--atmos-highlight)] hover:bg-[rgba(var(--atmos-accent-rgb),0.28)]"
            >
              <AppWindow className="h-3.5 w-3.5" />
              {settings.companionVisible ? "Hide Companion" : "Show Companion"}
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <GlassSurface className="xl:col-span-8 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-[12px] font-medium text-[var(--atmos-text-primary)]">
                Desktop Setup
              </span>
              <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] text-white/55">
                {widgets.filter((w) => w.visible).length} active
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setPreviewMode((prev) => (prev === "expanded" ? "compact" : "expanded"))
                }
                className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                  previewMode === "compact"
                    ? "border-[rgba(var(--atmos-accent-rgb),0.45)] bg-[rgba(var(--atmos-accent-rgb),0.15)] text-[#B8A9FF]"
                    : "border-white/12 bg-white/[0.04] text-[var(--atmos-text-secondary)] hover:text-white"
                }`}
              >
                Preview: {previewMode === "compact" ? "Compact" : "Expanded"}
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = !gridSnap;
                  setGridSnap(next);
                  writeGridSnapEnabled(next);
                }}
                className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                  gridSnap
                    ? "border-[rgba(var(--atmos-accent-rgb),0.45)] bg-[rgba(var(--atmos-accent-rgb),0.15)] text-[#B8A9FF]"
                    : "border-white/12 bg-white/[0.04] text-[var(--atmos-text-secondary)] hover:text-white"
                }`}
              >
                Grid: {gridSnap ? `${gridSpacing}px` : "Off"}
              </button>
              {gridSnap && (
                <button
                  type="button"
                  title="Cycle grid spacing"
                  onClick={() => {
                    const idx = GRID_SPACING_OPTIONS.indexOf(
                      gridSpacing as (typeof GRID_SPACING_OPTIONS)[number],
                    );
                    const next =
                      GRID_SPACING_OPTIONS[(idx + 1) % GRID_SPACING_OPTIONS.length] ?? 12;
                    setGridSpacing(next);
                    writeGridSpacing(next);
                  }}
                  className="cursor-pointer rounded-full border border-white/12 bg-white/[0.03] px-2 py-0.5 text-[10px] text-white/65 hover:text-white"
                >
                  Step
                </button>
              )}
              <button
                type="button"
                onClick={() => void setDesktopWidgets(!settings.wallpaperShowWidgets)}
                className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                  settings.wallpaperShowWidgets
                    ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-200"
                    : "border-white/12 bg-white/[0.04] text-[var(--atmos-text-secondary)] hover:text-white"
                }`}
              >
                Desktop Widgets: {settings.wallpaperShowWidgets ? "On" : "Off"}
              </button>
              <button
                type="button"
                onClick={() => {
                  const nextEdit = !settings.wallpaperEditMode;
                  if (nextEdit) {
                    void setDesktopWidgets(true);
                  }
                  void onUpdateSettings({ wallpaperEditMode: nextEdit });
                }}
                className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                  settings.wallpaperEditMode
                    ? "border-[#9D7BFF]/65 bg-[#9D7BFF]/25 text-white"
                    : "border-white/12 bg-white/[0.04] text-[var(--atmos-text-secondary)] hover:text-white"
                }`}
              >
                {settings.wallpaperEditMode ? "Done Dragging" : "Drag on Screen"}
              </button>
            </div>
          </div>

          <div
            ref={canvasRef}
            style={
              gridSnap
                ? {
                    backgroundImage: `radial-gradient(circle, rgba(255,255,255,0.08) 1px, transparent 1px)`,
                    backgroundSize: `${gridSpacing}px ${gridSpacing}px`,
                  }
                : undefined
            }
            className="relative h-[470px] w-full overflow-hidden rounded-xl border border-[var(--atmos-border-subtle)] bg-[#08090D]"
          >
            {activeGuides.x !== null && (
              <div
                aria-hidden="true"
                style={{ left: `${activeGuides.x}px` }}
                className="pointer-events-none absolute inset-y-0 z-30 w-px bg-[#9D7BFF]/75"
              />
            )}
            {activeGuides.y !== null && (
              <div
                aria-hidden="true"
                style={{ top: `${activeGuides.y}px` }}
                className="pointer-events-none absolute inset-x-0 z-30 h-px bg-[#9D7BFF]/75"
              />
            )}
            {widgets.every((w) => !w.visible) && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-6 text-center">
                <LayoutGrid className="h-6 w-6 text-[var(--atmos-text-muted)]" />
                <div className="text-[13px] font-medium text-[var(--atmos-text-primary)]">
                  Widgets are off by default
                </div>
                <p className="max-w-xs text-[11px] text-[var(--atmos-text-secondary)]">
                  Toggle any widget component on the right to preview, resize, and drag it onto your layout.
                </p>
              </div>
            )}
            {widgets
              .filter((w) => w.visible)
              .map((widget) => (
                <div
                  key={widget.id}
                  id={`widget-preview-${widget.id}`}
                  onPointerDown={(e) => handleDragStart(widget, e)}
                  style={{
                    left: `${widget.x}px`,
                    top: `${widget.y}px`,
                    width: previewMode === "compact" ? "196px" : `${widget.width}px`,
                    height: previewMode === "compact" ? "48px" : `${widget.height}px`,
                    zIndex: overrides[widget.id]?.zIndex ?? 1,
                  }}
                  className={`absolute cursor-grab active:cursor-grabbing rounded-2xl transition-shadow ${
                    selected?.id === widget.id
                      ? "ring-2 ring-[var(--atmos-accent)]"
                      : "hover:ring-1 hover:ring-white/25"
                  }`}
                >
                  <WidgetRenderer
                    qualityProfile={settings.qualityProfile}
                    widget={widget}
                    media={media}
                    pulse={pulse}
                    activeSceneId={activeSceneId}
                    onSelectScene={onSelectScene}
                    onControlMedia={onControlMedia}
                    compact={previewMode === "compact"}
                    reducedMotion={settings.reducedMotion}
                    motionPreset={settings.lyricsMotionPreset}
                    visualOverride={overrides[widget.id]}
                  />
                  {previewMode === "expanded" && (
                    <div
                      data-resize-handle="true"
                      title="Resize widget"
                      onPointerDown={(e) => handleResizeStart(widget, e)}
                      className={`absolute right-1 bottom-1 h-3.5 w-3.5 cursor-nwse-resize rounded-br-xl border-r-2 border-b-2 transition-opacity ${
                        selected?.id === widget.id
                          ? "border-[var(--atmos-highlight)] opacity-90"
                          : "border-white/30 opacity-0 hover:opacity-80"
                      }`}
                    />
                  )}
                </div>
              ))}
          </div>
        </GlassSurface>

        <div className="space-y-4 xl:col-span-4">
          <GlassSurface className="space-y-3 p-4">
            <div>
              <div className="mb-2 flex items-center justify-between text-[13px] font-semibold text-[var(--atmos-text-primary)]">
                <span>Widget Catalog</span>
                <span className="text-[10px] font-medium text-[var(--atmos-text-secondary)]">
                  Free &amp; Peach
                </span>
              </div>
              <div className="mb-2.5 flex flex-wrap gap-1">
                {(
                  [
                    { id: "all", label: "All" },
                    { id: "media", label: "Media" },
                    { id: "productivity", label: "Time & Focus" },
                    { id: "system", label: "System" },
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setWidgetCat(cat.id)}
                    className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[10px] font-medium transition-colors ${
                      widgetCat === cat.id
                        ? "border-[rgba(var(--atmos-accent-rgb),0.55)] bg-[rgba(var(--atmos-accent-rgb),0.2)] text-white"
                        : "border-white/10 bg-white/[0.03] text-[var(--atmos-text-secondary)] hover:text-white"
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
              <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--atmos-text-muted)]">
                Atmos Free
              </div>
              <div className="space-y-1.5">
                {widgets
                  .filter((w) => {
                    if (!FREE_WIDGETS.has(w.kind)) return false;
                    if (widgetCat === "all") return true;
                    if (widgetCat === "media") return w.kind === "now-playing" || w.kind === "album-artwork" || w.kind === "lyrics-sync" || w.kind === "audio-waveform";
                    if (widgetCat === "productivity") return w.kind === "ambient-clock" || w.kind === "focus-timer" || w.kind === "calendar-agenda" || w.kind === "weather" || w.kind === "countdown" || w.kind === "personal-quote";
                    return w.kind === "system-hud" || w.kind === "battery" || w.kind === "scene-switcher";
                  })
                  .map((widget) => {
                    const active = selected?.id === widget.id;
                    return (
                      <div
                        key={widget.id}
                        className={`flex items-center justify-between rounded-xl border px-3 py-2 transition-colors ${
                          active
                            ? "border-[rgba(var(--atmos-accent-rgb),0.45)] bg-[rgba(var(--atmos-accent-rgb),0.12)]"
                            : "border-[var(--atmos-border-subtle)] bg-white/[0.02]"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedId(widget.id)}
                          className="flex-1 cursor-pointer text-left text-[12px] font-medium text-[var(--atmos-text-primary)]"
                        >
                          {widget.title}
                        </button>
                        <button
                          type="button"
                          aria-label={`Toggle ${widget.title}`}
                          onClick={() => void onSaveWidget({ ...widget, visible: !widget.visible })}
                          className="cursor-pointer rounded-lg p-1 text-[var(--atmos-text-secondary)] hover:bg-white/[0.08] hover:text-white"
                        >
                          {widget.visible ? (
                            <Eye className="h-3.5 w-3.5 text-[var(--atmos-highlight)]" />
                          ) : (
                            <EyeOff className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    );
                  })}
              </div>
            </div>

            <div className="border-t border-white/[0.08] pt-3">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-200/85">
                  Atmos Peach
                </span>
                <span className="rounded-full border border-amber-300/35 bg-amber-400/10 px-1.5 py-0.5 text-[9px] font-semibold text-amber-200">
                  Peach
                </span>
              </div>
              <div className="space-y-1.5">
                {widgets
                  .filter((w) => {
                    if (FREE_WIDGETS.has(w.kind)) return false;
                    if (widgetCat === "all") return true;
                    if (widgetCat === "media") return w.kind === "now-playing" || w.kind === "album-artwork" || w.kind === "lyrics-sync" || w.kind === "audio-waveform";
                    if (widgetCat === "productivity") return w.kind === "ambient-clock" || w.kind === "focus-timer" || w.kind === "calendar-agenda" || w.kind === "weather" || w.kind === "countdown" || w.kind === "personal-quote";
                    return w.kind === "system-hud" || w.kind === "battery" || w.kind === "scene-switcher";
                  })
                  .map((widget) => {
                    const active = selected?.id === widget.id;
                    return (
                      <div
                        key={widget.id}
                        className={`flex items-center justify-between rounded-xl border px-3 py-2 transition-colors ${
                          active
                            ? "border-[rgba(var(--atmos-accent-rgb),0.45)] bg-[rgba(var(--atmos-accent-rgb),0.12)]"
                            : "border-[var(--atmos-border-subtle)] bg-white/[0.02]"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedId(widget.id)}
                          className="flex-1 cursor-pointer text-left text-[12px] font-medium text-[var(--atmos-text-primary)]"
                        >
                          {widget.title}
                        </button>
                        <button
                          type="button"
                          aria-label={`Toggle ${widget.title}`}
                          onClick={() => void onSaveWidget({ ...widget, visible: !widget.visible })}
                          className="cursor-pointer rounded-lg p-1 text-[var(--atmos-text-secondary)] hover:bg-white/[0.08] hover:text-white"
                        >
                          {widget.visible ? (
                            <Eye className="h-3.5 w-3.5 text-[var(--atmos-highlight)]" />
                          ) : (
                            <EyeOff className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    );
                  })}
              </div>
            </div>
          </GlassSurface>

          {selected && (
            <GlassSurface className="space-y-4 p-4">
              <div className="text-[13px] font-semibold text-[var(--atmos-text-primary)]">
                {selected.title}
              </div>

              <SliderControl
                label="Width"
                value={selected.width}
                min={140}
                max={460}
                step={4}
                valueLabel={`${selected.width}px`}
                onChange={(width) => void onSaveWidget({ ...selected, width })}
              />

              <SliderControl
                label="Height"
                value={selected.height}
                min={84}
                max={280}
                step={4}
                valueLabel={`${selected.height}px`}
                onChange={(height) => void onSaveWidget({ ...selected, height })}
              />

              <SliderControl
                label="Opacity"
                value={selected.opacity}
                min={0.35}
                max={1}
                step={0.05}
                valueLabel={`${Math.round(selected.opacity * 100)}%`}
                onChange={(opacity) => void onSaveWidget({ ...selected, opacity })}
              />

              <ToggleSwitch
                label="Theme accent"
                checked={selected.useThemeAccent}
                onChange={(useThemeAccent) => void onSaveWidget({ ...selected, useThemeAccent })}
              />

              {/* Size Presets & Layer Order */}
              <div className="space-y-2 border-t border-white/8 pt-3">
                <div className="flex items-center justify-between text-[11px] font-medium text-[var(--atmos-text-secondary)]">
                  <span>Size preset</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      title="Send backward"
                      onClick={() =>
                        updateOverride(selected.id, {
                          zIndex: Math.max(1, (overrides[selected.id]?.zIndex ?? 1) - 1),
                        })
                      }
                      className="cursor-pointer rounded-md border border-white/10 bg-white/[0.04] p-1 text-white/75 hover:text-white"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      title="Bring forward"
                      onClick={() =>
                        updateOverride(selected.id, {
                          zIndex: Math.min(20, (overrides[selected.id]?.zIndex ?? 1) + 1),
                        })
                      }
                      className="cursor-pointer rounded-md border border-white/10 bg-white/[0.04] p-1 text-white/75 hover:text-white"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {(["compact", "standard", "large", "wide"] as WidgetSizePreset[]).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        const dims = WIDGET_SIZE_DIMENSIONS[preset];
                        void onSaveWidget({ ...selected, width: dims.width, height: dims.height });
                      }}
                      className="cursor-pointer rounded-lg border border-white/10 bg-white/[0.03] py-1 text-[10px] font-medium capitalize text-white/80 hover:border-[rgba(var(--atmos-accent-rgb),0.5)] hover:text-white"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <SliderControl
                label="Glass blur"
                value={overrides[selected.id]?.blurPx ?? 6}
                min={0}
                max={16}
                step={1}
                valueLabel={
                  settings.qualityProfile === "power-saver"
                    ? "Eco (0px)"
                    : `${overrides[selected.id]?.blurPx ?? 6}px`
                }
                onChange={(blurPx) => updateOverride(selected.id, { blurPx })}
              />

              {/* Saved Desktop Layouts + Import / Export */}
              <div className="space-y-2 border-t border-white/8 pt-3">
                <div className="text-[11px] font-medium text-[var(--atmos-text-secondary)]">
                  Desktop Layouts
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={layoutName}
                    onChange={(e) => setLayoutName(e.target.value)}
                    placeholder="Layout name"
                    className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/40 px-2.5 py-1 text-[11px] text-white outline-none focus:border-[var(--atmos-accent)]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const entry: DesktopWidgetLayoutPreset = {
                        id: `layout-${Date.now()}`,
                        name: layoutName.trim() || "Saved Layout",
                        updatedAt: new Date().toISOString(),
                        widgets,
                        overrides,
                      };
                      const next = [entry, ...savedLayouts.slice(0, 5)];
                      setSavedLayouts(next);
                      writeSavedLayouts(next);
                      setLayoutStatus(`Saved "${entry.name}".`);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[rgba(var(--atmos-accent-rgb),0.45)] bg-[rgba(var(--atmos-accent-rgb),0.18)] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[rgba(var(--atmos-accent-rgb),0.28)]"
                  >
                    <Save className="h-3 w-3" />
                    Save
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const json = exportLayoutJson(layoutName, widgets, overrides);
                      const blob = new Blob([json], { type: "application/json" });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement("a");
                      a.href = url;
                      a.download = "atmos-widget-layout.json";
                      a.click();
                      URL.revokeObjectURL(url);
                      setLayoutStatus("Exported layout JSON.");
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-[10px] text-white/80 hover:text-white"
                  >
                    <Download className="h-3 w-3" />
                    Export
                  </button>
                  <button
                    type="button"
                    onClick={() => layoutImportRef.current?.click()}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-[10px] text-white/80 hover:text-white"
                  >
                    <Upload className="h-3 w-3" />
                    Import
                  </button>
                  <input
                    ref={layoutImportRef}
                    type="file"
                    accept="application/json,.json"
                    className="hidden"
                    onChange={(e: ChangeEvent<HTMLInputElement>) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (!file) return;
                      void (async () => {
                        const parsed = parseImportedLayoutJson(await file.text());
                        if (!parsed) {
                          setLayoutStatus("Invalid layout JSON.");
                          return;
                        }
                        setOverrides(parsed.overrides);
                        writeWidgetOverrides(parsed.overrides);
                        for (const w of parsed.widgets) {
                          await onSaveWidget(w);
                        }
                        setLayoutStatus(`Imported "${parsed.name}".`);
                      })();
                    }}
                  />
                </div>
                {savedLayouts.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {savedLayouts.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setOverrides(preset.overrides);
                          writeWidgetOverrides(preset.overrides);
                          void (async () => {
                            for (const w of preset.widgets) {
                              await onSaveWidget(w);
                            }
                            setLayoutStatus(`Loaded "${preset.name}".`);
                          })();
                        }}
                        className="cursor-pointer rounded-md border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[10px] text-white/75 hover:border-white/25 hover:text-white"
                      >
                        {preset.name}
                      </button>
                    ))}
                  </div>
                )}
                {layoutStatus && <div className="text-[10px] text-[#B8A9FF]">{layoutStatus}</div>}
              </div>

              {(selected.kind === "personal-quote" || selected.kind === "focus-timer" || selected.kind === "weather") && (
                <div className="space-y-2">
                  <label className="block space-y-1.5">
                    <span className="text-[12px] font-medium text-[var(--atmos-text-primary)]">
                      {selected.kind === "focus-timer" ? "Minutes" : selected.kind === "weather" ? "City / town" : "Text"}
                    </span>
                    <input
                      type={selected.kind === "focus-timer" ? "number" : "text"}
                      min={selected.kind === "focus-timer" ? 1 : undefined}
                      max={selected.kind === "focus-timer" ? 90 : undefined}
                      value={selected.customText ?? ""}
                      onChange={(e) => {
                        const val = e.target.value;
                        void onSaveWidget({ ...selected, customText: val });
                        if (selected.kind === "focus-timer") {
                          const num = Number(val);
                          if (Number.isFinite(num) && num >= 1 && num <= 90) {
                            setFocusTimerDurationMinutes(num);
                          }
                        }
                      }}
                      className="w-full rounded-xl border border-[var(--atmos-border-subtle)] bg-black/40 px-3 py-1.5 text-[12px] text-[var(--atmos-text-primary)] outline-none focus:border-[var(--atmos-accent)]"
                    />
                  </label>
                  {selected.kind === "focus-timer" && (
                    <div className="grid grid-cols-4 gap-1">
                      {["15", "25", "45", "60"].map((mins) => (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => {
                            void onSaveWidget({ ...selected, customText: mins });
                            setFocusTimerDurationMinutes(Number(mins));
                          }}
                          className={`cursor-pointer rounded-lg border py-1 text-[11px] font-medium transition-colors ${
                            (selected.customText ?? "25") === mins
                              ? "border-[rgba(var(--atmos-accent-rgb),0.55)] bg-[rgba(var(--atmos-accent-rgb),0.2)] text-white"
                              : "border-[var(--atmos-border-subtle)] bg-white/[0.03] text-[var(--atmos-text-secondary)] hover:text-white"
                          }`}
                        >
                          {mins}m
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {WIDGET_SUB_OPTIONS[selected.kind] && (
                <div className="space-y-1.5 pt-1">
                  <div className="text-[12px] font-medium text-[var(--atmos-text-secondary)]">
                    Style
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {WIDGET_SUB_OPTIONS[selected.kind]!.map((opt) => {
                      const activeSub =
                        selected.customText ?? WIDGET_SUB_OPTIONS[selected.kind]![0]!.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => void onSaveWidget({ ...selected, customText: opt.id })}
                          className={`cursor-pointer rounded-lg border py-1.5 text-[11px] font-medium transition-colors ${
                            activeSub === opt.id
                              ? "border-[rgba(var(--atmos-accent-rgb),0.55)] bg-[rgba(var(--atmos-accent-rgb),0.2)] text-white"
                              : "border-[var(--atmos-border-subtle)] bg-white/[0.03] text-[var(--atmos-text-secondary)] hover:text-white"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </GlassSurface>
          )}

          <GlassSurface className="space-y-3 p-4">
            <div className="text-[13px] font-semibold text-[var(--atmos-text-primary)]">
              Companion Window
            </div>
            <ToggleSwitch
              label="Always on top"
              checked={settings.companionAlwaysOnTop}
              onChange={(companionAlwaysOnTop) => void onUpdateSettings({ companionAlwaysOnTop })}
            />
            <ToggleSwitch
              label="Hide from taskbar"
              checked={settings.companionSkipTaskbar}
              onChange={(companionSkipTaskbar) => void onUpdateSettings({ companionSkipTaskbar })}
            />
            <ToggleSwitch
              label="Click-through lock"
              checked={settings.companionClickThrough}
              onChange={(companionClickThrough) => void onUpdateSettings({ companionClickThrough })}
            />
            <ToggleSwitch
              label="Mini Dot mode"
              checked={settings.companionMiniDot}
              onChange={(companionMiniDot) => void onUpdateSettings({ companionMiniDot })}
            />
          </GlassSurface>

          <GlassSurface className="space-y-3 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--atmos-text-primary)]">
                <Monitor className="h-4 w-4 text-[var(--atmos-highlight)]" />
                Desktop Wallpaper
              </div>
              <button
                type="button"
                onClick={() => void onToggleWallpaper()}
                className="cursor-pointer rounded-lg border border-[var(--atmos-border-subtle)] bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-[var(--atmos-text-primary)] transition-colors hover:border-[rgba(var(--atmos-accent-rgb),0.45)]"
              >
                {settings.desktopWallpaperEnabled ? "Disable" : "Enable"}
              </button>
            </div>
            <ToggleSwitch
              label="Show widgets"
              checked={settings.wallpaperShowWidgets}
              onChange={(wallpaperShowWidgets) => void setDesktopWidgets(wallpaperShowWidgets)}
            />
            <ToggleSwitch
              label="Show lyrics"
              checked={settings.wallpaperShowLyrics}
              onChange={(wallpaperShowLyrics) => {
                void onUpdateSettings({
                  wallpaperShowLyrics,
                  wallpaperShowcaseMode: wallpaperShowLyrics ? "lyrics" : "none",
                });
                if (wallpaperShowLyrics && !settings.desktopWallpaperEnabled) {
                  void onToggleWallpaper(true);
                }
              }}
            />
            <ToggleSwitch
              label="Edit widgets on desktop"
              checked={settings.wallpaperEditMode}
              onChange={(wallpaperEditMode) => void onUpdateSettings({ wallpaperEditMode })}
            />
            <div className="space-y-1.5 pt-1">
              <div className="text-[12px] font-medium text-[var(--atmos-text-secondary)]">
                Showcase
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: "none", label: "Off" },
                    { id: "lyrics", label: "Lyrics" },
                    { id: "vinyl", label: "Vinyl" },
                  ] as ReadonlyArray<{ id: WallpaperShowcaseMode; label: string }>
                ).map((opt) => {
                  const activeMode =
                    settings.wallpaperShowcaseMode && settings.wallpaperShowcaseMode !== "none"
                      ? settings.wallpaperShowcaseMode
                      : settings.wallpaperShowLyrics
                        ? "lyrics"
                        : "none";
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        void onUpdateSettings({
                          wallpaperShowcaseMode: opt.id,
                          wallpaperShowLyrics: opt.id === "lyrics",
                        })
                      }
                      className={`cursor-pointer rounded-lg border py-1.5 text-[11px] font-medium transition-colors ${
                        activeMode === opt.id
                          ? "border-[rgba(var(--atmos-accent-rgb),0.55)] bg-[rgba(var(--atmos-accent-rgb),0.2)] text-white"
                          : "border-[var(--atmos-border-subtle)] bg-white/[0.03] text-[var(--atmos-text-secondary)] hover:text-white"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between text-[12px] font-medium text-[var(--atmos-text-secondary)]">
                <span>Screen Edge Light</span>
                <span className="rounded-full border border-amber-300/35 bg-amber-400/10 px-1.5 py-0.5 text-[9px] font-semibold text-amber-200">
                  Fluid Line · Beat
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: "off", label: "Off" },
                    { id: "steady", label: "Steady" },
                    { id: "beat-orbit", label: "Beat Orbit" },
                  ] as ReadonlyArray<{ id: ScreenEdgeLightMode; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => void onUpdateSettings({ screenEdgeLight: opt.id })}
                    className={`cursor-pointer rounded-lg border py-1.5 text-[11px] font-medium transition-colors ${
                      (settings.screenEdgeLight ?? "off") === opt.id
                        ? "border-[rgba(var(--atmos-accent-rgb),0.55)] bg-[rgba(var(--atmos-accent-rgb),0.2)] text-white"
                        : "border-[var(--atmos-border-subtle)] bg-white/[0.03] text-[var(--atmos-text-secondary)] hover:text-white"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: "clockwise", label: "Clockwise ↻" },
                    { id: "anticlockwise", label: "Anticlockwise ↺" },
                  ] as const
                ).map((dir) => (
                  <button
                    key={dir.id}
                    type="button"
                    onClick={() => void onUpdateSettings({ edgeLightDirection: dir.id })}
                    className={`cursor-pointer rounded-lg border py-1 text-[10px] font-medium transition-colors ${
                      (settings.edgeLightDirection ?? "clockwise") === dir.id
                        ? "border-[rgba(var(--atmos-accent-rgb),0.55)] bg-[rgba(var(--atmos-accent-rgb),0.18)] text-white"
                        : "border-white/10 bg-white/[0.03] text-[var(--atmos-text-secondary)] hover:text-white"
                    }`}
                  >
                    {dir.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-white/[0.02] px-2.5 py-2">
                <span className="text-[11px] font-medium text-[var(--atmos-text-secondary)]">
                  Custom RGB
                </span>
                <div className="flex items-center gap-1.5">
                  {[
                    { id: "spectrum", label: "RGB", bg: "linear-gradient(135deg,#a855f7,#06b6d4,#ec4899)" },
                    { id: "#A855F7", label: "Violet", bg: "#A855F7" },
                    { id: "#06B6D4", label: "Cyan", bg: "#06B6D4" },
                    { id: "#FF9F7A", label: "Peach", bg: "#FF9F7A" },
                    { id: "#34D399", label: "Emerald", bg: "#34D399" },
                  ].map((swatch) => {
                    const active = (settings.edgeLightRgbColor ?? "#A855F7") === swatch.id;
                    return (
                      <button
                        key={swatch.id}
                        type="button"
                        title={swatch.label}
                        onClick={() => void onUpdateSettings({ edgeLightRgbColor: swatch.id })}
                        style={{ background: swatch.bg }}
                        className={`h-4 w-4 cursor-pointer rounded-full border ${
                          active ? "scale-110 border-white ring-2 ring-white/35" : "border-white/25"
                        }`}
                      />
                    );
                  })}
                  <input
                    type="color"
                    aria-label="Custom edge light RGB color"
                    value={
                      settings.edgeLightRgbColor && settings.edgeLightRgbColor.startsWith("#")
                        ? settings.edgeLightRgbColor
                        : "#A855F7"
                    }
                    onChange={(e) => void onUpdateSettings({ edgeLightRgbColor: e.target.value })}
                    className="h-5 w-6 cursor-pointer rounded border border-white/20 bg-transparent p-0"
                  />
                </div>
              </div>
            </div>

            {/* Bottom Control Dock Controls */}
            <div className="space-y-2 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-medium text-[var(--atmos-text-primary)]">
                  Bottom Control Dock
                </span>
                <button
                  type="button"
                  onClick={() => void onUpdateSettings({ dockPosX: 50, dockPosY: 94, dockScale: 1.0 })}
                  className="cursor-pointer rounded-md border border-white/15 bg-white/[0.05] px-2 py-0.5 text-[10px] font-medium text-white/75 hover:text-white"
                >
                  Reset
                </button>
              </div>
              <ToggleSwitch
                label="Show bottom dock"
                checked={settings.dockEnabled ?? true}
                onChange={(dockEnabled) => void onUpdateSettings({ dockEnabled })}
              />
              <SliderControl
                label="Dock Scale"
                value={settings.dockScale ?? 1.0}
                min={0.7}
                max={1.5}
                step={0.05}
                valueLabel={`${Math.round((settings.dockScale ?? 1.0) * 100)}%`}
                onChange={(dockScale) => void onUpdateSettings({ dockScale })}
              />
              <p className="text-[10px] text-[var(--atmos-text-secondary)]">
                Enable &ldquo;Reposition on Desktop&rdquo; to drag the bottom dock anywhere on screen.
              </p>
            </div>

            {/* 4K Desktop Wallpaper Gallery (Outside of Wall Mode) */}
            <div className="space-y-2 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-medium text-[var(--atmos-text-primary)]">
                  4K Desktop Wallpapers
                </span>
                {settings.desktopWallpaperImageUrl && (
                  <button
                    type="button"
                    onClick={() => void onUpdateSettings({ desktopWallpaperImageUrl: "" })}
                    className="cursor-pointer rounded-md border border-white/15 bg-white/[0.05] px-2 py-0.5 text-[10px] font-medium text-white/75 hover:text-white"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1">
                {WALLPAPER_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setWallpaperCat(cat.id)}
                    className={`cursor-pointer rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                      wallpaperCat === cat.id
                        ? "border-[rgba(var(--atmos-accent-rgb),0.55)] bg-[rgba(var(--atmos-accent-rgb),0.2)] text-white"
                        : "border-white/10 bg-white/[0.03] text-[var(--atmos-text-secondary)] hover:text-white"
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-1.5 pt-1">
                {CURATED_4K_WALLPAPERS.filter(
                  (wp) => wallpaperCat === "all" || wp.category === wallpaperCat,
                ).map((wp) => {
                  const selectedWp = settings.desktopWallpaperImageUrl === wp.url;
                  return (
                    <button
                      key={wp.id}
                      type="button"
                      onClick={() => {
                        void onUpdateSettings({
                          desktopWallpaperImageUrl: wp.url,
                          desktopExperienceMode: "desktop",
                        });
                        if (!settings.desktopWallpaperEnabled) {
                          void onToggleWallpaper(true);
                        }
                      }}
                      className={`group relative h-14 cursor-pointer overflow-hidden rounded-lg border text-left transition-all ${
                        selectedWp
                          ? "border-white ring-1 ring-white/50"
                          : "border-white/12 hover:border-white/35"
                      }`}
                    >
                      <img
                        src={wp.url}
                        alt={wp.title}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                      <div className="absolute inset-x-1.5 bottom-1 flex items-center justify-between gap-1">
                        <span className="truncate text-[10px] font-medium text-white">
                          {wp.title}
                        </span>
                        <span className="shrink-0 rounded bg-white/15 px-1 text-[8px] font-semibold text-white/85">
                          4K
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-[12px] font-medium text-[var(--atmos-text-secondary)]">
                <span>Cover Art Wallpaper</span>
                <span className="text-[10px] font-medium text-[var(--atmos-highlight)]">
                  Full artwork · GPU
                </span>
              </div>
              <p className="text-[10px] leading-relaxed text-[var(--atmos-text-secondary)]">
                Fill, Move, Flow, Alive, Oil Paint, Retro, and Crumpled render crisp 4K-enhanced artwork edge-to-edge without stretching.
              </p>
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    { id: "none", label: "Off" },
                    { id: "default-cover", label: "Fill" },
                    { id: "moving-cover", label: "Move" },
                    { id: "flow-cover", label: "Flow" },
                    { id: "animated-cover", label: "Alive" },
                    { id: "oil-paint", label: "Oil Paint" },
                    { id: "retro", label: "Retro" },
                    { id: "crumpled-paper", label: "Crumpled" },
                  ] as ReadonlyArray<{ id: WallpaperCoverStyle; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      void onUpdateSettings({ wallpaperCoverStyle: opt.id });
                      if (opt.id !== "none" && !settings.desktopWallpaperEnabled) {
                        void onToggleWallpaper(true);
                      }
                    }}
                    className={`cursor-pointer rounded-lg border py-1.5 text-[11px] font-medium transition-colors ${
                      (settings.wallpaperCoverStyle ?? "none") === opt.id
                        ? "border-[rgba(var(--atmos-accent-rgb),0.55)] bg-[rgba(var(--atmos-accent-rgb),0.2)] text-white"
                        : "border-[var(--atmos-border-subtle)] bg-white/[0.03] text-[var(--atmos-text-secondary)] hover:text-white"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="space-y-2 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-[var(--atmos-text-primary)]">
                    Artist Spotlight
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void onUpdateSettings({
                        artistSpotlightReplayNonce: (settings.artistSpotlightReplayNonce ?? 0) + 1,
                      })
                    }
                    className="cursor-pointer rounded-md border border-white/15 bg-white/[0.05] px-2 py-0.5 text-[10px] font-medium text-white/80 hover:text-white"
                  >
                    Replay Intro
                  </button>
                </div>
                <ToggleSwitch
                  label="Show clean Artist Spotlight on new track"
                  checked={settings.artistSpotlightEnabled ?? true}
                  onChange={(artistSpotlightEnabled) =>
                    void onUpdateSettings({ artistSpotlightEnabled })
                  }
                />
                {(settings.artistSpotlightEnabled ?? true) && (
                  <>
                    <SliderControl
                      label="Spotlight Duration (max 6s)"
                      value={Math.min(6, settings.artistSpotlightDurationSecs ?? 5.5)}
                      min={2.5}
                      max={6}
                      step={0.5}
                      valueLabel={`${Math.min(6, settings.artistSpotlightDurationSecs ?? 5.5).toFixed(1)}s`}
                      onChange={(artistSpotlightDurationSecs) =>
                        void onUpdateSettings({
                          artistSpotlightDurationSecs: Math.min(6, artistSpotlightDurationSecs),
                        })
                      }
                    />
                    <div className="flex items-center justify-between pt-0.5">
                      <span className="text-[11px] font-medium text-[var(--atmos-text-secondary)]">
                        Screen Side
                      </span>
                      <div className="flex gap-1.5">
                        {(["left", "right"] as const).map((side) => (
                          <button
                            key={side}
                            type="button"
                            onClick={() => {
                              setSpotlightSide(side);
                              writeArtistSpotlightSide(side);
                            }}
                            className={`cursor-pointer rounded-md border px-2.5 py-0.5 text-[10px] font-medium capitalize transition-colors ${
                              spotlightSide === side
                                ? "border-[rgba(var(--atmos-accent-rgb),0.6)] bg-[rgba(var(--atmos-accent-rgb),0.22)] text-white"
                                : "border-white/10 bg-white/[0.03] text-[var(--atmos-text-secondary)] hover:text-white"
                            }`}
                          >
                            {side}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>
              {settings.wallpaperCoverStyle === "retro" && (
                <div className="space-y-2.5 rounded-xl border border-[rgba(var(--atmos-accent-rgb),0.28)] bg-[rgba(var(--atmos-accent-rgb),0.06)] p-3">
                  <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[var(--atmos-highlight)]">
                    <span>Retro Visual Engine</span>
                    <button
                      type="button"
                      onClick={() => void onUpdateSettings({ ...RETRO_DEFAULTS })}
                      className="cursor-pointer rounded-md border border-white/15 bg-white/[0.06] px-2 py-0.5 text-[10px] font-medium normal-case text-white/80 hover:text-white"
                    >
                      Reset Retro
                    </button>
                  </div>
                  <SliderControl
                    label="Distortion Intensity"
                    value={settings.retroDistortionIntensity ?? RETRO_DEFAULTS.retroDistortionIntensity}
                    min={0}
                    max={1.5}
                    step={0.05}
                    valueLabel={`${Math.round((settings.retroDistortionIntensity ?? RETRO_DEFAULTS.retroDistortionIntensity) * 100)}%`}
                    onChange={(retroDistortionIntensity) => void onUpdateSettings({ retroDistortionIntensity })}
                  />
                  <SliderControl
                    label="Contour Density"
                    value={settings.retroContourDensity ?? RETRO_DEFAULTS.retroContourDensity}
                    min={0.2}
                    max={2.0}
                    step={0.05}
                    valueLabel={`${(settings.retroContourDensity ?? RETRO_DEFAULTS.retroContourDensity).toFixed(2)}×`}
                    onChange={(retroContourDensity) => void onUpdateSettings({ retroContourDensity })}
                  />
                  <SliderControl
                    label="Liquid Speed"
                    value={settings.retroLiquidSpeed ?? RETRO_DEFAULTS.retroLiquidSpeed}
                    min={0}
                    max={2.0}
                    step={0.05}
                    valueLabel={`${(settings.retroLiquidSpeed ?? RETRO_DEFAULTS.retroLiquidSpeed).toFixed(2)}×`}
                    onChange={(retroLiquidSpeed) => void onUpdateSettings({ retroLiquidSpeed })}
                  />
                  <SliderControl
                    label="Highlight Intensity"
                    value={settings.retroHighlightIntensity ?? RETRO_DEFAULTS.retroHighlightIntensity}
                    min={0}
                    max={1.5}
                    step={0.05}
                    valueLabel={`${Math.round((settings.retroHighlightIntensity ?? RETRO_DEFAULTS.retroHighlightIntensity) * 100)}%`}
                    onChange={(retroHighlightIntensity) => void onUpdateSettings({ retroHighlightIntensity })}
                  />
                  <SliderControl
                    label="Colour Intensity"
                    value={settings.retroColorIntensity ?? RETRO_DEFAULTS.retroColorIntensity}
                    min={0}
                    max={1.5}
                    step={0.05}
                    valueLabel={`${Math.round((settings.retroColorIntensity ?? RETRO_DEFAULTS.retroColorIntensity) * 100)}%`}
                    onChange={(retroColorIntensity) => void onUpdateSettings({ retroColorIntensity })}
                  />
                  <SliderControl
                    label="Background Darkness"
                    value={settings.retroBackgroundDarkness ?? RETRO_DEFAULTS.retroBackgroundDarkness}
                    min={0.2}
                    max={1.0}
                    step={0.05}
                    valueLabel={`${Math.round((settings.retroBackgroundDarkness ?? RETRO_DEFAULTS.retroBackgroundDarkness) * 100)}%`}
                    onChange={(retroBackgroundDarkness) => void onUpdateSettings({ retroBackgroundDarkness })}
                  />
                  <SliderControl
                    label="Analog Grain"
                    value={settings.retroGrainIntensity ?? RETRO_DEFAULTS.retroGrainIntensity}
                    min={0}
                    max={1.0}
                    step={0.05}
                    valueLabel={`${Math.round((settings.retroGrainIntensity ?? RETRO_DEFAULTS.retroGrainIntensity) * 100)}%`}
                    onChange={(retroGrainIntensity) => void onUpdateSettings({ retroGrainIntensity })}
                  />
                  <SliderControl
                    label="Motion Intensity"
                    value={settings.retroMotionIntensity ?? RETRO_DEFAULTS.retroMotionIntensity}
                    min={0}
                    max={1.5}
                    step={0.05}
                    valueLabel={`${Math.round((settings.retroMotionIntensity ?? RETRO_DEFAULTS.retroMotionIntensity) * 100)}%`}
                    onChange={(retroMotionIntensity) => void onUpdateSettings({ retroMotionIntensity })}
                  />
                </div>
              )}
              {settings.wallpaperCoverStyle === "oil-paint" && (
                <div className="space-y-2.5 rounded-xl border border-[rgba(var(--atmos-accent-rgb),0.28)] bg-[rgba(var(--atmos-accent-rgb),0.06)] p-3">
                  <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[var(--atmos-highlight)]">
                    <span>Oil Paint Engine</span>
                    <span className="font-mono text-[10px] text-white/60">Kuwahara · High-DPI</span>
                  </div>
                  <SliderControl
                    label="Brush Intensity"
                    value={settings.oilPaintIntensity ?? 0.78}
                    min={0.1}
                    max={1.0}
                    step={0.05}
                    valueLabel={`${Math.round((settings.oilPaintIntensity ?? 0.78) * 100)}%`}
                    onChange={(oilPaintIntensity) =>
                      void onUpdateSettings({ oilPaintIntensity })
                    }
                  />
                  <SliderControl
                    label="Texture Scale"
                    value={settings.oilPaintScale ?? 1.0}
                    min={0.5}
                    max={2.0}
                    step={0.1}
                    valueLabel={`${(settings.oilPaintScale ?? 1.0).toFixed(1)}×`}
                    onChange={(oilPaintScale) =>
                      void onUpdateSettings({ oilPaintScale })
                    }
                  />
                </div>
              )}
              {settings.wallpaperCoverStyle === "animated-cover" && (
                <div className="space-y-2.5 rounded-xl border border-[rgba(var(--atmos-accent-rgb),0.28)] bg-[rgba(var(--atmos-accent-rgb),0.06)] p-3">
                  <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[var(--atmos-highlight)]">
                    <span>Alive Motion Engine</span>
                    <span className="font-mono text-[10px] text-white/60">1920×1080 · Adaptive</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {(
                      [
                        { id: "auto", label: "Auto" },
                        { id: "native", label: "Native" },
                        { id: "atmos", label: "Atmos" },
                        { id: "custom", label: "Custom" },
                      ] as ReadonlyArray<{ id: AliveMotionSource; label: string }>
                    ).map((srcOpt) => (
                      <button
                        key={srcOpt.id}
                        type="button"
                        onClick={() => void onUpdateSettings({ aliveMotionSource: srcOpt.id })}
                        className={`cursor-pointer rounded-md border py-1 text-[10px] font-medium transition-colors ${
                          (settings.aliveMotionSource ?? "auto") === srcOpt.id
                            ? "border-[rgba(var(--atmos-accent-rgb),0.6)] bg-[rgba(var(--atmos-accent-rgb),0.24)] text-white"
                            : "border-white/10 bg-black/25 text-[var(--atmos-text-secondary)] hover:text-white"
                        }`}
                      >
                        {srcOpt.label}
                      </button>
                    ))}
                  </div>
                  <SliderControl
                    label="Motion Intensity"
                    value={settings.aliveMotionIntensity ?? 0.75}
                    min={0.1}
                    max={1.5}
                    step={0.05}
                    valueLabel={`${Math.round((settings.aliveMotionIntensity ?? 0.75) * 100)}%`}
                    onChange={(aliveMotionIntensity) =>
                      void onUpdateSettings({ aliveMotionIntensity })
                    }
                  />
                  <SliderControl
                    label="Motion Speed"
                    value={settings.aliveMotionSpeed ?? 0.85}
                    min={0.25}
                    max={2.0}
                    step={0.05}
                    valueLabel={`${(settings.aliveMotionSpeed ?? 0.85).toFixed(2)}×`}
                    onChange={(aliveSpeed) =>
                      void onUpdateSettings({ aliveMotionSpeed: aliveSpeed })
                    }
                  />
                  {(settings.aliveMotionSource ?? "auto") === "custom" && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.06] px-2.5 py-1 text-[10px] font-medium text-white hover:bg-white/[0.12]">
                        Select Looping Video (.mp4/.webm)
                        <input
                          type="file"
                          accept="video/mp4,video/webm"
                          className="hidden"
                          onChange={(event) => {
                            const file = event.target.files?.[0];
                            if (!file) return;
                            const url = URL.createObjectURL(file);
                            void onUpdateSettings({ aliveCustomVideoUrl: url });
                          }}
                        />
                      </label>
                      {settings.aliveCustomVideoUrl && (
                        <button
                          type="button"
                          onClick={() => void onUpdateSettings({ aliveCustomVideoUrl: "" })}
                          className="cursor-pointer text-[10px] text-white/60 hover:text-white"
                        >
                          Clear video
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
              <label className="flex items-center justify-between gap-3 rounded-lg border border-[var(--atmos-border-subtle)] bg-white/[0.025] px-2.5 py-2 text-[11px] text-[var(--atmos-text-secondary)]">
                <span>Cover motion direction</span>
                <select
                  aria-label="Cover motion direction"
                  value={settings.wallpaperMotionDirection ?? "auto"}
                  onChange={(event) => void onUpdateSettings({ wallpaperMotionDirection: event.target.value as WallpaperMotionDirection })}
                  className="rounded-md border border-white/10 bg-black/50 px-2 py-1 text-[11px] text-white outline-none focus:border-[var(--atmos-accent)]"
                >
                  <option value="auto">Auto</option>
                  <option value="left">Left</option>
                  <option value="right">Right</option>
                  <option value="up">Up</option>
                  <option value="down">Down</option>
                  <option value="up-left">Up-left</option>
                  <option value="up-right">Up-right</option>
                  <option value="down-left">Down-left</option>
                  <option value="down-right">Down-right</option>
                  <option value="diagonal">Diagonal</option>
                </select>
              </label>
              <label className="flex items-center justify-between gap-3 rounded-lg border border-[var(--atmos-border-subtle)] bg-white/[0.025] px-2.5 py-2 text-[11px] text-[var(--atmos-text-secondary)]">
                <span>Wallpaper RGB tint</span>
                <input
                  type="color"
                  aria-label="Wallpaper RGB tint"
                  value={settings.wallpaperAccentColor ?? "#8B5CF6"}
                  onChange={(event) => void onUpdateSettings({ wallpaperAccentColor: event.target.value.toUpperCase() })}
                  className="h-8 w-8 cursor-pointer rounded-full border-2 border-white/25 bg-transparent p-0 shadow-[0_0_18px_rgba(139,92,246,0.22)]"
                />
              </label>
            </div>
            {monitors.length > 0 && (
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[12px] font-medium text-[var(--atmos-text-secondary)]">
                  Target Display
                </span>
                <select
                  aria-label="Target wallpaper monitor"
                  value={settings.wallpaperMonitorIndex === null ? "primary" : String(settings.wallpaperMonitorIndex)}
                  onChange={(e) => {
                    const val = e.target.value === "primary" ? null : Number(e.target.value);
                    void onUpdateSettings({ wallpaperMonitorIndex: val });
                  }}
                  className="cursor-pointer rounded-lg border border-[var(--atmos-border-subtle)] bg-black/40 px-2.5 py-1 text-[11px] text-white outline-none focus:border-[var(--atmos-accent)]"
                >
                  <option value="primary" className="bg-[#121216]">
                    Primary Display
                  </option>
                  {monitors.map((mon) => (
                    <option key={mon.index} value={String(mon.index)} className="bg-[#121216]">
                      {mon.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <button
              type="button"
              onClick={() => void onToggleLockscreen()}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--atmos-border-subtle)] bg-white/[0.04] px-3 py-2 text-[12px] font-medium text-[var(--atmos-text-primary)] transition-colors hover:border-[rgba(var(--atmos-accent-rgb),0.45)]"
            >
              <Lock className="h-3.5 w-3.5 text-[var(--atmos-highlight)]" />
              Launch Lock Screen
            </button>
          </GlassSurface>
        </div>
      </div>
    </div>
  );
}
