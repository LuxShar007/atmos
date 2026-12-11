import { useEffect, useRef, useState, type CSSProperties } from "react";
import { invoke } from "@tauri-apps/api/core";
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
import { currentMonitor, getCurrentWindow } from "@tauri-apps/api/window";
import { LogicalPosition, LogicalSize } from "@tauri-apps/api/dpi";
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
import { isDesktopRuntime, reportCompanionBounds, showMainWindow } from "@/services/tauriBridge";
import { useUpdaterState } from "@/services/updaterService";
import { formatDurationSeconds } from "@/lib/formatters";
import { LYRICS_MOTION_PRESETS } from "@/features/lyrics/lyricsMotions";
import type { ScreenEdgeLightMode, WallpaperCoverStyle, WallpaperShowcaseMode } from "@/types/contracts";

function hexToRgbChannels(hex: string): string {
  const normalized = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) return "124, 92, 255";
  const value = Number.parseInt(normalized, 16);
  return `${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}`;
}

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
  const [orbHovered, setOrbHovered] = useState(false);
  const [panelMounted, setPanelMounted] = useState(false);
  const companionExpanded = expanded && snapshot?.settings.companionVisible !== false;
  const updater = useUpdaterState();
  const [sleepState, setSleepState] = useState<SleepTimerState>(() => getSleepTimerState());
  const [coverDrag, setCoverDrag] = useState<{
    x: number;
    y: number;
    armed: boolean;
  } | null>(null);
  const dragStartPos = useRef<{ x: number; y: number } | null>(null);
  const didDragRef = useRef(false);
  const orbClickTimerRef = useRef<number | null>(null);
  const prevWindowWidthRef = useRef<number | null>(null);
  const resizeSeqRef = useRef(0);

  useEffect(() => {
    document.body.classList.remove("atmos-main-body");
    document.body.classList.add("atmos-companion-body");
    return subscribeSleepTimer(setSleepState);
  }, []);

  useEffect(() => () => {
    if (orbClickTimerRef.current !== null) {
      window.clearTimeout(orbClickTimerRef.current);
    }
  }, []);

  // Serialize native window resize/reposition to prevent WebView2 DWM line glitches
  // and stuck states: expand HWND before showing the panel, and fade out the panel
  // before shrinking the HWND.
  const compactWindowSize = snapshot?.settings.companionMiniDot ? 44 : 96;
  useEffect(() => {
    if (!isDesktopRuntime()) return;
    const seq = ++resizeSeqRef.current;
    const companionWindow = getCurrentWindow();
    const width = companionExpanded ? 416 : compactWindowSize;
    const height = companionExpanded ? 548 : compactWindowSize;
    let closeTimer: number | null = null;
    let unmountTimer: number | null = null;

    const applyWindowGeometry = async () => {
      try {
        const monitor = await currentMonitor();
        if (seq !== resizeSeqRef.current) return;
        const scale = Math.max(1, monitor?.scaleFactor ?? 1);
        const prevWidth = prevWindowWidthRef.current;
        let nextX: number | null = null;
        let nextY: number | null = null;

        if (prevWidth !== null) {
          const outerPos = await companionWindow.outerPosition().catch(() => null);
          if (outerPos && seq === resizeSeqRef.current) {
            const curX = outerPos.x / scale;
            const curY = outerPos.y / scale;
            const centerX = curX + prevWidth / 2;
            nextX = centerX - width / 2;
            nextY = curY;
          }
        }

        if (monitor) {
          const monX = monitor.position.x / scale;
          const monY = monitor.position.y / scale;
          const monW = monitor.size.width / scale;
          const monH = monitor.size.height / scale;
          if (nextX === null || nextY === null) {
            nextX = monX + (monW - width) / 2;
            nextY = monY + 12;
          } else {
            nextX = Math.max(monX + 8, Math.min(monX + monW - width - 8, nextX));
            nextY = Math.max(monY + 8, Math.min(monY + monH - height - 8, nextY));
          }
        }

        if (seq !== resizeSeqRef.current) return;
        await companionWindow.setSize(new LogicalSize(width, height));
        if (nextX !== null && nextY !== null && seq === resizeSeqRef.current) {
          await companionWindow.setPosition(new LogicalPosition(nextX, nextY));
        }
        if (seq === resizeSeqRef.current) {
          prevWindowWidthRef.current = width;
        }
      } catch {
        // Preserve the companion window if a platform rejects runtime resizing.
      }
    };

    if (companionExpanded) {
      void applyWindowGeometry().then(() => {
        if (seq === resizeSeqRef.current) {
          setPanelMounted(true);
        }
      });
    } else {
      unmountTimer = window.setTimeout(() => {
        if (seq === resizeSeqRef.current) setPanelMounted(false);
      }, 0);
      closeTimer = window.setTimeout(() => {
        if (seq === resizeSeqRef.current) {
          void applyWindowGeometry();
        }
      }, 150);
    }

    return () => {
      if (unmountTimer !== null) window.clearTimeout(unmountTimer);
      if (closeTimer !== null) window.clearTimeout(closeTimer);
    };
  }, [companionExpanded, compactWindowSize]);

  const companionVisible = snapshot?.settings.companionVisible !== false;
  useEffect(() => {
    if (!isDesktopRuntime()) return;
    const win = getCurrentWindow();
    let disposed = false;

    const pushBounds = async () => {
      if (disposed) return;
      try {
        const [outerPos, outerSize, monitor] = await Promise.all([
          win.outerPosition(),
          win.outerSize(),
          currentMonitor(),
        ]);
        if (disposed) return;
        const scale = Math.max(1, monitor?.scaleFactor ?? 1);
        const monX = (monitor?.position.x ?? 0) / scale;
        const monY = (monitor?.position.y ?? 0) / scale;
        const w = outerSize.width / scale;
        const cx = outerPos.x / scale - monX + w / 2;
        const orbDiameter = companionExpanded || orbHovered ? 72 : 36;
        const cy = outerPos.y / scale - monY + 12 + orbDiameter / 2;
        await reportCompanionBounds({
          cx,
          cy,
          radius: orbDiameter / 2,
          visible: companionVisible,
        });
      } catch {
        // Ignore transient window geometry errors
      }
    };

    void pushBounds();
    let unlistenMove: (() => void) | undefined;
    void win.onMoved(() => {
      void pushBounds();
    }).then((fn) => {
      if (disposed) fn();
      else unlistenMove = fn;
    });

    return () => {
      disposed = true;
      unlistenMove?.();
    };
  }, [companionVisible, companionExpanded, orbHovered]);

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
  const companionAccent =
    snapshot.scene.albumArtTint && snapshot.scene.extractedPalette?.[0]
      ? snapshot.scene.extractedPalette[0]
      : activeTheme?.colors.accent ?? "#7C5CFF";
  const companionHighlight =
    snapshot.scene.albumArtTint && snapshot.scene.extractedPalette?.[1]
      ? snapshot.scene.extractedPalette[1]
      : activeTheme?.colors.highlight ?? "#B8A9FF";
  const companionAccentStyle = {
    "--atmos-accent": companionAccent,
    "--atmos-highlight": companionHighlight,
    "--atmos-accent-rgb": hexToRgbChannels(companionAccent),
    "--atmos-highlight-rgb": hexToRgbChannels(companionHighlight),
  } as CSSProperties;

  const handleOrbMouseDown = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    didDragRef.current = false;
    dragStartPos.current = { x: e.clientX, y: e.clientY };
  };

  const handleOrbMouseUp = () => {
    dragStartPos.current = null;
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
    dragStartPos.current = null;
    if (orbClickTimerRef.current !== null) {
      window.clearTimeout(orbClickTimerRef.current);
      orbClickTimerRef.current = null;
    }
    if (clickThrough || didDragRef.current) {
      didDragRef.current = false;
      return;
    }

    // Wait briefly so a double-click launches Atmos AI without also toggling
    // the companion controls twice during the browser's click sequence.
    orbClickTimerRef.current = window.setTimeout(() => {
      orbClickTimerRef.current = null;
      setExpanded((prev) => !prev);
    }, 260);
  };

  const handleOrbDoubleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (orbClickTimerRef.current !== null) {
      window.clearTimeout(orbClickTimerRef.current);
      orbClickTimerRef.current = null;
    }
    if (clickThrough || didDragRef.current) return;
    void invoke("toggle_ai_window", { visible: true }).catch(() => {
      // Preserve access to the legacy AI page if the floating surface cannot open.
      void showMainWindow();
    });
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

  const nextEdgeLightMode = (): ScreenEdgeLightMode => {
    const cur = snapshot.settings.screenEdgeLight ?? "off";
    if (cur === "off") return "steady";
    if (cur === "steady") return "beat-orbit";
    return "off";
  };

  const cycleShowcaseMode = () => {
    const cur: WallpaperShowcaseMode =
      snapshot.settings.wallpaperShowcaseMode && snapshot.settings.wallpaperShowcaseMode !== "none"
        ? snapshot.settings.wallpaperShowcaseMode
        : snapshot.settings.wallpaperShowLyrics
          ? "lyrics"
          : "none";
    const order: WallpaperShowcaseMode[] = ["lyrics", "cover-art", "vinyl", "none"];
    const next = order[(order.indexOf(cur) + 1) % order.length]!;
    void updateSettings({
      wallpaperShowcaseMode: next,
      wallpaperShowLyrics: next === "lyrics",
    });
    if (next !== "none" && !snapshot.settings.desktopWallpaperEnabled) {
      void toggleWallpaper(true);
    }
  };

  const isMiniDot = snapshot.settings.companionMiniDot && !companionExpanded;
  const pos = snapshot.media.positionSecs ?? 0;
  const dur = snapshot.media.durationSecs ?? 0;
  const playbackProgress = dur > 0 ? Math.max(0, Math.min(1, pos / dur)) : 0;
  const ringCircumference = 2 * Math.PI * 34;

  return (
    <div style={companionAccentStyle} className="flex h-screen w-screen flex-col items-center bg-transparent pt-3 select-none">
      {/* Crystal-Clear GPU-Animated Atmos Droplet / Orb (Minimized idle -> Medium on hover -> Full panel on click) */}
      <motion.button
        type="button"
        aria-label="Toggle Atmos orb controls"
        title="Hover to preview · Click for controls · Double-click for Atmos AI · Drag to move"
        onMouseEnter={() => setOrbHovered(true)}
        onMouseDown={handleOrbMouseDown}
        onMouseUp={handleOrbMouseUp}
        onMouseLeave={() => {
          setOrbHovered(false);
          handleOrbMouseUp();
        }}
        onMouseMove={handleOrbMouseMove}
        onClick={handleOrbClick}
        onDoubleClick={handleOrbDoubleClick}
        animate={{
          width: isMiniDot ? 24 : companionExpanded || orbHovered ? 72 : 36,
          height: isMiniDot ? 24 : companionExpanded || orbHovered ? 72 : 36,
        }}
        whileHover={reducedMotion ? undefined : { scale: isMiniDot ? 1.18 : 1.06 }}
        whileTap={reducedMotion ? undefined : { scale: 0.94 }}
        transition={{ type: "spring", stiffness: 420, damping: 26 }}
        className="group/orb relative isolate flex cursor-pointer items-center justify-center overflow-hidden rounded-full border border-white/40 bg-transparent shadow-[0_2px_8px_rgba(0,0,0,0.28),inset_0_1.5px_2px_rgba(255,255,255,0.75),inset_0_-6px_14px_rgba(0,0,0,0.18)] before:pointer-events-none before:absolute before:inset-[3px] before:rounded-full before:border before:border-white/18 before:content-[''] after:pointer-events-none after:absolute after:inset-0 after:rounded-full after:content-[''] after:bg-[radial-gradient(ellipse_at_30%_12%,rgba(255,255,255,0.68),transparent_36%),radial-gradient(ellipse_at_76%_88%,rgba(145,120,255,0.20),transparent_48%)] after:opacity-80"
      >
        <span aria-hidden="true" className="pointer-events-none absolute left-[18%] top-[10%] z-20 h-[22%] w-[46%] -rotate-[28deg] rounded-full bg-gradient-to-r from-white/70 via-white/25 to-transparent blur-[1px] opacity-80" />
        <span aria-hidden="true" className="pointer-events-none absolute inset-[9%] z-[5] rounded-full bg-[radial-gradient(circle_at_50%_45%,rgba(255,255,255,0.14),transparent_62%)] shadow-[inset_0_0_22px_rgba(255,255,255,0.12)]" />
        {/* Thin Circular Playback Progress Ring */}
        {!isMiniDot && dur > 0 && (
          <svg
            viewBox="0 0 72 72"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-30 h-full w-full -rotate-90"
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
          <span className="pointer-events-none absolute z-40 flex items-center justify-center">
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
        {(isDesktopRuntime() ? panelMounted : companionExpanded) && (
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? undefined : { opacity: 0, y: -6 }}
            transition={
              reducedMotion
                ? { duration: 0 }
                : { duration: 0.14, ease: [0.22, 1, 0.36, 1] }
            }
            style={{
              background: `linear-gradient(150deg, rgba(255, 255, 255, ${(glassAlpha * 0.16).toFixed(2)}) 0%, rgba(14, 16, 24, ${(glassAlpha * 0.56).toFixed(2)}) 100%)`,
            }}
            className="mt-2.5 w-[386px] space-y-2.5 rounded-2xl border border-white/25 p-3.5 shadow-[0_14px_36px_rgba(0,0,0,0.42),inset_0_1px_0_rgba(255,255,255,0.36)] backdrop-blur-2xl"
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
                  {dur > 0 && (
                    <div className="mt-0.5 flex items-center gap-1.5 text-[9px] tabular-nums text-white/55">
                      <span>{formatDurationSeconds(pos)}</span>
                      <span className="h-1 flex-1 overflow-hidden rounded-full bg-white/15">
                        <span
                          className="block h-full rounded-full bg-[var(--atmos-highlight)] transition-all duration-300"
                          style={{ width: `${Math.round(playbackProgress * 100)}%` }}
                        />
                      </span>
                      <span>{formatDurationSeconds(dur)}</span>
                    </div>
                  )}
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

            {/* Desktop Cover Art Shader Mode Quick Switcher (Oil Paint & Retro) */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10px] font-medium text-white/65">
                <span>Cover Background</span>
                <span className="text-white/80">
                  {snapshot.settings.wallpaperCoverStyle === "oil-paint"
                    ? "Oil Paint"
                    : snapshot.settings.wallpaperCoverStyle === "retro"
                      ? "Retro"
                      : "Off"}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: "none", label: "Off" },
                    { id: "oil-paint", label: "Oil Paint" },
                    { id: "retro", label: "Retro" },
                  ] as ReadonlyArray<{ id: WallpaperCoverStyle; label: string }>
                ).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      void updateSettings({
                        wallpaperCoverStyle: c.id,
                        ...(c.id !== "none" && snapshot.settings.desktopExperienceMode === "desktop"
                          ? { desktopExperienceMode: "cinema" }
                          : {}),
                      });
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

            {/* Wallpaper, Edge Light, Showcase, Lock Screen, Sleep & Open Atmos */}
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
                {snapshot.settings.screenEdgeLight === "beat-orbit"
                  ? "Orbit"
                  : snapshot.settings.screenEdgeLight === "steady"
                    ? "Glow"
                    : "Edge"}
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
                {updater.status === "available" && updater.availableVersion
                  ? `Update v${updater.availableVersion}`
                  : "Open"}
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
