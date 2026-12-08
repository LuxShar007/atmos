import { useRef, useState } from "react";
import { motion } from "motion/react";
import {
  Disc3,
  LayoutGrid,
  Lock,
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
  "default-cover",
  "moving-cover",
  "animated-cover",
  "oil-paint",
  "retro",
  "motion-video",
  "crumpled-paper",
  "none",
];

export function DesktopControlDock({
  media,
  settings,
  muted = false,
  onControlMedia,
  onUpdateSettings,
  onToggleMute,
  onToggleLockscreen,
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
  const springHover = reducedMotion ? undefined : { scale: 1.18, y: -4 };
  const springTap = reducedMotion ? undefined : { scale: 0.9 };
  const springTransition = { type: "spring" as const, stiffness: 460, damping: 24 };

  const glassBtn =
    "flex cursor-pointer items-center justify-center rounded-full border border-white/18 bg-white/[0.10] text-white/90 shadow-[0_8px_24px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.2)] transition-colors duration-150 hover:border-white/35 hover:bg-white/[0.18] hover:text-white focus-visible:outline-2 focus-visible:outline-[#B8A9FF]";

  const activeGlassBtn =
    "border-[#B8A9FF]/60 bg-[#9D7BFF]/28 text-white shadow-[0_0_20px_rgba(157,123,255,0.35),inset_0_1px_0_rgba(255,255,255,0.28)]";

  const cycleCoverStyle = () => {
    const current = settings.wallpaperCoverStyle ?? "none";
    const idx = COVER_CYCLE.indexOf(current);
    const next = COVER_CYCLE[(idx + 1) % COVER_CYCLE.length] ?? "default-cover";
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
      style={{
        left: `${dockPosX}%`,
        top: `${dockPosY}%`,
        transform: `translate(-50%, -100%) scale(${dockScale})`,
        transformOrigin: "bottom center",
      }}
      className={`pointer-events-auto fixed z-40 flex flex-col items-center gap-2.5 bg-transparent px-3 py-1.5 select-none ${
        settings.wallpaperEditMode
          ? `rounded-2xl border border-dashed border-[#B8A9FF]/50 bg-black/25 ${dragging ? "cursor-grabbing" : "cursor-grab"}`
          : ""
      }`}
    >
      {settings.wallpaperEditMode && (
        <span className="rounded-full bg-white/10 px-2 py-0.5 text-[9px] font-medium uppercase tracking-wider text-white/75">
          Drag Dock to Reposition
        </span>
      )}
      {/* Top Row: 5 large frosted-glass circular controls */}
      <div className="flex items-center gap-3">
        <motion.button
          type="button"
          whileHover={springHover}
          whileTap={springTap}
          transition={springTransition}
          title={`Edge Light: ${settings.screenEdgeLight ?? "off"}`}
          aria-label="Cycle screen edge light"
          onClick={cycleEdgeLight}
          className={`h-9 w-9 ${glassBtn} ${isEco ? "bg-[#12141E]/80" : "backdrop-blur-xl"} ${
            (settings.screenEdgeLight ?? "off") !== "off" ? activeGlassBtn : ""
          }`}
        >
          <Sparkles className="h-4 w-4" />
        </motion.button>

        <motion.button
          type="button"
          whileHover={springHover}
          whileTap={springTap}
          transition={springTransition}
          title="Previous track"
          aria-label="Previous track"
          onClick={() => onControlMedia("previous")}
          className={`h-10 w-10 ${glassBtn} ${isEco ? "bg-[#12141E]/80" : "backdrop-blur-xl"}`}
        >
          <SkipBack className="h-4.5 w-4.5" />
        </motion.button>

        <motion.button
          type="button"
          whileHover={springHover}
          whileTap={springTap}
          transition={springTransition}
          title={isPlaying ? "Pause" : "Play"}
          aria-label={isPlaying ? "Pause playback" : "Play playback"}
          onClick={() => onControlMedia(isPlaying ? "pause" : "play")}
          className={`h-12 w-12 ${glassBtn} ${isEco ? "bg-[#12141E]/85" : "backdrop-blur-xl"} border-white/30 bg-white/[0.14]`}
        >
          {isPlaying ? (
            <Pause className="h-5 w-5" />
          ) : (
            <Play className="h-5 w-5 translate-x-[0.5px]" />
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
          className={`h-10 w-10 ${glassBtn} ${isEco ? "bg-[#12141E]/80" : "backdrop-blur-xl"}`}
        >
          <SkipForward className="h-4.5 w-4.5" />
        </motion.button>

        <motion.button
          type="button"
          whileHover={springHover}
          whileTap={springTap}
          transition={springTransition}
          title="Toggle Vinyl showcase"
          aria-label="Toggle Vinyl showcase"
          onClick={() =>
            onUpdateSettings({
              wallpaperShowcaseMode:
                settings.wallpaperShowcaseMode === "vinyl" ? "none" : "vinyl",
              wallpaperShowLyrics: settings.wallpaperShowcaseMode === "vinyl",
            })
          }
          className={`h-9 w-9 ${glassBtn} ${isEco ? "bg-[#12141E]/80" : "backdrop-blur-xl"} ${
            settings.wallpaperShowcaseMode === "vinyl" ? activeGlassBtn : ""
          }`}
        >
          <Disc3 className="h-4 w-4" />
        </motion.button>
      </div>

      {/* Bottom Row: 3 left toggles + center Settings pill + 3 right controls */}
      <div className="flex items-center gap-2.5">
        <motion.button
          type="button"
          whileHover={springHover}
          whileTap={springTap}
          transition={springTransition}
          title="Toggle Lyrics"
          aria-label="Toggle Lyrics"
          onClick={toggleLyrics}
          className={`h-8 w-8 ${glassBtn} ${isEco ? "bg-[#12141E]/80" : "backdrop-blur-xl"} ${lyricsActive ? activeGlassBtn : ""}`}
        >
          <Music2 className="h-3.5 w-3.5" />
        </motion.button>

        <motion.button
          type="button"
          whileHover={springHover}
          whileTap={springTap}
          transition={springTransition}
          title={`Cover Style: ${settings.wallpaperCoverStyle ?? "none"}`}
          aria-label="Cycle cover background style"
          onClick={cycleCoverStyle}
          className={`h-8 w-8 ${glassBtn} ${isEco ? "bg-[#12141E]/80" : "backdrop-blur-xl"} ${
            (settings.wallpaperCoverStyle ?? "none") !== "none" ? activeGlassBtn : ""
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
        </motion.button>

        <motion.button
          type="button"
          whileHover={springHover}
          whileTap={springTap}
          transition={springTransition}
          title="Toggle Desktop Widgets"
          aria-label="Toggle Desktop Widgets"
          onClick={() =>
            onUpdateSettings({ wallpaperShowWidgets: !settings.wallpaperShowWidgets })
          }
          className={`h-8 w-8 ${glassBtn} ${isEco ? "bg-[#12141E]/80" : "backdrop-blur-xl"} ${
            settings.wallpaperShowWidgets ? activeGlassBtn : ""
          }`}
        >
          <LayoutGrid className="h-3.5 w-3.5" />
        </motion.button>

        <motion.button
          type="button"
          whileHover={reducedMotion ? undefined : { scale: 1.08, y: -3 }}
          whileTap={springTap}
          transition={springTransition}
          title="Open Atmos Settings"
          aria-label="Open Atmos Settings"
          onClick={() => void showMainWindow()}
          className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-white/25 bg-white/[0.10] px-4 text-[12px] font-medium text-white/95 shadow-[0_6px_18px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.22)] transition-colors duration-150 hover:border-white/40 hover:bg-white/[0.18] focus-visible:outline-2 focus-visible:outline-[#B8A9FF] ${
            isEco ? "bg-[#12141E]/85" : "backdrop-blur-xl"
          }`}
        >
          <Settings className="h-3.5 w-3.5" />
          <span>Settings</span>
        </motion.button>

        <motion.button
          type="button"
          whileHover={springHover}
          whileTap={springTap}
          transition={springTransition}
          title={settings.wallpaperEditMode ? "Done dragging widgets" : "Drag widgets on screen"}
          aria-label="Toggle desktop drag mode"
          onClick={() =>
            onUpdateSettings({
              wallpaperEditMode: !settings.wallpaperEditMode,
              wallpaperShowWidgets: true,
            })
          }
          className={`h-8 w-8 ${glassBtn} ${isEco ? "bg-[#12141E]/80" : "backdrop-blur-xl"} ${
            settings.wallpaperEditMode ? activeGlassBtn : ""
          }`}
        >
          <Move className="h-3.5 w-3.5" />
        </motion.button>

        <motion.button
          type="button"
          whileHover={springHover}
          whileTap={springTap}
          transition={springTransition}
          title={muted ? "Unmute" : "Mute"}
          aria-label={muted ? "Unmute audio" : "Mute audio"}
          onClick={() => onToggleMute?.()}
          className={`h-8 w-8 ${glassBtn} ${isEco ? "bg-[#12141E]/80" : "backdrop-blur-xl"} ${muted ? activeGlassBtn : ""}`}
        >
          {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
        </motion.button>

        <motion.button
          type="button"
          whileHover={springHover}
          whileTap={springTap}
          transition={springTransition}
          title="Lockscreen view"
          aria-label="Toggle lockscreen"
          onClick={() => onToggleLockscreen?.()}
          className={`h-8 w-8 ${glassBtn} ${isEco ? "bg-[#12141E]/80" : "backdrop-blur-xl"}`}
        >
          <Lock className="h-3.5 w-3.5" />
        </motion.button>
      </div>
    </div>
  );
}
