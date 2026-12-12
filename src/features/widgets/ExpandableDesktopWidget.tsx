import { memo, useEffect, useRef, useState, type ReactNode } from "react";
import {
  Activity,
  Battery,
  BatteryCharging,
  Calendar,
  CloudSun,
  Cpu,
  Disc3,
  Hourglass,
  Minimize2,
  Music2,
  Pause,
  Play,
  Quote,
  Sparkles,
  Timer,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { WidgetRenderer } from "@/features/widgets/WidgetRenderer";
import { SCENE_CATALOG } from "@/features/scenes/sceneCatalog";
import { useSharedClock } from "@/lib/clockStore";
import { useSharedSystemMetrics } from "@/lib/systemTelemetryStore";
import { useSharedWeather } from "@/lib/weatherStore";
import { getFocusTimerSnapshot, subscribeFocusTimer } from "@/lib/focusTimerStore";
import { clampExpandedPanelPosition, type WidgetVisualOverride } from "@/lib/widgetLayouts";
import type {
  LyricsMotionPreset,
  MediaCommandAction,
  MediaState,
  PulseState,
  QualityProfile,
  SceneId,
  WidgetConfig,
} from "@/types/contracts";

interface ExpandableDesktopWidgetProps {
  widget: WidgetConfig;
  expanded: boolean;
  onToggleExpand: () => void;
  onCollapse: () => void;
  media: MediaState;
  pulse: PulseState;
  activeSceneId: SceneId;
  onSelectScene: (sceneId: SceneId) => void;
  onControlMedia: (action: MediaCommandAction) => void;
  suspended: boolean;
  reducedMotion: boolean;
  motionPreset: LyricsMotionPreset;
  qualityProfile: QualityProfile;
  visualOverride?: WidgetVisualOverride;
  editMode: boolean;
  onDragStart?: (e: React.PointerEvent<HTMLDivElement>) => void;
}

function useCompactFocusTimer(enabled: boolean, suspended: boolean) {
  const [snap, setSnap] = useState(() => getFocusTimerSnapshot());
  useEffect(() => {
    if (!enabled || suspended) return;
    return subscribeFocusTimer(setSnap);
  }, [enabled, suspended]);
  return snap;
}

function CompactWidgetModule({
  widget,
  media,
  pulse,
  activeSceneId,
  onControlMedia,
  onToggleExpand,
  editMode,
  suspended,
  reducedMotion,
  qualityProfile,
}: {
  widget: WidgetConfig;
  media: MediaState;
  pulse: PulseState;
  activeSceneId: SceneId;
  onControlMedia: (action: MediaCommandAction) => void;
  onToggleExpand: () => void;
  editMode: boolean;
  suspended: boolean;
  reducedMotion: boolean;
  qualityProfile: QualityProfile;
}) {
  const needsClock =
    widget.kind === "ambient-clock" ||
    widget.kind === "calendar-agenda" ||
    widget.kind === "countdown";
  const now = useSharedClock(false, suspended || !needsClock);
  const metrics = useSharedSystemMetrics(
    qualityProfile,
    suspended || (widget.kind !== "system-hud" && widget.kind !== "battery"),
  );
  const { weather } = useSharedWeather(
    widget.customText ?? "Navi Mumbai",
    qualityProfile,
    suspended || widget.kind !== "weather",
  );
  const focusSnap = useCompactFocusTimer(widget.kind === "focus-timer", suspended);

  const session = media.activeSession;
  const isPlaying = session?.playbackStatus === "playing";
  const progressPct =
    media.durationSecs && media.durationSecs > 0 && media.positionSecs !== null
      ? Math.min(100, Math.max(0, (media.positionSecs / media.durationSecs) * 100))
      : 0;

  let icon: ReactNode;
  let primaryText: string;
  let secondaryText: string | null;
  let trailing: ReactNode = null;

  switch (widget.kind) {
    case "now-playing": {
      icon = media.artworkDataUrl ? (
        <img
          src={media.artworkDataUrl}
          alt=""
          className="h-7 w-7 rounded-lg object-cover ring-1 ring-white/15"
        />
      ) : (
        <Disc3 className="h-3.5 w-3.5 text-[#F5C1CB]" />
      );
      primaryText = session?.title ?? "Standby";
      secondaryText = session?.artist || (isPlaying ? "Playing" : "Idle");
      trailing = (
        <button
          type="button"
          aria-label={isPlaying ? "Pause playback" : "Play playback"}
          onClick={(e) => {
            e.stopPropagation();
            if (!editMode) onControlMedia(isPlaying ? "pause" : "play");
          }}
          className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/12 bg-white/[0.06] text-white/90 transition-colors hover:border-[#E88EAA]/50 hover:bg-[#E88EAA]/20"
        >
          {isPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3 translate-x-[0.5px]" />}
        </button>
      );
      break;
    }
    case "album-artwork": {
      icon = media.artworkDataUrl ? (
        <img
          src={media.artworkDataUrl}
          alt=""
          className="h-7 w-7 rounded-lg object-cover ring-1 ring-white/15"
        />
      ) : (
        <Disc3 className="h-3.5 w-3.5 text-[#F5C1CB]" />
      );
      primaryText = session?.album || session?.title || "Artwork";
      secondaryText = session?.artist ?? "Cover";
      break;
    }
    case "ambient-clock": {
      const hrs = (now.getHours() % 12) + now.getMinutes() / 60;
      const mins = now.getMinutes();
      icon = (
        <svg viewBox="0 0 28 28" className="h-5 w-5" aria-hidden="true">
          <circle
            cx="14"
            cy="14"
            r="12"
            fill="rgba(125,211,252,0.14)"
            stroke="rgba(186,230,253,0.45)"
            strokeWidth="1.2"
          />
          {!reducedMotion && !suspended && (
            <circle
              cx="14"
              cy="14"
              r="9"
              fill="none"
              stroke="rgba(196,181,253,0.45)"
              strokeWidth="0.9"
              className="atmos-water-ripple-ring"
            />
          )}
          <line
            x1="14"
            y1="14"
            x2="14"
            y2="8"
            stroke="#FFFFFF"
            strokeWidth="1.7"
            strokeLinecap="round"
            transform={`rotate(${hrs * 30} 14 14)`}
          />
          <line
            x1="14"
            y1="14"
            x2="14"
            y2="5.5"
            stroke="#F5C1CB"
            strokeWidth="1.2"
            strokeLinecap="round"
            transform={`rotate(${mins * 6} 14 14)`}
          />
          <circle cx="14" cy="14" r="1.4" fill="#7DD3FC" />
        </svg>
      );
      primaryText = now.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
      secondaryText = "Ripple Analog";
      break;
    }
    case "weather": {
      icon = <CloudSun className="h-3.5 w-3.5 text-[#F5C1CB]" />;
      primaryText = weather ? `${Math.round(weather.temperature)}°C` : "Weather";
      secondaryText = weather?.label ?? (widget.customText || "Local");
      break;
    }
    case "calendar-agenda": {
      icon = <Calendar className="h-3.5 w-3.5 text-[#F5C1CB]" />;
      primaryText = now.toLocaleDateString([], { month: "short", day: "numeric" });
      secondaryText = now.toLocaleDateString([], { weekday: "short" });
      break;
    }
    case "focus-timer": {
      const mins = Math.floor(focusSnap.remainingSecs / 60);
      const secs = focusSnap.remainingSecs % 60;
      icon = <Timer className="h-3.5 w-3.5 text-[#F5C1CB]" />;
      primaryText = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
      secondaryText = focusSnap.running ? "Focusing" : "Focus";
      if (focusSnap.running) {
        trailing = <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#F1A4B7]" />;
      }
      break;
    }
    case "system-hud": {
      icon = <Cpu className="h-3.5 w-3.5 text-[#F5C1CB]" />;
      const cpu = metrics ? `${Math.round(metrics.cpuUsagePercent)}%` : "—";
      const ram =
        metrics && metrics.totalMemoryBytes > 0
          ? `${Math.round((metrics.usedMemoryBytes / metrics.totalMemoryBytes) * 100)}%`
          : "—";
      primaryText = `CPU ${cpu}`;
      secondaryText = `RAM ${ram}`;
      break;
    }
    case "battery": {
      icon = metrics?.charging ? (
        <BatteryCharging className="h-3.5 w-3.5 text-[#F5C1CB]" />
      ) : (
        <Battery className="h-3.5 w-3.5 text-[#F5C1CB]" />
      );
      primaryText =
        metrics?.batteryPercent !== null && metrics?.batteryPercent !== undefined
          ? `${Math.round(metrics.batteryPercent)}%`
          : "Power";
      secondaryText = metrics?.charging ? "Charging" : "Battery";
      break;
    }
    case "audio-waveform": {
      const isLive = pulse.status === "active" && !suspended;
      icon = <Activity className="h-3.5 w-3.5 text-[#F5C1CB]" />;
      primaryText = "Spectrum";
      secondaryText = isLive ? "Active" : "Standby";
      trailing = (
        <span className="flex h-3 items-end gap-[2px]" aria-hidden="true">
          {[0.45, 0.9, 0.6, 0.8].map((h, i) => (
            <span
              key={i}
              style={{ height: `${Math.round((isLive ? h : 0.25) * 12)}px` }}
              className={`w-[2px] rounded-full transition-[height] duration-300 ${
                isLive
                  ? reducedMotion
                    ? "bg-[#F1A4B7]"
                    : "animate-pulse bg-[#F1A4B7]"
                  : "bg-white/25"
              }`}
            />
          ))}
        </span>
      );
      break;
    }
    case "lyrics-sync": {
      icon = <Music2 className="h-3.5 w-3.5 text-[#F5C1CB]" />;
      primaryText = "Lyrics";
      secondaryText = session ? session.title : "Synced";
      break;
    }
    case "scene-switcher": {
      const activeScene = SCENE_CATALOG.find((s) => s.id === activeSceneId);
      icon = <Sparkles className="h-3.5 w-3.5 text-[#F5C1CB]" />;
      primaryText = activeScene?.name ?? "Scene";
      secondaryText = "Atmosphere";
      break;
    }
    case "countdown": {
      icon = <Hourglass className="h-3.5 w-3.5 text-[#F5C1CB]" />;
      primaryText = widget.customText || "Countdown";
      secondaryText = "Event";
      break;
    }
    default: {
      icon = <Quote className="h-3.5 w-3.5 text-[#F5C1CB]" />;
      primaryText = widget.title || "Note";
      secondaryText = widget.customText ? widget.customText.slice(0, 22) : null;
      break;
    }
  }

  const isApplePill = widget.kind === "now-playing" && widget.customText === "apple-pill";
  const isArtFocus = widget.kind === "now-playing" && widget.customText === "art-focus";
  const isEco = qualityProfile === "power-saver";

  return (
    <div
      role="button"
      tabIndex={0}
      aria-expanded={false}
      aria-label={`Expand ${widget.title}`}
      onClick={() => {
        if (!editMode) onToggleExpand();
      }}
      onKeyDown={(e) => {
        if ((e.key === "Enter" || e.key === " ") && !editMode) {
          e.preventDefault();
          onToggleExpand();
        }
      }}
      className={`group relative flex cursor-pointer items-center gap-2.5 overflow-hidden border border-white/[0.18] text-left shadow-[0_12px_32px_-8px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.2)] transition-[border-color,background-color] duration-150 hover:border-[#E88EAA]/55 hover:bg-white/[0.14] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5C1CB] ${
        isEco ? "bg-[#0B0C11]/75" : "bg-white/[0.08] backdrop-blur-xl"
      } ${
        isApplePill
          ? "h-12 min-w-[190px] max-w-[270px] rounded-full px-3"
          : isArtFocus
            ? "h-14 min-w-[180px] max-w-[250px] rounded-2xl px-3"
            : "h-12 min-w-[160px] max-w-[244px] rounded-2xl px-2.5"
      }`}
    >
      <div className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white/[0.06]">
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[12px] font-medium leading-tight tracking-[-0.01em] text-white/95">
          {primaryText}
        </div>
        {secondaryText && (
          <div className="truncate text-[10px] leading-tight text-white/55 tabular-nums">
            {secondaryText}
          </div>
        )}
      </div>
      {trailing}
      {widget.kind === "now-playing" && session && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-2.5 bottom-0 h-[1.5px] overflow-hidden rounded-full bg-white/[0.06]"
        >
          <div
            style={{ width: `${progressPct}%` }}
            className="h-full bg-gradient-to-r from-[#8E6BFF] to-[#D2C6FF] transition-[width] duration-300"
          />
        </div>
      )}
    </div>
  );
}

/**
 * Atmos Widget System 2.0 shell: lightweight compact capsule when idle that
 * expands with spring physics into an interactive, viewport-clamped control panel.
 */
export const ExpandableDesktopWidget = memo(function ExpandableDesktopWidget({
  widget,
  expanded,
  onToggleExpand,
  onCollapse,
  media,
  pulse,
  activeSceneId,
  onSelectScene,
  onControlMedia,
  suspended,
  reducedMotion,
  motionPreset,
  qualityProfile,
  visualOverride,
  editMode,
  onDragStart,
}: ExpandableDesktopWidgetProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!expanded) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onCollapse();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onCollapse();
      }
    };
    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [expanded, onCollapse]);

  const viewportW = typeof window !== "undefined" ? window.innerWidth : 1920;
  const viewportH = typeof window !== "undefined" ? window.innerHeight : 1080;
  const expandedPos = expanded
    ? clampExpandedPanelPosition(widget.x, widget.y, widget.width, widget.height, viewportW, viewportH, 16)
    : { left: widget.x, top: widget.y };

  return (
    <div
      ref={containerRef}
      data-widget-interactive="true"
      style={{
        left: `${expandedPos.left}px`,
        top: `${expandedPos.top}px`,
        zIndex: expanded ? 45 : (visualOverride?.zIndex ?? 10),
      }}
      onPointerDown={editMode ? onDragStart : undefined}
      className="pointer-events-auto absolute"
    >
      <AnimatePresence mode="wait" initial={false}>
        {!expanded ? (
          <motion.div
            key="collapsed"
            initial={reducedMotion ? false : { opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
            transition={
              reducedMotion
                ? { duration: 0 }
                : { type: "spring", stiffness: 420, damping: 32, mass: 0.85 }
            }
          >
            <CompactWidgetModule
              widget={widget}
              media={media}
              pulse={pulse}
              activeSceneId={activeSceneId}
              onControlMedia={onControlMedia}
              onToggleExpand={onToggleExpand}
              editMode={editMode}
              suspended={suspended}
              reducedMotion={reducedMotion}
              qualityProfile={qualityProfile}
            />
          </motion.div>
        ) : (
          <motion.div
            key="expanded"
            role="dialog"
            aria-label={`${widget.title} expanded`}
            style={{ width: `${widget.width}px`, height: `${widget.height}px` }}
            initial={reducedMotion ? false : { opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92 }}
            transition={
              reducedMotion
                ? { duration: 0 }
                : { type: "spring", stiffness: 360, damping: 28, mass: 0.9 }
            }
            className="relative rounded-2xl shadow-[0_28px_72px_-16px_rgba(0,0,0,0.88)]"
          >
            <WidgetRenderer
              qualityProfile={qualityProfile}
              widget={widget}
              media={media}
              pulse={pulse}
              activeSceneId={activeSceneId}
              onSelectScene={onSelectScene}
              onControlMedia={onControlMedia}
              suspended={suspended}
              reducedMotion={reducedMotion}
              motionPreset={motionPreset}
              visualOverride={visualOverride}
            />
            <button
              type="button"
              aria-label={`Collapse ${widget.title}`}
              onClick={(e) => {
                e.stopPropagation();
                onCollapse();
              }}
              className="absolute top-2.5 right-2.5 z-20 flex h-6 w-6 cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-[#0B0C11]/75 text-white/60 transition-colors hover:border-[#E88EAA]/45 hover:text-white focus-visible:outline-2 focus-visible:outline-[#F5C1CB]"
            >
              <Minimize2 className="h-3 w-3" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});
