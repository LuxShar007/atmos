import { useRef, useState } from "react";
import { motion } from "motion/react";
import {
  Disc3,
  LayoutGrid,
  Move,
  Music2,
  Pause,
  Play,
  Settings,
  SkipBack,
  SkipForward,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import { showMainWindow } from "@/services/tauriBridge";
import type {
  AppSettings,
  MediaCommandAction,
  MediaState,
  QualityProfile,
  WallpaperCoverStyle,
} from "@/types/contracts";

interface DesktopControlDockProps {
  media: MediaState;
  settings: AppSettings;
  muted?: boolean;
  onControlMedia: (action: MediaCommandAction) => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onToggleMute?: () => void;
  onToggleLockscreen?: () => void;
  qualityProfile?: QualityProfile;
  reducedMotion?: boolean;
}

const COVER_CYCLE: ReadonlyArray<WallpaperCoverStyle> = [
  "oil-paint",
  "retro",
  "none",
];

export function DesktopControlDock({
  media,
  settings,
  muted = false,
  onControlMedia,
  onUpdateSettings,
  onToggleMute,
  qualityProfile = "balanced",
  reducedMotion = false,
}: DesktopControlDockProps) {
  const dragRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const [dragging, setDragging] = useState(false);

  if (settings.dockEnabled === false) {
    return null;
  }

  const isPlaying = media.activeSession?.playbackStatus === "playing";
  const isEco = qualityProfile === "power-saver";
  const lyricsActive =
    settings.wallpaperShowLyrics || settings.wallpaperShowcaseMode === "lyrics";
  const dockScale = Math.max(0.7, Math.min(1.5, settings.dockScale ?? 1.0));
  const dockPosX = Math.max(8, Math.min(92, settings.dockPosX ?? 50));
  const dockPosY = Math.max(8, Math.min(96, settings.dockPosY ?? 94));
  const springHover = reducedMotion ? undefined : { scale: 1.08, y: -3 };
  const springTap = reducedMotion ? undefined : { scale: 0.94 };
  const springTransition = { type: "spring" as const, stiffness: 440, damping: 27 };

  // The dock is intentionally more opaque than the wallpaper widgets so its controls
  // remain legible over bright, saturated, and high-motion backgrounds.
  const glassBtn =
    "relative flex shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/[0.12] bg-white/[0.055] text-white/80 shadow-[0_5px_16px_rgba(0,0,0,0.24),inset_0_1px_0_rgba(255,255,255,0.12)] transition-[background,border-color,color,box-shadow] duration-200 hover:border-white/25 hover:bg-white/[0.12] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B8A9FF]";

  const activeGlassBtn =
    "border-[rgba(var(--atmos-accent-rgb),0.58)] bg-[rgba(var(--atmos-accent-rgb),0.20)] text-white shadow-[0_0_18px_rgba(var(--atmos-accent-rgb),0.22),inset_0_1px_0_rgba(255,255,255,0.22)]";

  const cycleCoverStyle = () => {
    const current = settings.wallpaperCoverStyle ?? "none";
    const idx = COVER_CYCLE.indexOf(current);
    const next = COVER_CYCLE[(idx + 1) % COVER_CYCLE.length] ?? "oil-paint";
    onUpdateSettings({ wallpaperCoverStyle: next });
  };

  const toggleLyrics = () => {
    if (lyricsActive) {
      onUpdateSettings({ wallpaperShowLyrics: false, wallpaperShowcaseMode: "none" });
    } else {
      onUpdateSettings({ wallpaperShowLyrics: true, wallpaperShowcaseMode: "lyrics" });
    }
  };

  const cycleEdgeLight = () => {
    const order = ["off", "steady", "beat-orbit"] as const;
    const cur = settings.screenEdgeLight ?? "off";
    const next = order[(order.indexOf(cur) + 1) % order.length] ?? "off";
    onUpdateSettings({ screenEdgeLight: next });
  };

  const handleDockPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!settings.wallpaperEditMode) return;
    if ((e.target as HTMLElement).closest("button")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: dockPosX,
      origY: dockPosY,
    };
  };

  const handleDockPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dx = ((e.clientX - dragRef.current.startX) / Math.max(1, window.innerWidth)) * 100;
    const dy = ((e.clientY - dragRef.current.startY) / Math.max(1, window.innerHeight)) * 100;
    const nextX = Math.max(8, Math.min(92, Number((dragRef.current.origX + dx).toFixed(1))));
    const nextY = Math.max(8, Math.min(96, Number((dragRef.current.origY + dy).toFixed(1))));
    onUpdateSettings({ dockPosX: nextX, dockPosY: nextY });
  };

  const handleDockPointerUp = () => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setDragging(false);
  };

  return (
    <div
      data-testid="desktop-control-dock"
      onPointerDown={handleDockPointerDown}
      onPointerMove={handleDockPointerMove}
      onPointerUp={handleDockPointerUp}
      onPointerCancel={handleDockPointerUp}
      style={{
        left: `${dockPosX}%`,
        top: `${dockPosY}%`,
        transform: `translate(-50%, -100%) scale(${dockScale})`,
        transformOrigin: "bottom center",
      }}
      className={`pointer-events-auto fixed z-40 isolate flex flex-col items-center gap-2.5 overflow-hidden rounded-[26px] border border-white/[0.14] px-3 py-2.5 shadow-[0_20px_52px_rgba(0,0,0,0.42),inset_0_1px_0_rgba(255,255,255,0.18),inset_0_0_0_1px_rgba(255,255,255,0.035)] ring-1 ring-inset ring-white/[0.035] select-none ${
        isEco
          ? "bg-[#101116]/95"
          : "bg-gradient-to-b from-[#292934]/90 via-[#17171f]/88 to-[#0b0b10]/94 backdrop-blur-2xl backdrop-saturate-150"
      } ${
        settings.wallpaperEditMode
          ? `border-dashed border-[#B8A9FF]/65 ${dragging ? "cursor-grabbing" : "cursor-grab"}`
          : ""
      }`}
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[inherit]">
        {!isEco && (
          <span className="absolute -top-16 left-1/2 h-28 w-56 -translate-x-1/2 rounded-full bg-[rgba(var(--atmos-accent-rgb),0.19)] blur-3xl" />
        )}
        <span className="absolute inset-0 bg-[linear-gradient(125deg,rgba(255,255,255,0.075)_0%,transparent_34%,transparent_72%,rgba(255,255,255,0.025)_100%)]" />
        <span className="absolute inset-x-7 top-0 h-px bg-gradient-to-r from-transparent via-white/35 to-transparent" />
      </div>

      <div className="relative z-10 flex flex-col items-center gap-2.5">
        {settings.wallpaperEditMode && (
          <span className="rounded-full border border-white/10 bg-black/35 px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.16em] text-white/70">
            {dragging ? "Moving dock" : "Drag to reposition"}
          </span>
        )}

        {/* Primary transport controls */}
        <div className="flex items-center gap-2.5">
          <motion.button
            type="button"
            whileHover={springHover}
            whileTap={springTap}
            transition={springTransition}
            title={`Edge Light: ${settings.screenEdgeLight ?? "off"}`}
            aria-label="Cycle screen edge light"
            aria-pressed={(settings.screenEdgeLight ?? "off") !== "off"}
            onClick={cycleEdgeLight}
            className={`h-10 w-10 ${glassBtn} ${isEco ? "bg-[#191a20]" : "backdrop-blur-xl"} ${
              (settings.screenEdgeLight ?? "off") !== "off" ? activeGlassBtn : ""
            }`}
          >
            <Sparkles className="h-[17px] w-[17px]" />
          </motion.button>

          <motion.button
            type="button"
            whileHover={springHover}
            whileTap={springTap}
            transition={springTransition}
            title="Previous track"
            aria-label="Previous track"
            onClick={() => onControlMedia("previous")}
            className={`h-10 w-10 ${glassBtn} ${isEco ? "bg-[#191a20]" : "backdrop-blur-xl"}`}
          >
            <SkipBack className="h-[17px] w-[17px]" />
          </motion.button>

          <motion.button
            type="button"
            whileHover={reducedMotion ? undefined : { scale: 1.06, y: -2 }}
            whileTap={springTap}
            transition={springTransition}
            title={isPlaying ? "Pause" : "Play"}
            aria-label={isPlaying ? "Pause playback" : "Play playback"}
            className={`relative flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-white/35 text-white shadow-[0_8px_24px_rgba(var(--atmos-accent-rgb),0.32),inset_0_1px_0_rgba(255,255,255,0.38)] transition-[filter,box-shadow] duration-200 hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B8A9FF] ${
              isEco
                ? "bg-[#4c3b86]"
                : "bg-[linear-gradient(145deg,rgba(var(--atmos-accent-rgb),0.96),rgba(var(--atmos-accent-rgb),0.62))]"
            }`}
            onClick={() => onControlMedia(isPlaying ? "pause" : "play")}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-full bg-[radial-gradient(circle_at_28%_18%,rgba(255,255,255,0.42),transparent_58%)]"
            />
            {isPlaying ? (
              <Pause className="relative z-10 h-5 w-5" />
            ) : (
              <Play className="relative z-10 h-5 w-5 translate-x-[1px]" />
            )}
          </motion.button>

          <motion.button
            type="button"
            whileHover={springHover}
            whileTap={springTap}
            transition={springTransition}
            title="Next track"
            aria-label="Next track"
            onClick={() => onControlMedia("next")}
            className={`h-10 w-10 ${glassBtn} ${isEco ? "bg-[#191a20]" : "backdrop-blur-xl"}`}
          >
            <SkipForward className="h-[17px] w-[17px]" />
          </motion.button>

          <motion.button
            type="button"
            whileHover={springHover}
            whileTap={springTap}
            transition={springTransition}
            title="Toggle Vinyl showcase"
            aria-label="Toggle Vinyl showcase"
            aria-pressed={settings.wallpaperShowcaseMode === "vinyl"}
            onClick={() =>
              onUpdateSettings({
                wallpaperShowcaseMode:
                  settings.wallpaperShowcaseMode === "vinyl" ? "none" : "vinyl",
                wallpaperShowLyrics: settings.wallpaperShowcaseMode === "vinyl",
              })
            }
            className={`h-10 w-10 ${glassBtn} ${isEco ? "bg-[#191a20]" : "backdrop-blur-xl"} ${
              settings.wallpaperShowcaseMode === "vinyl" ? activeGlassBtn : ""
            }`}
          >
            <Disc3 className="h-[17px] w-[17px]" />
          </motion.button>
        </div>

        {/* Secondary tools, grouped into one compact utility rail */}
        <div className="flex items-center gap-2 border-t border-white/[0.09] pt-2.5">
          <div className="flex items-center gap-1.5">
            <motion.button
              type="button"
              whileHover={springHover}
              whileTap={springTap}
              transition={springTransition}
              title="Toggle Lyrics"
              aria-label="Toggle Lyrics"
              aria-pressed={Boolean(lyricsActive)}
              onClick={toggleLyrics}
              className={`h-8 w-8 ${glassBtn} ${isEco ? "bg-[#191a20]" : "backdrop-blur-xl"} ${
                lyricsActive ? activeGlassBtn : ""
              }`}
            >
              <Music2 className="h-4 w-4" />
            </motion.button>

            <motion.button
              type="button"
              whileHover={springHover}
              whileTap={springTap}
              transition={springTransition}
              title={`Cover Style: ${settings.wallpaperCoverStyle ?? "none"}`}
              aria-label="Cycle cover background style"
              aria-pressed={(settings.wallpaperCoverStyle ?? "none") !== "none"}
              onClick={cycleCoverStyle}
              className={`h-8 w-8 ${glassBtn} ${isEco ? "bg-[#191a20]" : "backdrop-blur-xl"} ${
                (settings.wallpaperCoverStyle ?? "none") !== "none" ? activeGlassBtn : ""
              }`}
            >
              <Sparkles className="h-4 w-4" />
            </motion.button>

            <motion.button
              type="button"
              whileHover={springHover}
              whileTap={springTap}
              transition={springTransition}
              title="Toggle Desktop Widgets"
              aria-label="Toggle Desktop Widgets"
              aria-pressed={Boolean(settings.wallpaperShowWidgets)}
              onClick={() =>
                onUpdateSettings({ wallpaperShowWidgets: !settings.wallpaperShowWidgets })
              }
              className={`h-8 w-8 ${glassBtn} ${isEco ? "bg-[#191a20]" : "backdrop-blur-xl"} ${
                settings.wallpaperShowWidgets ? activeGlassBtn : ""
              }`}
            >
              <LayoutGrid className="h-4 w-4" />
            </motion.button>
          </div>

          <span aria-hidden="true" className="h-5 w-px bg-gradient-to-b from-transparent via-white/20 to-transparent" />

          <motion.button
            type="button"
            whileHover={reducedMotion ? undefined : { scale: 1.045, y: -2 }}
            whileTap={springTap}
            transition={springTransition}
            title="Open Atmos Settings"
            aria-label="Open Atmos Settings"
            onClick={() => void showMainWindow()}
            className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-[rgba(var(--atmos-accent-rgb),0.42)] bg-[rgba(var(--atmos-accent-rgb),0.16)] px-3.5 text-[11px] font-semibold tracking-[0.01em] text-white shadow-[0_5px_18px_rgba(var(--atmos-accent-rgb),0.16),inset_0_1px_0_rgba(255,255,255,0.22)] transition-[background,border-color,box-shadow] duration-200 hover:border-[rgba(var(--atmos-accent-rgb),0.68)] hover:bg-[rgba(var(--atmos-accent-rgb),0.25)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B8A9FF] ${
              isEco ? "bg-[#2b2541]" : "backdrop-blur-xl"
            }`}
          >
            <Settings className="h-3.5 w-3.5" />
            <span>Settings</span>
          </motion.button>

          <span aria-hidden="true" className="h-5 w-px bg-gradient-to-b from-transparent via-white/20 to-transparent" />

          <div className="flex items-center gap-1.5">
            <motion.button
              type="button"
              whileHover={springHover}
              whileTap={springTap}
              transition={springTransition}
              title={settings.wallpaperEditMode ? "Done dragging widgets" : "Drag widgets on screen"}
              aria-label="Toggle desktop drag mode"
              aria-pressed={Boolean(settings.wallpaperEditMode)}
              onClick={() =>
                onUpdateSettings({
                  wallpaperEditMode: !settings.wallpaperEditMode,
                  wallpaperShowWidgets: true,
                })
              }
              className={`h-8 w-8 ${glassBtn} ${isEco ? "bg-[#191a20]" : "backdrop-blur-xl"} ${
                settings.wallpaperEditMode ? activeGlassBtn : ""
              }`}
            >
              <Move className="h-4 w-4" />
            </motion.button>

            <motion.button
              type="button"
              whileHover={springHover}
              whileTap={springTap}
              transition={springTransition}
              title={muted ? "Unmute" : "Mute"}
              aria-label={muted ? "Unmute audio" : "Mute audio"}
              aria-pressed={Boolean(muted)}
              onClick={() => onToggleMute?.()}
              className={`h-8 w-8 ${glassBtn} ${isEco ? "bg-[#191a20]" : "backdrop-blur-xl"} ${
                muted ? activeGlassBtn : ""
              }`}
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </motion.button>
          </div>
        </div>
      </div>
    </div>
  );
}
