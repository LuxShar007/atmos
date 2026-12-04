import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  AppWindow,
  Disc3,
  Lock,
  Monitor,
  Moon,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Sparkles,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { LogicalPosition, LogicalSize } from "@tauri-apps/api/dpi";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { AtmosOrbCanvas } from "@/features/widgets/AtmosOrbCanvas";
import { SCENE_CATALOG } from "@/features/scenes/sceneCatalog";
import { useAtmosApp } from "@/hooks/useAtmosApp";
import { useWindowSuspended } from "@/hooks/useHardwareCapabilities";
import {
  cycleSleepTimer,
  formatSleepRemaining,
  getSleepTimerState,
  subscribeSleepTimer,
  type SleepTimerState,
} from "@/lib/sleepTimerStore";
import { isDesktopRuntime, showMainWindow } from "@/services/tauriBridge";
import { LYRICS_MOTION_PRESETS } from "@/features/lyrics/lyricsMotions";
import type { ScreenEdgeLightMode, WallpaperCoverStyle, WallpaperShowcaseMode } from "@/types/contracts";

export function CompanionView() {
  const {
    snapshot,
    setScene,
    controlMedia,
    updateSettings,
    toggleCompanion,
    toggleWallpaper,
  } = useAtmosApp();
  const windowSuspended = useWindowSuspended();
  const [expanded, setExpanded] = useState(false);
  const [sleepState, setSleepState] = useState<SleepTimerState>(() => getSleepTimerState());
  const [coverDrag, setCoverDrag] = useState<{
    x: number;
    y: number;
    armed: boolean;
  } | null>(null);
  const dragStartPos = useRef<{ x: number; y: number } | null>(null);
  const didDragRef = useRef(false);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    document.body.classList.remove("atmos-main-body");
    document.body.classList.add("atmos-companion-body");
    return subscribeSleepTimer(setSleepState);
  }, []);

  // Keep the native overlay hit-test rectangle identical to the visible UI.
  // A collapsed orb must not retain a large transparent window over other apps.
  const miniDotWindow = Boolean(snapshot?.settings.companionMiniDot && !expanded);
  useLayoutEffect(() => {
    if (!isDesktopRuntime()) return;
    let disposed = false;
    let resizeFrame = 0;

    const resizeNativeWindow = async () => {
      try {
        const win = getCurrentWindow();
        const [position, size, scale] = await Promise.all([
          win.outerPosition(),
          win.outerSize(),
          win.scaleFactor(),
        ]);
        if (disposed) return;

        const panelHeight = expanded
          ? Math.max(
              300,
              panelRef.current?.scrollHeight ?? 0,
              Math.ceil(panelRef.current?.getBoundingClientRect().height ?? 0),
            )
          : 0;
        const targetWidth = expanded ? 424 : miniDotWindow ? 40 : 88;
        const targetHeight = expanded
          ? Math.ceil(88 + panelHeight + 8)
          : miniDotWindow
            ? 40
            : 88;
        const safeScale = Math.max(0.1, scale);
        const currentLeft = position.x / safeScale;
        const currentTop = position.y / safeScale;
        const currentWidth = size.width / safeScale;
        const centerX = currentLeft + currentWidth / 2;

        // These calls are explicitly granted by capabilities/companion.json.
        await win.setSize(new LogicalSize(targetWidth, targetHeight));
        if (disposed) return;
        await win.setPosition(new LogicalPosition(centerX - targetWidth / 2, currentTop));
      } catch (error) {
        console.error("[Atmos Orb] Could not resize its native window.", error);
      }
    };

    const scheduleResize = () => {
      if (resizeFrame) window.cancelAnimationFrame(resizeFrame);
      resizeFrame = window.requestAnimationFrame(() => {
        resizeFrame = 0;
        void resizeNativeWindow();
      });
    };

    scheduleResize();
    const panelObserver =
      expanded && panelRef.current && typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(scheduleResize)
        : null;
    if (panelRef.current) panelObserver?.observe(panelRef.current);

    return () => {
      disposed = true;
      if (resizeFrame) window.cancelAnimationFrame(resizeFrame);
      panelObserver?.disconnect();
    };
  }, [expanded, miniDotWindow]);

  if (!snapshot) {
    return null;
  }

  const reducedMotion = snapshot.settings.reducedMotion;
  const clickThrough = snapshot.settings.companionClickThrough;
  const session = snapshot.media.activeSession;
  const isPlaying = session?.playbackStatus === "playing";
  const activeTheme =
    snapshot.themes.find((t) => t.theme.id === snapshot.settings.activeThemeId)?.theme ??
    snapshot.themes[0]?.theme;
  const glassAlpha = Math.max(0.38, Math.min(0.88, snapshot.settings.companionTransparency));

  const handleOrbMouseDown = (e: React.MouseEvent<HTMLButtonElement>) => {
    didDragRef.current = false;
    dragStartPos.current = { x: e.clientX, y: e.clientY };
  };

  const handleOrbMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!dragStartPos.current || e.buttons !== 1) return;
    const dist = Math.hypot(
      e.clientX - dragStartPos.current.x,
      e.clientY - dragStartPos.current.y,
    );
    if (dist > 6 && isDesktopRuntime() && !clickThrough) {
      didDragRef.current = true;
      dragStartPos.current = null;
      void getCurrentWindow().startDragging();
    }
  };

  const handleOrbClick = () => {
    if (clickThrough || didDragRef.current) {
      didDragRef.current = false;
      return;
    }
    setExpanded((prev) => !prev);
  };

  const handleCoverPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (clickThrough) return;
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    setCoverDrag({ x: startX, y: startY, armed: false });

    const onMove = (ev: PointerEvent) => {
      const dist = Math.hypot(ev.clientX - startX, ev.clientY - startY);
      setCoverDrag({ x: ev.clientX, y: ev.clientY, armed: dist > 36 });
    };

    const onUp = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      const dist = Math.hypot(ev.clientX - startX, ev.clientY - startY);
      setCoverDrag(null);
      if (dist > 36) {
        void updateSettings({ wallpaperShowLyrics: true, wallpaperShowcaseMode: "lyrics" });
        if (!snapshot.settings.desktopWallpaperEnabled) {
          void toggleWallpaper(true);
        }
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const nextEdgeLightMode = (): ScreenEdgeLightMode =>
    snapshot.settings.screenEdgeLight === "off" ? "perimeter-ray" : "off";

  const cycleShowcaseMode = () => {
    const cur: WallpaperShowcaseMode =
      snapshot.settings.wallpaperShowcaseMode && snapshot.settings.wallpaperShowcaseMode !== "none"
        ? snapshot.settings.wallpaperShowcaseMode
        : snapshot.settings.wallpaperShowLyrics
          ? "lyrics"
          : "none";
    const order: WallpaperShowcaseMode[] = ["lyrics", "cover-art", "vinyl", "living-clock", "none"];
    const next = order[(order.indexOf(cur) + 1) % order.length]!;
    void updateSettings({
      wallpaperShowcaseMode: next,
      wallpaperShowLyrics: next === "lyrics",
    });
    if (next !== "none" && !snapshot.settings.desktopWallpaperEnabled) {
      void toggleWallpaper(true);
    }
  };

  const isMiniDot = snapshot.settings.companionMiniDot && !expanded;
  const pos = snapshot.media.positionSecs ?? 0;
  const dur = snapshot.media.durationSecs ?? 0;
  const playbackProgress = dur > 0 ? Math.max(0, Math.min(1, pos / dur)) : 0;
  const ringCircumference = 2 * Math.PI * 34;

  return (
    <div className="flex h-screen w-screen flex-col items-center bg-transparent pt-1.5 select-none">
      {/* Crystal-Clear GPU-Animated Atmos Droplet / Orb (or Ultra-Minimal Mini Dot) */}
      <motion.button
        type="button"
        aria-label="Toggle Atmos orb controls"
        aria-expanded={expanded}
        aria-controls="atmos-orb-controls"
        onMouseDown={handleOrbMouseDown}
        onMouseMove={handleOrbMouseMove}
        onClick={handleOrbClick}
        animate={{
          width: isMiniDot ? 24 : 72,
          height: isMiniDot ? 24 : 72,
        }}
        whileHover={reducedMotion ? undefined : { scale: isMiniDot ? 1.25 : 1.07 }}
        whileTap={reducedMotion ? undefined : { scale: 0.94 }}
        transition={{ type: "spring", stiffness: 360, damping: 24 }}
        className="relative flex cursor-pointer items-center justify-center rounded-full border border-white/35 bg-white/[0.04] shadow-[0_14px_34px_rgba(0,0,0,0.45),inset_0_1px_1px_rgba(255,255,255,0.55)] backdrop-blur-xl"
      >
        {/* Thin Circular Playback Progress Ring */}
        {!isMiniDot && dur > 0 && (
          <svg
            viewBox="0 0 72 72"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full -rotate-90"
          >
            <circle
              cx="36"
              cy="36"
              r="34"
              fill="none"
              stroke="rgba(255,255,255,0.12)"
              strokeWidth="2"
            />
            <circle
              cx="36"
              cy="36"
              r="34"
              fill="none"
              stroke="var(--atmos-highlight)"
              strokeWidth="2"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringCircumference * (1 - playbackProgress)}
              style={{ transition: "stroke-dashoffset 0.5s linear" }}
            />
          </svg>
        )}
        <AtmosOrbCanvas
          accentHex={
            snapshot.scene.albumArtTint && snapshot.scene.extractedPalette?.[0]
              ? snapshot.scene.extractedPalette[0]
              : activeTheme?.colors.accent
          }
          highlightHex={
            snapshot.scene.albumArtTint && snapshot.scene.extractedPalette?.[1]
              ? snapshot.scene.extractedPalette[1]
              : activeTheme?.colors.highlight
          }
          playing={isPlaying}
          reducedMotion={reducedMotion}
          suspended={windowSuspended || !snapshot.settings.companionVisible}
          size={isMiniDot ? 22 : 70}
        />

        {/* Subtle Center Glass Core Indicator */}
        {!isMiniDot && (
          <span className="pointer-events-none absolute flex items-center justify-center">
            {clickThrough ? (
              <Lock className="h-3.5 w-3.5 text-white/90 drop-shadow" />
            ) : isPlaying ? (
              <span className="h-2.5 w-2.5 rounded-full bg-white shadow-[0_0_12px_rgba(255,255,255,0.95)]" />
            ) : (
              <span className="h-2 w-2 rounded-full bg-white/75" />
            )}
          </span>
        )}
      </motion.button>

      {/* Expandable Single-Color Glass Control Panel */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            id="atmos-orb-controls"
            ref={panelRef}
            layout={!reducedMotion}
            initial={reducedMotion ? false : { opacity: 0, y: -12, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? undefined : { opacity: 0, y: -10, scale: 0.94 }}
            transition={
              reducedMotion
                ? { duration: 0 }
                : { type: "spring", stiffness: 320, damping: 28, mass: 0.85 }
            }
            style={{
              background: `linear-gradient(150deg, rgba(255, 255, 255, 0.12) 0%, rgba(12, 16, 26, ${(glassAlpha * 0.42).toFixed(2)}) 100%)`,
              backdropFilter: "blur(14px) saturate(150%) brightness(1.06)",
              WebkitBackdropFilter: "blur(14px) saturate(150%) brightness(1.06)",
            }}
            className="mt-2.5 w-[386px] space-y-2.5 rounded-2xl border border-white/25 p-3.5 shadow-[0_24px_56px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.36)]"
          >
            {/* Now Playing + Media Controls (drag cover art to screen to enable desktop lyrics) */}
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <div
                  onPointerDown={handleCoverPointerDown}
                  title="Drag cover art onto screen for Apple Music desktop lyrics"
                  className="shrink-0 cursor-grab active:cursor-grabbing"
                >
                  {snapshot.media.artworkDataUrl ? (
                    <img
                      src={snapshot.media.artworkDataUrl}
                      alt={session?.title ?? "Album art"}
                      draggable={false}
                      className="h-10 w-10 rounded-xl object-cover ring-1 ring-white/20 transition-transform hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/[0.07] text-[var(--atmos-highlight)] ring-1 ring-white/15">
                      <Disc3 className="h-4 w-4" />
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="truncate text-[12px] font-semibold text-white">
                    {session?.title ?? "No active media"}
                  </div>
                  <div className="truncate text-[10px] text-[var(--atmos-text-secondary)]">
                    {session?.artist ?? "Atmos Orb"}
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  aria-label="Previous track"
                  onClick={() => void controlMedia("previous")}
                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-white/[0.06] text-white/85 hover:bg-white/[0.14]"
                >
                  <SkipBack className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label={isPlaying ? "Pause" : "Play"}
                  onClick={() => void controlMedia(isPlaying ? "pause" : "play")}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white text-black hover:scale-105"
                >
                  {isPlaying ? (
                    <Pause className="h-3.5 w-3.5 fill-current" />
                  ) : (
                    <Play className="h-3.5 w-3.5 translate-x-0.5 fill-current" />
                  )}
                </button>
                <button
                  type="button"
                  aria-label="Next track"
                  onClick={() => void controlMedia("next")}
                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-white/[0.06] text-white/85 hover:bg-white/[0.14]"
                >
                  <SkipForward className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Hide Atmos Orb"
                  onClick={() => void toggleCompanion(false)}
                  className="ml-0.5 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-white/[0.04] text-[var(--atmos-text-secondary)] hover:bg-white/[0.12] hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Scene Quick Switcher */}
            <div className="grid grid-cols-5 gap-1">
              {SCENE_CATALOG.map((sc) => {
                const active = snapshot.scene.activeSceneId === sc.id;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => void setScene(sc.id)}
                    className={`cursor-pointer rounded-lg border py-1.5 text-[10px] font-medium transition-colors ${
                      active
                        ? "border-white/30 bg-white/[0.14] text-white"
                        : "border-white/[0.07] bg-white/[0.03] text-[var(--atmos-text-secondary)] hover:text-white"
                    }`}
                  >
                    {sc.name}
                  </button>
                );
              })}
            </div>

            {/* Desktop Cover Art Shader Mode Quick Switcher */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10px] font-medium text-white/65">
                <span>Cover Background</span>
                <span className="text-white/80">
                  {snapshot.settings.wallpaperCoverStyle === "animated-cover"
                    ? "Animated"
                    : snapshot.settings.wallpaperCoverStyle === "moving-cover"
                      ? "Moving"
                      : snapshot.settings.wallpaperCoverStyle === "oil-paint"
                        ? "Oil Paint"
                        : snapshot.settings.wallpaperCoverStyle === "default-cover"
                          ? "Fit Cover"
                          : snapshot.settings.wallpaperCoverStyle === "crumpled-paper"
                            ? "Crumpled Paper"
                            : snapshot.settings.wallpaperCoverStyle === "canvas"
                              ? "Canvas"
                              : "Off"}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1">
                {(
                  [
                    { id: "none", label: "Off" },
                    { id: "default-cover", label: "Fit" },
                    { id: "moving-cover", label: "Move" },
                    { id: "animated-cover", label: "Alive" },
                    { id: "oil-paint", label: "Oil" },
                    { id: "crumpled-paper", label: "Paper" },
                    { id: "canvas", label: "Canvas" },
                  ] as ReadonlyArray<{ id: WallpaperCoverStyle; label: string }>
                ).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      void updateSettings({ wallpaperCoverStyle: c.id });
                      if (c.id !== "none" && !snapshot.settings.desktopWallpaperEnabled) {
                        void toggleWallpaper(true);
                      }
                    }}
                    className={`cursor-pointer rounded-lg border py-1 text-[10px] font-medium transition-colors ${
                      (snapshot.settings.wallpaperCoverStyle ?? "none") === c.id
                        ? "border-white/40 bg-white/[0.2] text-white"
                        : "border-white/10 bg-white/[0.04] text-white/65 hover:text-white"
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Quick Lyrics Size / Alignment / Effect + Desktop Widgets inside Orb */}
            <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-[10px]">
              <button
                type="button"
                onClick={() => {
                  const next = !snapshot.settings.wallpaperShowWidgets;
                  void updateSettings({ wallpaperShowWidgets: next });
                  if (next && !snapshot.settings.desktopWallpaperEnabled) void toggleWallpaper(true);
                }}
                className={`cursor-pointer rounded-md px-2 py-0.5 font-medium ${
                  snapshot.settings.wallpaperShowWidgets ? "bg-emerald-400/25 text-emerald-100" : "text-white/65 hover:text-white"
                }`}
              >
                Widgets {snapshot.settings.wallpaperShowWidgets ? "On" : "Off"}
              </button>
              <button
                type="button"
                onClick={() =>
                  void updateSettings({
                    lyricsScale: Math.max(0.6, Number(((snapshot.settings.lyricsScale ?? 1.0) - 0.15).toFixed(2))),
                  })
                }
                className="cursor-pointer rounded bg-white/10 px-1.5 py-0.5 font-semibold text-white hover:bg-white/20"
                title="Smaller screen lyrics"
              >
                A-
              </button>
              <span className="font-mono text-white/80">
                {Math.round((snapshot.settings.lyricsScale ?? 1.0) * 100)}%
              </span>
              <button
                type="button"
                onClick={() =>
                  void updateSettings({
                    lyricsScale: Math.min(2.4, Number(((snapshot.settings.lyricsScale ?? 1.0) + 0.15).toFixed(2))),
                  })
                }
                className="cursor-pointer rounded bg-white/10 px-1.5 py-0.5 font-semibold text-white hover:bg-white/20"
                title="Larger screen lyrics"
              >
                A+
              </button>
              <button
                type="button"
                onClick={() => {
                  const idx = LYRICS_MOTION_PRESETS.findIndex((p) => p.id === snapshot.settings.lyricsMotionPreset);
                  const next = LYRICS_MOTION_PRESETS[(idx + 1) % LYRICS_MOTION_PRESETS.length]!;
                  void updateSettings({ lyricsMotionPreset: next.id });
                }}
                className="cursor-pointer truncate max-w-[92px] rounded-md bg-white/10 px-2 py-0.5 font-medium text-white hover:bg-white/20"
                title="Cycle Lyrics Motion Effect"
              >
                {LYRICS_MOTION_PRESETS.find((p) => p.id === snapshot.settings.lyricsMotionPreset)?.label ?? "Effect"}
              </button>
            </div>

            {/* Wallpaper, Edge Light, Showcase, Sleep & Open Atmos */}
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => void toggleWallpaper()}
                className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                  snapshot.settings.desktopWallpaperEnabled
                    ? "border-white/30 bg-white/[0.14] text-white"
                    : "border-white/[0.08] bg-white/[0.04] text-[var(--atmos-text-secondary)] hover:text-white"
                }`}
              >
                <Monitor className="h-3 w-3" />
                Wall
              </button>
              <button
                type="button"
                onClick={() => void updateSettings({ screenEdgeLight: nextEdgeLightMode() })}
                className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                  snapshot.settings.screenEdgeLight !== "off"
                    ? "border-white/30 bg-white/[0.14] text-white"
                    : "border-white/[0.08] bg-white/[0.04] text-[var(--atmos-text-secondary)] hover:text-white"
                }`}
              >
                <Sparkles className="h-3 w-3" />
                {snapshot.settings.screenEdgeLight === "off" ? "Edge" : "Ray"}
              </button>
              <button
                type="button"
                onClick={cycleShowcaseMode}
                title="Cycle Showcase (Lyrics / Cover Art / Vinyl / Off)"
                className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                  snapshot.settings.wallpaperShowcaseMode !== "none" ||
                  snapshot.settings.wallpaperShowLyrics
                    ? "border-white/30 bg-white/[0.14] text-white"
                    : "border-white/[0.08] bg-white/[0.04] text-[var(--atmos-text-secondary)] hover:text-white"
                }`}
              >
                <Disc3 className="h-3 w-3" />
                {snapshot.settings.wallpaperShowcaseMode === "vinyl"
                  ? "Vinyl"
                  : snapshot.settings.wallpaperShowcaseMode === "living-clock"
                    ? "Living"
                    : snapshot.settings.wallpaperShowcaseMode === "cover-art"
                      ? "Cover"
                      : snapshot.settings.wallpaperShowcaseMode === "lyrics" ||
                          snapshot.settings.wallpaperShowLyrics
                        ? "Lyrics"
                        : "Stage"}
              </button>
              <button
                type="button"
                onClick={cycleSleepTimer}
                title="Cycle Sleep Wind-Down Timer (15m / 30m / 60m / Off)"
                className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                  sleepState.active
                    ? "border-white/30 bg-white/[0.14] text-white"
                    : "border-white/[0.08] bg-white/[0.04] text-[var(--atmos-text-secondary)] hover:text-white"
                }`}
              >
                <Moon className="h-3 w-3" />
                {sleepState.active ? formatSleepRemaining(sleepState.remainingSeconds) : "Sleep"}
              </button>
              <button
                type="button"
                onClick={() => void showMainWindow()}
                className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/[0.1] px-2 py-1.5 text-[11px] font-medium text-white transition-colors hover:bg-white/[0.18]"
              >
                <AppWindow className="h-3 w-3" />
                Open
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Drag Ghost when pulling cover art onto screen for desktop lyrics */}
      {coverDrag && (
        <div
          style={{
            left: `${coverDrag.x - 22}px`,
            top: `${coverDrag.y - 22}px`,
          }}
          className={`pointer-events-none fixed z-50 flex h-11 w-11 items-center justify-center rounded-xl border shadow-2xl transition-transform ${
            coverDrag.armed
              ? "scale-110 border-emerald-400 bg-emerald-400/20"
              : "border-white/30 bg-white/10"
          }`}
        >
          {snapshot.media.artworkDataUrl ? (
            <img
              src={snapshot.media.artworkDataUrl}
              alt=""
              className="h-9 w-9 rounded-lg object-cover"
            />
          ) : (
            <Disc3 className="h-5 w-5 text-white" />
          )}
        </div>
      )}
    </div>
  );
}
