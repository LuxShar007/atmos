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
}: DesktopControlDockProps) {
  const isPlaying = media.activeSession?.playbackStatus === "playing";
  const isEco = qualityProfile === "power-saver";
  const lyricsActive =
    settings.wallpaperShowLyrics || settings.wallpaperShowcaseMode === "lyrics";

  const glassBtn =
    "flex cursor-pointer items-center justify-center rounded-full border border-white/18 bg-white/[0.10] text-white/90 shadow-[0_8px_24px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.2)] transition-all duration-150 hover:border-white/35 hover:bg-white/[0.18] hover:text-white active:scale-95 focus-visible:outline-2 focus-visible:outline-[#B8A9FF]";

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

  return (
    <div
      data-testid="desktop-control-dock"
      className={`pointer-events-auto fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 flex-col items-center gap-2 rounded-3xl px-3 py-2 select-none ${
        isEco ? "bg-[#0B0C11]/90" : "bg-[#0B0C11]/45 backdrop-blur-xl"
      }`}
    >
      {/* Top Row: 5 circular playback & ambience controls */}
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          title={`Edge Light: ${settings.screenEdgeLight ?? "off"}`}
          aria-label="Cycle screen edge light"
          onClick={cycleEdgeLight}
          className={`h-8 w-8 ${glassBtn} ${
            (settings.screenEdgeLight ?? "off") !== "off" ? activeGlassBtn : ""
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          title="Previous track"
          aria-label="Previous track"
          onClick={() => onControlMedia("previous")}
          className={`h-9 w-9 ${glassBtn}`}
        >
          <SkipBack className="h-4 w-4" />
        </button>

        <button
          type="button"
          title={isPlaying ? "Pause" : "Play"}
          aria-label={isPlaying ? "Pause playback" : "Play playback"}
          onClick={() => onControlMedia(isPlaying ? "pause" : "play")}
          className={`h-11 w-11 ${glassBtn} border-white/25 bg-white/[0.16]`}
        >
          {isPlaying ? (
            <Pause className="h-4.5 w-4.5" />
          ) : (
            <Play className="h-4.5 w-4.5 translate-x-[0.5px]" />
          )}
        </button>

        <button
          type="button"
          title="Next track"
          aria-label="Next track"
          onClick={() => onControlMedia("next")}
          className={`h-9 w-9 ${glassBtn}`}
        >
          <SkipForward className="h-4 w-4" />
        </button>

        <button
          type="button"
          title="Toggle Vinyl showcase"
          aria-label="Toggle Vinyl showcase"
          onClick={() =>
            onUpdateSettings({
              wallpaperShowcaseMode:
                settings.wallpaperShowcaseMode === "vinyl" ? "none" : "vinyl",
              wallpaperShowLyrics: settings.wallpaperShowcaseMode === "vinyl",
            })
          }
          className={`h-8 w-8 ${glassBtn} ${
            settings.wallpaperShowcaseMode === "vinyl" ? activeGlassBtn : ""
          }`}
        >
          <Disc3 className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Bottom Row: 3 left toggles + center Settings pill + 3 right controls */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          title="Toggle Lyrics"
          aria-label="Toggle Lyrics"
          onClick={toggleLyrics}
          className={`h-7 w-7 ${glassBtn} ${lyricsActive ? activeGlassBtn : ""}`}
        >
          <Music2 className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          title={`Cover Style: ${settings.wallpaperCoverStyle ?? "none"}`}
          aria-label="Cycle cover background style"
          onClick={cycleCoverStyle}
          className={`h-7 w-7 ${glassBtn} ${
            (settings.wallpaperCoverStyle ?? "none") !== "none" ? activeGlassBtn : ""
          }`}
        >
          <Sparkles className="h-3 w-3" />
        </button>

        <button
          type="button"
          title="Toggle Desktop Widgets"
          aria-label="Toggle Desktop Widgets"
          onClick={() =>
            onUpdateSettings({ wallpaperShowWidgets: !settings.wallpaperShowWidgets })
          }
          className={`h-7 w-7 ${glassBtn} ${
            settings.wallpaperShowWidgets ? activeGlassBtn : ""
          }`}
        >
          <LayoutGrid className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          title="Open Atmos Settings"
          aria-label="Open Atmos Settings"
          onClick={() => void showMainWindow()}
          className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full border border-white/20 bg-white/[0.12] px-3.5 text-[11px] font-medium text-white/95 shadow-[0_6px_18px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.2)] transition-all duration-150 hover:border-white/35 hover:bg-white/[0.2] active:scale-95 focus-visible:outline-2 focus-visible:outline-[#B8A9FF]"
        >
          <Settings className="h-3 w-3" />
          <span>Settings</span>
        </button>

        <button
          type="button"
          title={settings.wallpaperEditMode ? "Done dragging widgets" : "Drag widgets on screen"}
          aria-label="Toggle desktop drag mode"
          onClick={() =>
            onUpdateSettings({
              wallpaperEditMode: !settings.wallpaperEditMode,
              wallpaperShowWidgets: true,
            })
          }
          className={`h-7 w-7 ${glassBtn} ${
            settings.wallpaperEditMode ? activeGlassBtn : ""
          }`}
        >
          <Move className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          title={muted ? "Unmute" : "Mute"}
          aria-label={muted ? "Unmute audio" : "Mute audio"}
          onClick={() => onToggleMute?.()}
          className={`h-7 w-7 ${glassBtn} ${muted ? activeGlassBtn : ""}`}
        >
          {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
        </button>

        <button
          type="button"
          title="Lockscreen view"
          aria-label="Toggle lockscreen"
          onClick={() => onToggleLockscreen?.()}
          className={`h-7 w-7 ${glassBtn}`}
        >
          <Lock className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
