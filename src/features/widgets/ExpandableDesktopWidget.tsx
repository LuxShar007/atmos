import { useEffect, useRef, type ReactNode } from "react";
import {
  Activity,
  Battery,
  Calendar,
  Clock,
  CloudSun,
  Cpu,
  Disc3,
  Hourglass,
  Music2,
  Quote,
  Timer,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { WidgetRenderer } from "@/features/widgets/WidgetRenderer";
import { useSharedClock } from "@/lib/clockStore";
import { useSharedSystemMetrics } from "@/lib/systemTelemetryStore";
import { useSharedWeather } from "@/lib/weatherStore";
import { getFocusTimerSnapshot } from "@/lib/focusTimerStore";
import type { WidgetVisualOverride } from "@/lib/widgetLayouts";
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

function CompactWidgetPill({
  widget,
  media,
  pulse,
  suspended,
  qualityProfile,
}: {
  widget: WidgetConfig;
  media: MediaState;
  pulse: PulseState;
  suspended: boolean;
  qualityProfile: QualityProfile;
}) {
  const now = useSharedClock(widget.kind === "ambient-clock", suspended);
  const metrics = useSharedSystemMetrics(
    qualityProfile,
    suspended || (widget.kind !== "system-hud" && widget.kind !== "battery"),
  );
  const { weather } = useSharedWeather(
    widget.customText ?? "Navi Mumbai",
    qualityProfile,
    suspended || widget.kind !== "weather",
  );

  const session = media.activeSession;
  const isPlaying = session?.playbackStatus === "playing";

  let icon: ReactNode;
  let primaryText: string;
  let secondaryText: string | null = null;

  switch (widget.kind) {
    case "now-playing": {
      icon = media.artworkDataUrl ? (
        <img
          src={media.artworkDataUrl}
          alt=""
          className="h-6 w-6 rounded-lg object-cover"
        />
      ) : (
        <Disc3 className="h-3.5 w-3.5 text-[#B8A9FF]" />
      );
      primaryText = session?.title ?? "Standby";
      secondaryText = isPlaying ? "Playing" : session ? "Paused" : null;
      break;
    }
    case "album-artwork": {
      icon = media.artworkDataUrl ? (
        <img
          src={media.artworkDataUrl}
          alt=""
          className="h-6 w-6 rounded-lg object-cover"
        />
      ) : (
        <Disc3 className="h-3.5 w-3.5 text-[#B8A9FF]" />
      );
      primaryText = session?.album || session?.title || "Artwork";
      break;
    }
    case "ambient-clock": {
      icon = <Clock className="h-3.5 w-3.5 text-[#B8A9FF]" />;
      primaryText = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      secondaryText = now.toLocaleDateString([], { weekday: "short", day: "numeric" });
      break;
    }
    case "weather": {
      icon = <CloudSun className="h-3.5 w-3.5 text-[#B8A9FF]" />;
      primaryText = weather ? `${Math.round(weather.temperature)}°C` : "Weather";
      secondaryText = weather?.label ?? null;
      break;
    }
    case "calendar-agenda": {
      icon = <Calendar className="h-3.5 w-3.5 text-[#B8A9FF]" />;
      primaryText = now.toLocaleDateString([], { month: "short", day: "numeric" });
      secondaryText = now.toLocaleDateString([], { weekday: "short" });
      break;
    }
    case "focus-timer": {
      const snap = getFocusTimerSnapshot();
      const mins = Math.floor(snap.remainingSecs / 60);
      const secs = snap.remainingSecs % 60;
      icon = <Timer className="h-3.5 w-3.5 text-[#B8A9FF]" />;
      primaryText = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
      secondaryText = snap.running ? "Focusing" : "Focus";
      break;
    }
    case "system-hud": {
      icon = <Cpu className="h-3.5 w-3.5 text-[#B8A9FF]" />;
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
      icon = <Battery className="h-3.5 w-3.5 text-[#B8A9FF]" />;
      primaryText =
        metrics?.batteryPercent !== null && metrics?.batteryPercent !== undefined
          ? `${Math.round(metrics.batteryPercent)}%`
          : "Power";
      secondaryText = metrics?.charging ? "Charging" : null;
      break;
    }
    case "audio-waveform": {
      icon = <Activity className="h-3.5 w-3.5 text-[#B8A9FF]" />;
      primaryText = "Audio";
      secondaryText = pulse.status === "active" ? "Live" : "Idle";
      break;
    }
    case "lyrics-sync": {
      icon = <Music2 className="h-3.5 w-3.5 text-[#B8A9FF]" />;
      primaryText = "Lyrics";
      secondaryText = session ? "Synced" : null;
      break;
    }
    case "countdown": {
      icon = <Hourglass className="h-3.5 w-3.5 text-[#B8A9FF]" />;
      primaryText = widget.customText || "Countdown";
      break;
    }
    default: {
      icon = <Quote className="h-3.5 w-3.5 text-[#B8A9FF]" />;
      primaryText = widget.title || "Note";
      break;
    }
  }

  return (
    <div className="flex h-11 items-center gap-2.5 px-3">
      <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white/[0.06]">
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[12px] font-medium leading-tight text-white">
          {primaryText}
        </div>
        {secondaryText && (
          <div className="truncate text-[10px] leading-tight text-white/55">
            {secondaryText}
          </div>
        )}
      </div>
      {widget.kind === "now-playing" && isPlaying && (
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#A56BFF]" />
      )}
    </div>
  );
}

/**
 * Apple Control Center-inspired compact desktop module that smoothly expands into
 * the full Atmos widget panel on click, supporting Escape & click-outside dismissal.
 */
export function ExpandableDesktopWidget({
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

  return (
    <div
      ref={containerRef}
      style={{
        left: `${widget.x}px`,
        top: `${widget.y}px`,
        zIndex: expanded ? 40 : (visualOverride?.zIndex ?? 10),
      }}
      onPointerDown={editMode ? onDragStart : undefined}
      className="pointer-events-auto absolute"
    >
      <AnimatePresence mode="wait" initial={false}>
        {!expanded ? (
          <motion.button
            key="collapsed"
            type="button"
            aria-expanded={false}
            aria-label={`Expand ${widget.title}`}
            onClick={() => {
              if (!editMode) onToggleExpand();
            }}
            initial={reducedMotion ? false : { opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
            transition={{ duration: reducedMotion ? 0 : 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="min-w-[144px] max-w-[210px] cursor-pointer rounded-2xl border border-white/12 bg-[#0E0E14]/88 text-left shadow-[0_12px_32px_-8px_rgba(0,0,0,0.75)] transition-colors hover:border-[#A56BFF]/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B8A9FF]"
          >
            <CompactWidgetPill
              widget={widget}
              media={media}
              pulse={pulse}
              suspended={suspended}
              qualityProfile={qualityProfile}
            />
          </motion.button>
        ) : (
          <motion.div
            key="expanded"
            role="dialog"
            aria-label={`${widget.title} expanded`}
            style={{ width: `${widget.width}px`, height: `${widget.height}px` }}
            initial={reducedMotion ? false : { opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
            transition={{ duration: reducedMotion ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="relative rounded-2xl shadow-[0_24px_64px_-16px_rgba(0,0,0,0.85)]"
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
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
