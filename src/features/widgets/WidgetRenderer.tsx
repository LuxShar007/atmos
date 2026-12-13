import { memo, useEffect, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import {
  Battery,
  BatteryCharging,
  Disc3,
  Music2,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Timer,
} from "lucide-react";
import { useLyricsEngine } from "@/hooks/useLyricsEngine";
import { useSharedClock } from "@/lib/clockStore";
import { useSharedSystemMetrics } from "@/lib/systemTelemetryStore";
import { useSharedWeather } from "@/lib/weatherStore";
import type { WidgetVisualOverride } from "@/lib/widgetLayouts";
import { getUpcomingCalendarEvents, parseCalendarIcs, readCalendarEvents, writeCalendarEvents } from "@/lib/calendarStore";
import type { ImportedCalendarEvent } from "@/lib/calendarStore";
import { formatDurationSeconds, formatFriendlyAppName } from "@/lib/formatters";
import { getLatestAudioFeatures, subscribeAudioFeatures } from "@/lib/audioFeatureBus";
import {
  getFocusTimerSnapshot,
  resetFocusTimer,
  subscribeFocusTimer,
  toggleFocusTimer,
} from "@/lib/focusTimerStore";
import { evaluateLyricsAtTime } from "@/lib/lrcParser";
import { SCENE_CATALOG } from "@/features/scenes/sceneCatalog";
import { cn } from "@/lib/utils";
import type {
  LyricsMotionPreset,
  MediaCommandAction,
  MediaState,
  PulseState,
  SceneId,
  WidgetConfig,
  QualityProfile,
} from "@/types/contracts";

interface WidgetRendererProps {
  widget: WidgetConfig;
  media: MediaState;
  pulse: PulseState;
  activeSceneId: SceneId;
  onSelectScene: (sceneId: SceneId) => void;
  onControlMedia: (action: MediaCommandAction) => void;
  compact?: boolean;
  suspended?: boolean;
  reducedMotion?: boolean;
  motionPreset?: LyricsMotionPreset;
  qualityProfile?: QualityProfile;
  visualOverride?: WidgetVisualOverride;
}

export const WidgetRenderer = memo(function WidgetRenderer({
  widget,
  media,
  pulse,
  activeSceneId,
  onSelectScene,
  onControlMedia,
  compact = false,
  suspended = false,
  reducedMotion = false,
  motionPreset = "fluid-focus",
  qualityProfile = "balanced",
  visualOverride,
}: WidgetRendererProps) {
  const accentBorder = widget.useThemeAccent
    ? "border-[rgba(157,123,255,0.45)]"
    : "border-white/[0.18]";
  const tintAlpha = Math.max(0.78, Math.min(0.94, 0.72 + widget.opacity * 0.22));
  const customAccent = visualOverride?.accentColor ?? null;
  const resolvedBlurPx =
    qualityProfile === "power-saver"
      ? 0
      : typeof visualOverride?.blurPx === "number"
        ? Math.min(12, Math.max(0, visualOverride.blurPx))
        : qualityProfile === "high-performance"
          ? 10
          : 8;
  const backdropStyle =
    resolvedBlurPx > 0
      ? `blur(${resolvedBlurPx}px) saturate(140%)`
      : undefined;

  return (
    <div
      style={{
        background:
          resolvedBlurPx === 0
            ? `linear-gradient(150deg, rgba(24, 25, 36, ${tintAlpha.toFixed(3)}) 0%, rgba(8, 9, 15, ${Math.min(0.98, tintAlpha + 0.04).toFixed(3)}) 100%)`
            : `linear-gradient(150deg, rgba(31, 29, 44, ${Math.max(0.7, tintAlpha - 0.06).toFixed(3)}) 0%, rgba(8, 9, 15, ${Math.min(0.98, tintAlpha + 0.04).toFixed(3)}) 100%)`,
        backdropFilter: backdropStyle,
        WebkitBackdropFilter: backdropStyle,
        borderColor: customAccent ?? undefined,
      }}
      className={cn(
        "atmos-widget-surface pointer-events-auto relative flex h-full w-full flex-col justify-between overflow-hidden rounded-2xl border p-3.5 shadow-[0_18px_48px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.22)]",
        accentBorder,
      )}
    >
      {/* Subtle silver hairline sheen */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent"
      />
      {widget.kind === "now-playing" && (
        <NowPlayingContent
          media={media}
          onControlMedia={onControlMedia}
          compact={compact}
          suspended={suspended}
          styleMode={widget.customText ?? "standard"}
        />
      )}
      {widget.kind === "album-artwork" && (
        <AlbumArtworkContent media={media} styleMode={widget.customText ?? "card"} />
      )}
      {widget.kind === "ambient-clock" && (
        <AmbientClockContent
          styleMode={widget.customText ?? "analog"}
          reducedMotion={reducedMotion}
          suspended={suspended}
        />
      )}
      {widget.kind === "weather" && (
        <WeatherWidgetContent
          city={widget.customText ?? "Navi Mumbai"}
          suspended={suspended}
          qualityProfile={qualityProfile}
        />
      )}
      {widget.kind === "calendar-agenda" && (
        <CalendarAgendaContent styleMode={widget.customText ?? "month"} suspended={suspended} />
      )}
      {widget.kind === "system-hud" && (
        <SystemHudContent
          suspended={suspended}
          compact={widget.customText !== "detailed"}
          qualityProfile={qualityProfile}
        />
      )}
      {widget.kind === "battery" && (
        <BatteryWidgetContent
          suspended={suspended}
          detailed={widget.customText === "detailed"}
          qualityProfile={qualityProfile}
        />
      )}
      {widget.kind === "focus-timer" && (
        <FocusTimerContent
          key={widget.customText ?? "25"}
          defaultMinutes={widget.customText}
          focusGoal={visualOverride?.focusGoal}
        />
      )}
      {widget.kind === "audio-waveform" && (
        <AudioWaveformContent
          pulse={pulse}
          suspended={suspended}
          reducedMotion={reducedMotion}
          styleMode={widget.customText ?? "bars"}
          qualityProfile={qualityProfile}
          sensitivity={visualOverride?.spectrumSensitivity ?? 1}
        />
      )}
      {widget.kind === "countdown" && (
        <CountdownWidgetContent
          label={visualOverride?.countdownLabel ?? (widget.customText || "Next Release")}
          targetIso={visualOverride?.countdownTargetIso}
          suspended={suspended}
        />
      )}
      {widget.kind === "custom-widget" && (
        <CustomWidgetContent
          text={widget.customText}
          imageUrl={visualOverride?.imageUrl ?? null}
          accentColor={customAccent}
        />
      )}
      {widget.kind === "scene-switcher" && (
        <SceneSwitcherContent
          activeSceneId={activeSceneId}
          onSelectScene={onSelectScene}
          styleMode={widget.customText ?? "grid"}
        />
      )}
      {widget.kind === "personal-quote" && <PersonalQuoteContent quote={widget.customText} />}
      {widget.kind === "lyrics-sync" && (
        <LyricsSyncWidgetContent
          media={media}
          reducedMotion={reducedMotion}
          suspended={suspended}
          motionPreset={motionPreset}
          styleMode={widget.customText ?? "dual"}
        />
      )}
    </div>
  );
});

function NowPlayingContent({
  media,
  onControlMedia,
  compact,
  suspended,
  styleMode,
}: {
  media: MediaState;
  onControlMedia: (action: MediaCommandAction) => void;
  compact: boolean;
  suspended: boolean;
  styleMode: string;
}) {
  const session = media.activeSession;
  const isPlaying = session?.playbackStatus === "playing";
  const basePos = media.positionSecs ?? 0;
  const duration = media.durationSecs ?? 0;
  const now = useSharedClock(Boolean(isPlaying), suspended);
  const currentKey = `${session?.sessionId ?? "none"}:${basePos}`;
  const [anchor, setAnchor] = useState<{ key: string; startedAtMs: number }>(() => ({
    key: currentKey,
    startedAtMs: Date.now(),
  }));
  useEffect(() => {
    const id = window.setTimeout(() => {
      setAnchor({ key: currentKey, startedAtMs: Date.now() });
    }, 0);
    return () => window.clearTimeout(id);
  }, [currentKey]);
  const tickDelta =
    isPlaying && !suspended && anchor.key === currentKey
      ? Math.max(0, Math.floor((now.getTime() - anchor.startedAtMs) / 1000))
      : 0;

  if (!session) {
    return (
      <div className="flex h-full items-center gap-3 text-[12px] text-[var(--atmos-text-secondary)]">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04]">
          <Disc3 className="h-5 w-5 text-[var(--atmos-text-muted)]" />
        </div>
        <div>
          <div className="font-medium text-white/80">Standby</div>
          <div className="text-[11px] text-[var(--atmos-text-muted)]">
            {media.availability === "unsupported" ? "Unavailable" : "Play any music or media"}
          </div>
        </div>
      </div>
    );
  }

  const showArtwork = styleMode !== "compact";
  const artSize = styleMode === "art-focus" ? "h-16 w-16" : styleMode === "apple-pill" ? "h-11 w-11" : "h-14 w-14";
  const livePos = duration > 0 ? Math.min(duration, basePos + tickDelta) : media.positionSecs;
  const progressPct =
    duration > 0 && livePos !== null ? Math.max(0, Math.min(100, (livePos / duration) * 100)) : 0;

  if (styleMode === "apple-pill") {
    return (
      <div className="relative flex h-full items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {media.artworkDataUrl ? (
            <img
              src={media.artworkDataUrl}
              alt={session.album || session.title}
              className="h-11 w-11 shrink-0 rounded-full border border-white/25 object-cover shadow"
            />
          ) : (
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-white">
              <Disc3 className="h-5 w-5" />
            </div>
          )}
          <div className="min-w-0">
            <div className="truncate text-[13px] font-semibold text-white">{session.title || "Untitled"}</div>
            <div className="truncate text-[11px] text-white/70">{session.artist || formatFriendlyAppName(session.appId)}</div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {(isPlaying ? media.capabilities.canPause : media.capabilities.canPlay) && (
            <button
              type="button"
              aria-label={isPlaying ? "Pause" : "Play"}
              onClick={() => onControlMedia(isPlaying ? "pause" : "play")}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white text-black shadow hover:scale-105 transition-transform"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5 fill-current" /> : <Play className="h-3.5 w-3.5 translate-x-0.5 fill-current" />}
            </button>
          )}
          {media.capabilities.canNext && (
            <button
              type="button"
              aria-label="Next track"
              onClick={() => onControlMedia("next")}
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
            >
              <SkipForward className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex h-full flex-col justify-between gap-2">
      {media.artworkDataUrl && (
        <img
          src={media.artworkDataUrl}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute -inset-6 h-[160%] w-[160%] object-cover opacity-20 blur-2xl"
        />
      )}

      <div className="relative z-10 flex items-center gap-3">
        {showArtwork &&
          (media.artworkDataUrl ? (
            <img
              src={media.artworkDataUrl}
              alt={session.album || session.title}
              className={`${artSize} shrink-0 rounded-xl border border-white/15 object-cover shadow-[0_8px_18px_rgba(0,0,0,0.45)]`}
            />
          ) : (
            <div
              className={`flex ${artSize} shrink-0 items-center justify-center rounded-xl border border-[var(--atmos-border-subtle)] bg-white/[0.05] text-[var(--atmos-highlight)]`}
            >
              <Disc3 className="h-6 w-6" />
            </div>
          ))}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-[var(--atmos-highlight)]">
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                isPlaying ? "animate-pulse bg-emerald-400" : "bg-white/30",
              )}
            />
            <span className="truncate">{formatFriendlyAppName(session.appId)}</span>
          </div>
          <div className="mt-0.5 truncate text-[13px] font-semibold text-white">
            {session.title || "Untitled"}
          </div>
          <div className="truncate text-[11px] text-[var(--atmos-text-secondary)]">
            {session.artist || session.album || "Unknown Artist"}
          </div>
        </div>
      </div>

      <div className="relative z-10 space-y-1.5">
        {duration > 0 && (
          <div className="flex items-center gap-2">
            <span className="font-mono text-[9px] tabular-nums text-[var(--atmos-text-muted)]">
              {formatDurationSeconds(livePos)}
            </span>
            <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/12">
              <div
                style={{ width: `${progressPct.toFixed(1)}%` }}
                className="h-full rounded-full bg-gradient-to-r from-[var(--atmos-accent)] to-[var(--atmos-highlight)] transition-[width] duration-300"
              />
            </div>
            <span className="font-mono text-[9px] tabular-nums text-[var(--atmos-text-muted)]">
              {formatDurationSeconds(duration)}
            </span>
          </div>
        )}

        <div className="flex items-center gap-1.5">
          {media.capabilities.canPrevious && (
            <button
              type="button"
              aria-label="Previous track"
              onClick={() => onControlMedia("previous")}
              className="cursor-pointer rounded-lg border border-white/10 bg-white/[0.04] p-1 text-[var(--atmos-text-secondary)] transition-colors hover:bg-white/[0.12] hover:text-white"
            >
              <SkipBack className="h-3.5 w-3.5" />
            </button>
          )}
          {(isPlaying ? media.capabilities.canPause : media.capabilities.canPlay) && (
            <button
              type="button"
              aria-label={isPlaying ? "Pause" : "Play"}
              onClick={() => onControlMedia(isPlaying ? "pause" : "play")}
              className="cursor-pointer rounded-lg border border-[rgba(var(--atmos-accent-rgb),0.45)] bg-[rgba(var(--atmos-accent-rgb),0.26)] p-1.5 text-white transition-colors hover:bg-[rgba(var(--atmos-accent-rgb),0.4)]"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            </button>
          )}
          {media.capabilities.canNext && (
            <button
              type="button"
              aria-label="Next track"
              onClick={() => onControlMedia("next")}
              className="cursor-pointer rounded-lg border border-white/10 bg-white/[0.04] p-1 text-[var(--atmos-text-secondary)] transition-colors hover:bg-white/[0.12] hover:text-white"
            >
              <SkipForward className="h-3.5 w-3.5" />
            </button>
          )}
          {!compact && duration === 0 && (
            <span className="ml-auto text-[10px] text-[var(--atmos-text-muted)]">Live Audio</span>
          )}
        </div>
      </div>
    </div>
  );
}


function AlbumArtworkContent({ media, styleMode }: { media: MediaState; styleMode: string }) {
  if (!media.artworkDataUrl) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full border border-white/10 bg-white/[0.04]">
          <Disc3 className="h-6 w-6 text-[var(--atmos-text-muted)]" />
        </div>
        <span className="text-[11px] text-[var(--atmos-text-secondary)]">No artwork</span>
      </div>
    );
  }
  if (styleMode === "vinyl") {
    const playing = media.activeSession?.playbackStatus === "playing";
    return (
      <div className="relative flex h-full w-full items-center justify-center">
        {/* Articulated Metallic Stylus Tonearm */}
        <div
          aria-hidden="true"
          style={{
            transform: playing ? "rotate(16deg)" : "rotate(-10deg)",
          }}
          className="pointer-events-none absolute top-1 right-1 z-20 h-14 w-3 origin-top transition-transform duration-500 ease-out"
        >
          <div className="mx-auto h-2.5 w-2.5 rounded-full border border-white/30 bg-white/40 shadow" />
          <div className="mx-auto h-10 w-0.5 bg-gradient-to-b from-white/75 to-white/35" />
          <div className="mx-auto h-2 w-1.5 rounded-sm bg-[var(--atmos-highlight)] shadow-[0_0_8px_rgba(var(--atmos-highlight-rgb),0.8)]" />
        </div>

        <div
          style={{ animationPlayState: playing ? "running" : "paused" }}
          className="atmos-vinyl-disc atmos-vinyl-spin relative flex aspect-square h-full max-h-full items-center justify-center rounded-full border border-white/20 p-4 shadow-[0_12px_28px_rgba(0,0,0,0.65)]"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full"
            style={{
              background:
                "conic-gradient(from 40deg, transparent 0%, rgba(255,255,255,0.14) 18%, transparent 38%, rgba(255,255,255,0.1) 62%, transparent 85%)",
            }}
          />
          <img
            src={media.artworkDataUrl}
            alt={media.activeSession?.album ?? "Album artwork"}
            className="h-full w-full rounded-full object-cover ring-2 ring-black/80"
          />
          <span
            aria-hidden="true"
            className="absolute h-2.5 w-2.5 rounded-full border border-white/35 bg-[#09090D] shadow-inner"
          />
        </div>
      </div>
    );
  }
  return (
    <div
      className={cn(
        "relative h-full w-full overflow-hidden shadow-lg",
        styleMode === "bleed" ? "rounded-lg" : "rounded-xl border border-white/15",
      )}
    >
      <img
        src={media.artworkDataUrl}
        alt={media.activeSession?.album ?? "Album artwork"}
        className="h-full w-full object-cover"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-black/50 via-transparent to-white/15"
      />
      {media.activeSession?.title && (
        <div className="pointer-events-none absolute inset-x-1.5 bottom-1.5 truncate rounded-lg bg-black/55 px-2 py-0.5 text-[10px] font-medium text-white/95 backdrop-blur-sm">
          {media.activeSession.title}
        </div>
      )}
    </div>
  );
}

function AmbientClockContent({
  styleMode,
  reducedMotion,
  suspended,
}: {
  styleMode: string;
  reducedMotion: boolean;
  suspended: boolean;
}) {
  const needsSeconds = ["seconds", "flip", "orbital", "analog"].includes(styleMode);
  const now = useSharedClock(needsSeconds, suspended);

  const hour = now.getHours();
  const displayHour = styleMode === "12h" ? hour % 12 || 12 : hour;
  const hh = String(displayHour).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  const ss = String(now.getSeconds()).padStart(2, "0");
  const period = hour >= 12 ? "PM" : "AM";
  const time = hh + ":" + mm;
  const dateText = now.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });

  if (styleMode === "world") {
    const zones = [
      { name: "Mumbai", zone: "Asia/Kolkata" },
      { name: "London", zone: "Europe/London" },
      { name: "New York", zone: "America/New_York" },
      { name: "Tokyo", zone: "Asia/Tokyo" },
    ];
    return (
      <div className="flex h-full flex-col justify-between">
        <div className="flex items-center justify-between"><span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--atmos-text-secondary)]">Chronos · World</span><span className="text-[9px] text-white/40">{dateText}</span></div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-2">
          {zones.map((zone) => <div key={zone.zone} className="min-w-0"><div className="text-[9px] uppercase tracking-wider text-white/50">{zone.name}</div><div className="font-mono text-[19px] font-medium tabular-nums text-white">{new Intl.DateTimeFormat([], { timeZone: zone.zone, hour: "2-digit", minute: "2-digit", hour12: false }).format(now)}</div></div>)}
        </div>
      </div>
    );
  }

  if (styleMode === "analog") {
    const seconds = now.getSeconds();
    const minutes = now.getMinutes() + seconds / 60;
    const hours = (hour % 12) + minutes / 60;
    const animateRipples = !reducedMotion && !suspended;
    return (
      <div className="flex h-full flex-col items-center justify-center gap-1.5">
        <div
          aria-label="Water-rippling analog clock"
          className="relative aspect-square h-[min(86%,116px)] rounded-full border border-white/25 bg-[radial-gradient(circle_at_32%_24%,rgba(125,211,252,0.22),rgba(165,107,255,0.12)_48%,rgba(8,10,18,0.55)_100%)] shadow-[inset_0_1px_14px_rgba(186,230,253,0.24),inset_0_-10px_22px_rgba(10,12,24,0.45),0_12px_30px_rgba(0,0,0,0.35)] overflow-hidden"
        >
          {/* Liquid caustic shimmer */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-1 rounded-full bg-[conic-gradient(from_0deg,rgba(56,189,248,0.16),transparent_32%,rgba(184,169,255,0.22)_58%,transparent_88%,rgba(56,189,248,0.16))] blur-[5px] ${
              animateRipples ? "atmos-water-caustic-spin" : ""
            }`}
          />
          {/* Expanding concentric water ripples */}
          <svg viewBox="0 0 120 120" className="pointer-events-none absolute inset-0 h-full w-full">
            {[0, 1.2, 2.4].map((delay, idx) => (
              <circle
                key={idx}
                cx="60"
                cy="60"
                r="48"
                fill="none"
                stroke={idx % 2 === 0 ? "rgba(186,230,253,0.48)" : "rgba(196,181,253,0.42)"}
                strokeWidth="1.2"
                className={animateRipples ? "atmos-water-ripple-ring" : "opacity-25"}
                style={animateRipples ? { animationDelay: `${delay}s` } : undefined}
              />
            ))}
            {/* 12 dial markers */}
            {Array.from({ length: 12 }, (_, index) => {
              const angle = (index * 30 * Math.PI) / 180;
              const isCardinal = index % 3 === 0;
              const r1 = isCardinal ? 45 : 48;
              const r2 = 52;
              return (
                <line
                  key={index}
                  x1={60 + Math.sin(angle) * r1}
                  y1={60 - Math.cos(angle) * r1}
                  x2={60 + Math.sin(angle) * r2}
                  y2={60 - Math.cos(angle) * r2}
                  stroke={isCardinal ? "rgba(255,255,255,0.88)" : "rgba(255,255,255,0.38)"}
                  strokeWidth={isCardinal ? "1.8" : "1.1"}
                  strokeLinecap="round"
                />
              );
            })}
            {/* Hour hand */}
            <line
              x1="60"
              y1="64"
              x2="60"
              y2="34"
              stroke="#FFFFFF"
              strokeWidth="3.2"
              strokeLinecap="round"
              transform={`rotate(${hours * 30} 60 60)`}
            />
            {/* Minute hand */}
            <line
              x1="60"
              y1="65"
              x2="60"
              y2="22"
              stroke="#D6CCFF"
              strokeWidth="2.2"
              strokeLinecap="round"
              transform={`rotate(${minutes * 6} 60 60)`}
            />
            {/* Second hand */}
            <line
              x1="60"
              y1="69"
              x2="60"
              y2="16"
              stroke="#7DD3FC"
              strokeWidth="1.2"
              strokeLinecap="round"
              transform={`rotate(${seconds * 6} 60 60)`}
            />
            {/* Center water-drop jewel */}
            <circle cx="60" cy="60" r="3.6" fill="#FFFFFF" />
            <circle cx="60" cy="60" r="1.6" fill="#7DD3FC" />
          </svg>
        </div>
        <div className="text-[10px] font-medium tracking-[0.14em] uppercase text-white/65">
          {dateText}
        </div>
      </div>
    );
  }

  if (styleMode === "orbital") {
    const secondsAngle = now.getSeconds() * 6;
    const minuteAngle = (now.getMinutes() + now.getSeconds() / 60) * 6;
    const hourAngle = ((hour % 12) + now.getMinutes() / 60) * 30;
    const angles = [hourAngle, minuteAngle, secondsAngle];
    return (
      <div className="flex h-full items-center justify-center gap-4">
        <div className="relative flex aspect-square h-[104px] items-center justify-center">
          {[0, 1, 2].map((ring) => <div key={ring} className="absolute rounded-full border border-white/15" style={{ inset: (ring * 11) + "px", transform: "rotate(" + angles[ring] + "deg)" }}><span className="absolute left-1/2 top-0 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ background: ring === 2 ? "var(--atmos-highlight)" : "white", boxShadow: "0 0 10px var(--atmos-accent)" }} /></div>)}
          <div className="font-mono text-[15px] font-semibold tabular-nums text-white">{time}</div>
        </div>
        <div className="text-[10px] leading-relaxed text-white/55">{dateText}<br />LOCAL TIME</div>
      </div>
    );
  }

  if (styleMode === "editorial") {
    return <div className="flex h-full flex-col justify-center"><div className="font-sans text-[44px] font-extralight leading-none tracking-[-0.075em] tabular-nums text-white">{time}</div><div className="mt-2 flex items-center justify-between text-[10px] uppercase tracking-[0.2em] text-white/55"><span>{now.toLocaleDateString([], { weekday: "long" })}</span><span>{now.toLocaleDateString([], { month: "long", day: "numeric", year: "numeric" })}</span></div></div>;
  }

  if (styleMode === "flip") {
    return (
      <div className="flex h-full flex-col justify-between">
        <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.18em] text-white/55">
          <span>Chronos · Flip</span>
          <span>{dateText}</span>
        </div>
        <div className="flex items-center justify-center gap-2 font-mono text-[34px] font-semibold tabular-nums text-white" aria-label={time + " " + period}>
          {[hh, mm].map((part, index) => (
            <span
              key={String(index) + "-" + part}
              className={cn("relative overflow-hidden rounded-lg border border-white/10 bg-black/45 px-2.5 py-1 shadow-[0_6px_16px_rgba(0,0,0,.2)]", !reducedMotion && "atmos-chronos-flip")}
            >
              <span className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-black/50" />
              {part}
            </span>
          ))}
          <span className="text-[12px] font-semibold text-[var(--atmos-highlight)]">{period}</span>
        </div>
        <div className="text-right text-[10px] font-medium tracking-widest text-[var(--atmos-highlight)]">LOCAL TIME</div>
      </div>
    );
  }

  const colonBright = now.getSeconds() % 2 === 0;
  const secPct = (now.getSeconds() / 59) * 100;
  return <div className="flex h-full flex-col justify-between">
    <div className="flex items-center justify-between text-[10px] font-medium text-[var(--atmos-text-secondary)]"><span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-[var(--atmos-accent)]" />{styleMode === "minimal" ? "Time" : dateText}</span>{(styleMode === "12h" || styleMode === "seconds") && <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[var(--atmos-highlight)]">{period}</span>}</div>
    <div className="flex items-baseline gap-0.5 font-mono text-[32px] leading-none font-semibold tracking-tight tabular-nums text-white">{styleMode === "macos-lock" ? <div className="w-full text-center font-sans text-[40px] leading-none font-extralight tracking-[-0.04em] text-white/95 drop-shadow-[0_4px_16px_rgba(0,0,0,0.4)]">{time}</div> : <><span>{hh}</span><span className={colonBright ? "opacity-100" : "opacity-35"}>:</span><span>{mm}</span>{styleMode === "seconds" && <span className="ml-1 text-[16px] text-[var(--atmos-highlight)]">:{ss}</span>}</>}</div>
    {styleMode !== "minimal" && <div className="h-1 w-full overflow-hidden rounded-full bg-white/10"><div style={{ width: secPct.toFixed(1) + "%" }} className="h-full rounded-full bg-gradient-to-r from-[var(--atmos-accent)] to-[var(--atmos-highlight)] transition-[width] duration-300" /></div>}
  </div>;
}

function WeatherWidgetContent({
  city,
  suspended,
  qualityProfile,
}: {
  city: string;
  suspended: boolean;
  qualityProfile: QualityProfile;
}) {
  const { weather, error } = useSharedWeather(city, qualityProfile, suspended);
  if (suspended) return <div className="text-[11px] text-white/45">Weather paused</div>;
  if (!weather) return <div className="flex h-full flex-col justify-center gap-1"><span className="text-[10px] uppercase tracking-wider text-white/50">{city}</span><span className="text-[12px] text-white/65">{error ?? "Fetching local forecast…"}</span></div>;
  const sunrise = weather.sunrise?.slice(11, 16) ?? null;
  const sunset = weather.sunset?.slice(11, 16) ?? null;
  const toMinutes = (value: string | null) => {
    if (!value) return null;
    if (!/^\d{2}:\d{2}$/.test(value)) return null;
    const hours = Number(value.slice(0, 2));
    const minutes = Number(value.slice(3, 5));
    return Number.isFinite(hours) && Number.isFinite(minutes) ? hours * 60 + minutes : null;
  };
  const sunriseMinutes = toMinutes(sunrise);
  const sunsetMinutes = toMinutes(sunset);
  const localParts = new Intl.DateTimeFormat("en-GB", {
    timeZone: weather.timezone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const currentMinutes = Number(localParts.find((part) => part.type === "hour")?.value ?? 0) * 60 +
    Number(localParts.find((part) => part.type === "minute")?.value ?? 0);
  const daylightProgress = sunriseMinutes !== null && sunsetMinutes !== null && sunsetMinutes > sunriseMinutes
    ? Math.max(0, Math.min(100, ((currentMinutes - sunriseMinutes) / (sunsetMinutes - sunriseMinutes)) * 100))
    : null;
  return (
    <div className="flex h-full flex-col justify-between">
      <div className="flex items-center justify-between gap-2"><span className="truncate text-[10px] font-semibold uppercase tracking-[0.16em] text-white/55">{weather.city}</span><span className="text-[9px] text-white/40">Open-Meteo</span></div>
      <div className="flex items-center gap-3"><div className="text-[34px] leading-none">{weather.icon}</div><div><div className="font-mono text-[27px] font-semibold tabular-nums text-white">{Math.round(weather.temperature)}°</div><div className="text-[10px] text-white/55">{weather.label}</div></div></div>
      <div className="flex gap-3 text-[10px] text-white/50"><span>Feels {Math.round(weather.apparent)}°</span><span>Wind {Math.round(weather.wind)} km/h</span><span>{Math.round(weather.humidity)}% RH</span></div>
      {(sunrise || sunset) && (
        <div className="space-y-1">
          <div className="flex justify-between text-[9px] tabular-nums text-white/55"><span>↑ {sunrise ?? "—"}</span><span>↓ {sunset ?? "—"}</span></div>
          {daylightProgress !== null && <div className="h-1 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-amber-300 via-orange-200 to-[var(--atmos-highlight)]" style={{ width: daylightProgress + "%" }} /></div>}
        </div>
      )}
    </div>
  );
}

function CalendarAgendaContent({ styleMode, suspended }: { styleMode: string; suspended: boolean }) {
  const now = useSharedClock(false, suspended);
  const [events, setEvents] = useState<ImportedCalendarEvent[]>(() => readCalendarEvents());
  const [importStatus, setImportStatus] = useState<string | null>(null);

  const year = now.getFullYear();
  const month = now.getMonth();
  const first = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const mondayOffset = (first.getDay() + 6) % 7;
  const days = Array.from({ length: 42 }, (_, index) => index - mondayOffset + 1);
  const upcoming = getUpcomingCalendarEvents(events, now.getTime(), 4);

  const handleImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const parsed = parseCalendarIcs(await file.text());
      if (parsed.length === 0) {
        setImportStatus("No events found in this .ics file.");
      } else {
        writeCalendarEvents(parsed);
        setEvents(parsed);
        setImportStatus("Imported " + parsed.length + " events.");
      }
    } catch (error) {
      setImportStatus(error instanceof Error ? error.message : "Could not import calendar file.");
    } finally {
      event.target.value = "";
    }
  };

  const importButton = (
    <label className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-white/10 bg-white/[0.05] px-2 py-1 text-[9px] font-medium text-white/65 transition hover:bg-white/10">
      Import .ics
      <input type="file" accept=".ics,text/calendar" className="hidden" onChange={(event) => void handleImport(event)} />
    </label>
  );

  if (styleMode !== "month") {
    return (
      <div className="flex h-full flex-col overflow-hidden">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[12px] font-semibold text-white">Upcoming</div>
            <div className="text-[9px] text-white/45">{now.toLocaleDateString([], { weekday: "long", day: "numeric", month: "short" })}</div>
          </div>
          {importButton}
        </div>
        <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
          {upcoming.length > 0 ? upcoming.map((item) => {
            const startAt = new Date(item.startAt);
            const dateLabel = startAt.toDateString() === now.toDateString()
              ? "Today"
              : startAt.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" });
            const timeLabel = item.allDay
              ? "All day"
              : startAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
            return (
              <div key={item.id} className="flex items-center gap-2 rounded-lg border border-white/[0.07] bg-white/[0.025] px-2.5 py-1.5">
                <div className="h-7 w-1 shrink-0 rounded-full bg-[var(--atmos-highlight)]/80" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[10px] font-medium text-white/90">{item.title}</div>
                  <div className="text-[9px] text-white/45">{dateLabel} · {timeLabel}</div>
                </div>
              </div>
            );
          }) : (
            <div className="flex h-full min-h-[72px] flex-col items-center justify-center gap-1 text-center">
              <div className="text-[11px] text-white/60">Your agenda is clear</div>
              <div className="text-[9px] text-white/35">Import an .ics calendar to show upcoming events</div>
            </div>
          )}
        </div>
        {importStatus && <div className="mt-1 truncate text-[9px] text-[var(--atmos-highlight)]">{importStatus}</div>}
        <div className="mt-1 text-[8px] text-white/30">Stored locally · daily, weekly, monthly and yearly recurrences expanded</div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-[12px] font-semibold text-white">{now.toLocaleDateString([], { month: "long", year: "numeric" })}</span>
        <div className="flex items-center gap-2"><span className="text-[9px] text-white/50">{events.length} events</span>{importButton}</div>
      </div>
      <div className="mb-1 grid grid-cols-7 text-center text-[9px] uppercase text-white/35">{["M","T","W","T","F","S","S"].map((day,index)=><span key={day + index}>{day}</span>)}</div>
      <div className="grid flex-1 grid-cols-7 grid-rows-6 gap-y-0.5 text-center text-[10px]">
        {days.map((day,index)=>{
          const inMonth=day>0&&day<=daysInMonth;
          const isToday=inMonth&&day===now.getDate();
          const dayStart=inMonth?new Date(year,month,day).getTime():0;
          const dayEnd=inMonth?new Date(year,month,day+1).getTime():0;
          const hasEvent=inMonth&&events.some((item)=>item.startAt<dayEnd&&(item.endAt??item.startAt)>=dayStart);
          return <span key={index} className={cn("relative flex items-center justify-center rounded-full",isToday&&"bg-[var(--atmos-accent)] font-semibold text-white",inMonth&&!isToday?"text-white/75":"text-white/20")}>{inMonth?day:""}{hasEvent&&<i className="absolute bottom-0.5 h-1 w-1 rounded-full bg-[var(--atmos-highlight)]" />}</span>;
        })}
      </div>
      {importStatus && <div className="mt-1 truncate text-[9px] text-[var(--atmos-highlight)]">{importStatus}</div>}
    </div>
  );
}

function SystemHudContent({
  suspended,
  compact,
  qualityProfile,
}: {
  suspended: boolean;
  compact: boolean;
  qualityProfile: QualityProfile;
}) {
  const metrics = useSharedSystemMetrics(qualityProfile, suspended);
  const available = metrics !== null;
  if (suspended) return <div className="text-[11px] text-white/45">System monitor paused</div>;
  if (!available) return <div className="flex h-full items-center justify-center text-[11px] text-white/50">System telemetry requires the desktop runtime.</div>;
  const cpu = metrics?.cpuUsagePercent ?? 0;
  const memory = metrics?.totalMemoryBytes ? metrics.usedMemoryBytes / metrics.totalMemoryBytes * 100 : 0;
  const gpuBudget = metrics?.gpuMemoryBudgetBytes ?? 0;
  const gpuUsed = metrics?.gpuMemoryUsedBytes ?? 0;
  const gpuMemoryPercent = gpuBudget > 0 ? Math.max(0, Math.min(100, gpuUsed / gpuBudget * 100)) : 0;
  const hasGpuMemory = gpuBudget > 0 && typeof metrics?.gpuMemoryUsedBytes === "number";
  const gb = (bytes: number) => (bytes / 1024 ** 3).toFixed(1);
  return (
    <div className="flex h-full flex-col justify-between gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/55">
          System Monitor
        </span>
        <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[9px] tabular-nums text-white/55">
          {metrics?.coreCount ?? "—"} cores
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-2">
          <div className="flex items-baseline justify-between">
            <span className="text-[9px] font-medium uppercase tracking-wider text-white/50">CPU</span>
            <span className="font-mono text-[14px] font-semibold tabular-nums text-white">
              {cpu.toFixed(0)}%
            </span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#8E6BFF] to-[#D2C6FF] transition-[width] duration-500"
              style={{ width: `${Math.min(100, Math.max(0, cpu))}%` }}
            />
          </div>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-2">
          <div className="flex items-baseline justify-between">
            <span className="text-[9px] font-medium uppercase tracking-wider text-white/50">RAM</span>
            <span className="font-mono text-[14px] font-semibold tabular-nums text-white">
              {memory.toFixed(0)}%
            </span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#6C8CFF] to-[#B8A9FF] transition-[width] duration-500"
              style={{ width: `${Math.min(100, Math.max(0, memory))}%` }}
            />
          </div>
          <div className="mt-1 truncate font-mono text-[9px] tabular-nums text-white/45">
            {gb(metrics.usedMemoryBytes)} / {gb(metrics.totalMemoryBytes)} GB
          </div>
        </div>
      </div>
      {!compact && (
        <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] px-2.5 py-1.5">
          <div className="flex items-center justify-between gap-2 text-[9px]">
            <span className="truncate text-white/55">
              VRAM · {metrics?.gpuAdapterName || "DXGI"}
            </span>
            <span className="shrink-0 font-mono tabular-nums text-white/85">
              {hasGpuMemory ? `${gb(gpuUsed)} / ${gb(gpuBudget)} GB` : "—"}
            </span>
          </div>
          <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#8E6BFF] to-[#D2C6FF] transition-[width] duration-500"
              style={{ width: `${gpuMemoryPercent}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function BatteryWidgetContent({
  suspended,
  detailed,
  qualityProfile,
}: {
  suspended: boolean;
  detailed: boolean;
  qualityProfile: QualityProfile;
}) {
  const metrics = useSharedSystemMetrics(qualityProfile, suspended);
  const available = metrics !== null;

  if (suspended) return <div className="text-[11px] text-white/45">Battery monitor paused</div>;
  if (!available) return <div className="text-[11px] text-white/50">Battery telemetry requires the Windows desktop runtime.</div>;
  if (metrics?.batteryPresent === false) {
    return <div className="flex h-full flex-col justify-center gap-1"><div className="flex items-center gap-2 text-white/80"><Battery className="h-5 w-5" /><span className="text-[12px] font-semibold">No battery detected</span></div><span className="text-[10px] text-white/40">{metrics.acConnected === true ? "Running on AC power" : "Desktop power source"}</span></div>;
  }
  if (!metrics || metrics.batteryPercent === null) {
    return <div className="flex h-full flex-col justify-center gap-1"><div className="flex items-center gap-2 text-white/80"><Battery className="h-5 w-5" /><span className="text-[12px] font-semibold">Battery status unavailable</span></div><span className="text-[10px] text-white/40">Windows did not report a battery level</span></div>;
  }

  const level = Math.max(0, Math.min(100, metrics.batteryPercent));
  const charging = metrics.charging === true;
  const low = level <= 20;
  const status = charging ? "Charging" : metrics.acConnected === true ? "Plugged in" : "On battery";
  return (
    <div className="flex h-full flex-col justify-between">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/55">Battery</span>
        <span className="inline-flex items-center gap-1 text-[9px] text-white/50">
          {charging ? <BatteryCharging className="h-3.5 w-3.5 text-[var(--atmos-highlight)]" /> : <Battery className="h-3.5 w-3.5" />}
          {status}
        </span>
      </div>
      <div className="flex items-end justify-between gap-2">
        <div className="font-mono text-[30px] font-semibold leading-none tabular-nums text-white">{level}%</div>
        {metrics.batterySaver === true && <span className="rounded-md border border-amber-300/20 bg-amber-300/10 px-2 py-1 text-[9px] font-medium text-amber-100">Battery Saver</span>}
        {metrics.batterySaver === false && detailed && <span className="text-[9px] text-white/35">Saver off</span>}
      </div>
      <div className="h-2 overflow-hidden rounded-full border border-white/10 bg-white/[0.08]">
        <div className={"h-full rounded-full transition-[width] duration-700 " + (low ? "bg-rose-400" : "bg-gradient-to-r from-[var(--atmos-accent)] to-[var(--atmos-highlight)]")} style={{ width: level + "%" }} />
      </div>
      {detailed && <div className="flex justify-between text-[9px] text-white/40"><span>{metrics.acConnected === true ? "AC connected" : metrics.acConnected === false ? "AC disconnected" : "Power status unknown"}</span><span>{charging ? "Charging" : "Battery level"}</span></div>}
    </div>
  );
}

function FocusTimerContent({
  defaultMinutes,
  focusGoal,
}: {
  defaultMinutes: string | null;
  focusGoal?: string;
}) {
  const [timer, setTimer] = useState(() => getFocusTimerSnapshot());

  useEffect(() => {
    return subscribeFocusTimer(setTimer);
  }, []);

  const configuredMins = Math.max(1, Math.min(90, Number(defaultMinutes) || 25));
  const totalSecs = Math.max(60, timer.durationSecs || configuredMins * 60);
  const progress = Math.max(0, Math.min(1, timer.remainingSecs / totalSecs));
  const radius = 20;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  return (
    <div className="flex h-full flex-col justify-between gap-1.5">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 truncate text-[11px] font-medium text-[var(--atmos-text-secondary)]">
          <Timer className="h-3 w-3 shrink-0 text-[var(--atmos-highlight)]" />
          <span className="truncate">
            {focusGoal && focusGoal.trim().length > 0
              ? focusGoal
              : timer.completed
                ? "Complete"
                : timer.running
                  ? "Focusing"
                  : "Focus"}
          </span>
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label={timer.running ? "Pause focus timer" : "Start focus timer"}
            onClick={toggleFocusTimer}
            className="cursor-pointer rounded-md bg-[rgba(var(--atmos-accent-rgb),0.26)] p-1 text-white hover:bg-[rgba(var(--atmos-accent-rgb),0.4)]"
          >
            {timer.running ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
          </button>
          <button
            type="button"
            aria-label="Reset focus timer"
            onClick={() => resetFocusTimer(configuredMins)}
            className="cursor-pointer rounded-md p-1 text-[var(--atmos-text-secondary)] hover:bg-white/[0.1] hover:text-white"
          >
            <RotateCcw className="h-3 w-3" />
          </button>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <svg viewBox="0 0 48 48" className="h-11 w-11 shrink-0 -rotate-90">
          <circle
            cx="24"
            cy="24"
            r={radius}
            fill="none"
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="3.5"
          />
          <circle
            cx="24"
            cy="24"
            r={radius}
            fill="none"
            stroke={timer.completed ? "#34D399" : "var(--atmos-accent)"}
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
          />
        </svg>
        <div className="min-w-0">
          <div
            className={cn(
              "font-mono text-[24px] leading-none font-semibold tabular-nums",
              timer.completed ? "text-emerald-300" : "text-white",
            )}
          >
            {formatDurationSeconds(timer.remainingSecs)}
          </div>
          <div className="mt-1 text-[10px] text-[var(--atmos-text-muted)]">
            {configuredMins}m goal
          </div>
        </div>
      </div>
    </div>
  );
}


interface SpectrumState {
  bars: number[];
  peaks: number[];
  bass: number;
  mid: number;
  high: number;
}

const EMPTY_SPECTRUM: SpectrumState = {
  bars: new Array<number>(24).fill(6),
  peaks: new Array<number>(24).fill(8),
  bass: 0,
  mid: 0,
  high: 0,
};

function AudioWaveformContent({
  pulse,
  suspended = false,
  reducedMotion = false,
  styleMode,
  qualityProfile = "balanced",
  sensitivity = 1,
}: {
  pulse: PulseState;
  suspended?: boolean;
  reducedMotion?: boolean;
  styleMode: string;
  qualityProfile?: QualityProfile;
  sensitivity?: number;
}) {
  const [spectrum, setSpectrum] = useState<SpectrumState>(EMPTY_SPECTRUM);
  const minStepMs =
    qualityProfile === "power-saver" ? 160 : qualityProfile === "high-performance" ? 32 : 65;

  useEffect(() => {
    if (pulse.status !== "active" || suspended) {
      return;
    }
    let lastUpdateMs = 0;
    const syncInitial = window.setTimeout(() => {
      const f = getLatestAudioFeatures();
      if (!f) return;
      const bars = f.waveform
        .slice(0, 24)
        .map((s) => Math.max(8, Math.min(96, Math.abs(s) * 210 * sensitivity)));
      setSpectrum({ bars, peaks: bars, bass: f.bass, mid: f.mid, high: f.high });
    }, 0);

    const unsub = subscribeAudioFeatures((features) => {
      const now = performance.now();
      if (now - lastUpdateMs < minStepMs || !features) return;
      lastUpdateMs = now;
      const samples = features.waveform.slice(0, 24);
      setSpectrum((prev) => {
        const nextBars = new Array<number>(24);
        const nextPeaks = new Array<number>(24);
        for (let i = 0; i < 24; i += 1) {
          const sample = Math.abs(samples[i] ?? 0);
          const bandWeight =
            i < 7 ? 0.6 + features.bass * 0.85 : i < 16 ? 0.6 + features.mid * 0.75 : 0.6 + features.high * 0.85;
          const target = Math.max(8, Math.min(96, sample * 190 * bandWeight * sensitivity));
          const prevVal = prev.bars[i] ?? 8;
          const smooth = prevVal * 0.38 + target * 0.62;
          nextBars[i] = smooth;
          nextPeaks[i] = Math.max(smooth, (prev.peaks[i] ?? 8) - 2.6);
        }
        return {
          bars: nextBars,
          peaks: nextPeaks,
          bass: features.bass,
          mid: features.mid,
          high: features.high,
        };
      });
    });

    return () => {
      window.clearTimeout(syncInitial);
      unsub();
    };
  }, [pulse.status, suspended, minStepMs, sensitivity]);

  const active = pulse.status === "active";

  return (
    <div className="flex h-full flex-col justify-between gap-2">
      <div className="flex items-center justify-between text-[10px] text-[var(--atmos-text-secondary)]">
        <span className="inline-flex items-center gap-1.5 font-medium text-white/90">
          <span
            className={cn(
              "h-1.5 w-1.5 rounded-full",
              active && !suspended && !reducedMotion
                ? "animate-pulse bg-emerald-400"
                : active
                  ? "bg-emerald-400"
                  : "bg-white/25",
            )}
          />
          Spectrum
        </span>
        <div className="flex items-center gap-1.5 font-mono text-[9px] tabular-nums">
          {active ? (
            <>
              <span className="text-[var(--atmos-highlight)]">
                B {Math.round(spectrum.bass * 100)}
              </span>
              <span>M {Math.round(spectrum.mid * 100)}</span>
              <span>H {Math.round(spectrum.high * 100)}</span>
            </>
          ) : (
            <span className="text-[var(--atmos-text-muted)]">
              {pulse.status === "disabled" ? "Pulse Off" : "Unavailable"}
            </span>
          )}
        </div>
      </div>

      <div
        className={cn(
          "relative flex h-14 flex-1 gap-1 pt-1",
          styleMode === "mirror" ? "items-center" : "items-end",
        )}
      >
        {spectrum.bars.map((heightPct, idx) => {
          const val = active ? heightPct : 7;
          const peak = active ? Math.max(val, spectrum.peaks[idx] ?? val) : 7;
          return (
            <div key={idx} className="relative flex h-full flex-1 flex-col justify-end">
              {active && styleMode === "bars" && (
                <div
                  style={{ bottom: `${Math.min(98, peak).toFixed(0)}%` }}
                  className="pointer-events-none absolute inset-x-0 h-[2px] rounded-full bg-white/85 shadow-[0_0_6px_rgba(var(--atmos-highlight-rgb),0.9)]"
                />
              )}
              <div
                style={{
                  height: styleMode === "dots" ? undefined : `${val.toFixed(1)}%`,
                  marginBottom:
                    styleMode === "dots" ? `${Math.min(72, val * 0.7).toFixed(1)}%` : undefined,
                  background: active
                    ? "linear-gradient(to top, var(--atmos-accent), var(--atmos-highlight))"
                    : "rgba(255,255,255,0.12)",
                }}
                className={cn(
                  "w-full transition-[height] duration-75",
                  styleMode === "dots" ? "h-1.5 rounded-full" : "rounded-full",
                  styleMode === "mirror" && "my-auto",
                )}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}


function SceneSwitcherContent({
  activeSceneId,
  onSelectScene,
  styleMode,
}: {
  activeSceneId: SceneId;
  onSelectScene: (sceneId: SceneId) => void;
  styleMode: string;
}) {
  return (
    <div
      className={cn(
        "flex h-full items-center gap-1.5",
        styleMode === "row" ? "flex-nowrap overflow-x-auto" : "flex-wrap",
      )}
    >
      {SCENE_CATALOG.map((scene) => {
        const active = scene.id === activeSceneId;
        const c1 = scene.palette[1] ?? "#7C5CFF";
        const c2 = scene.palette[2] ?? "#B8A9FF";
        return (
          <button
            key={scene.id}
            type="button"
            onClick={() => onSelectScene(scene.id)}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-medium transition-colors",
              active
                ? "border-[rgba(var(--atmos-accent-rgb),0.65)] bg-[rgba(var(--atmos-accent-rgb),0.22)] text-white shadow-[0_0_12px_rgba(var(--atmos-accent-rgb),0.3)]"
                : "border-[var(--atmos-border-subtle)] bg-white/[0.03] text-[var(--atmos-text-secondary)] hover:bg-white/[0.08] hover:text-white",
            )}
          >
            <span
              aria-hidden="true"
              style={{
                background: `linear-gradient(135deg, ${c1}, ${c2})`,
              }}
              className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/25"
            />
            <span>{scene.name}</span>
          </button>
        );
      })}
    </div>
  );
}

function PersonalQuoteContent({ quote }: { quote: string | null }) {
  return (
    <div className="relative flex h-full items-center gap-3">
      <div
        aria-hidden="true"
        className="h-10 w-1 shrink-0 rounded-full bg-gradient-to-b from-[var(--atmos-highlight)] to-[var(--atmos-accent)]"
      />
      <p className="line-clamp-3 text-[13px] leading-relaxed font-medium text-white/95">
        {quote && quote.trim().length > 0 ? quote : "Quiet clarity beats constant noise."}
      </p>
    </div>
  );
}

function LyricsSyncWidgetContent({
  media,
  reducedMotion,
  suspended,
  motionPreset,
  styleMode,
}: {
  media: MediaState;
  reducedMotion: boolean;
  suspended: boolean;
  motionPreset: LyricsMotionPreset;
  styleMode: string;
}) {
  const { parsed, clockAnchor, getPlaybackMs } = useLyricsEngine(media);
  const [activeIdx, setActiveIdx] = useState<number>(-1);
  const lineIdxRef = useRef<number>(-2);
  const wordRefs = useRef<Map<number, HTMLSpanElement>>(new Map());

  useEffect(() => {
    if (!parsed) {
      return;
    }

    let rafId = 0;
    let disposed = false;

    const tick = () => {
      if (disposed) return;
      const playbackMs = getPlaybackMs();
      const state = evaluateLyricsAtTime(parsed, playbackMs);

      if (state.activeIndex !== lineIdxRef.current) {
        lineIdxRef.current = state.activeIndex;
        setActiveIdx(state.activeIndex);
      }

      const activeLine = state.activeIndex >= 0 ? parsed.lines[state.activeIndex] : undefined;
      if (activeLine && parsed.synced) {
        const adjusted = playbackMs + parsed.offsetMs;
        for (let i = 0; i < activeLine.words.length; i += 1) {
          const w = activeLine.words[i]!;
          const el = wordRefs.current.get(i);
          if (!el) continue;
          const span = Math.max(80, w.endMs - w.startMs);
          const fill = Math.max(0, Math.min(1, (adjusted - w.startMs) / span));
          el.style.setProperty("--w-fill", `${(fill * 100).toFixed(1)}%`);
        }
      }

      if (clockAnchor.playing && parsed.synced && !reducedMotion && !suspended) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const startId = window.setTimeout(tick, 0);
    return () => {
      disposed = true;
      window.clearTimeout(startId);
      cancelAnimationFrame(rafId);
    };
  }, [parsed, clockAnchor, getPlaybackMs, reducedMotion, suspended]);

  if (!media.activeSession) {
    return (
      <div className="flex h-full items-center gap-2.5 text-[12px] text-[var(--atmos-text-secondary)]">
        <Music2 className="h-4 w-4 text-[var(--atmos-text-muted)]" />
        <span>No active media</span>
      </div>
    );
  }

  if (!parsed || parsed.lines.length === 0) {
    return (
      <div className="flex h-full flex-col justify-between">
        <span className="truncate text-[11px] font-medium text-[var(--atmos-highlight)]">
          {media.activeSession.title}
        </span>
        <span className="text-[12px] text-[var(--atmos-text-secondary)]">
          No synced lyrics loaded
        </span>
      </div>
    );
  }

  const currentLine = activeIdx >= 0 ? parsed.lines[activeIdx] : parsed.lines[0];
  const nextLine =
    styleMode === "single"
      ? undefined
      : activeIdx >= 0
        ? parsed.lines[activeIdx + 1]
        : parsed.lines[1];

  return (
    <div className="flex h-full flex-col justify-between overflow-hidden">
      <div className="flex items-center justify-between text-[10px] text-[var(--atmos-text-secondary)]">
        <span className="truncate">{media.activeSession.title}</span>
        <span>{motionPreset.split("-")[0]}</span>
      </div>

      <div className="my-auto space-y-1">
        {currentLine && (
          <div className="line-clamp-2 text-[14px] leading-snug font-semibold text-white">
            {parsed.synced && activeIdx >= 0 ? (
              currentLine.words.map((word, idx) => (
                <span
                  key={`${currentLine.id}-cw-${idx}`}
                  ref={(el) => {
                    if (el) wordRefs.current.set(idx, el);
                    else wordRefs.current.delete(idx);
                  }}
                  className="atmos-lyric-word-sweep inline-block whitespace-pre-wrap"
                >
                  {word.text}
                </span>
              ))
            ) : (
              currentLine.text
            )}
          </div>
        )}
        {nextLine && (
          <div className="truncate text-[11px] text-white/45 transition-opacity">
            {nextLine.text}
          </div>
        )}
      </div>
    </div>
  );
}

function CountdownWidgetContent({
  label,
  targetIso,
  suspended,
}: {
  label: string;
  targetIso?: string;
  suspended: boolean;
}) {
  const now = useSharedClock(true, suspended);
  const parsedMs = targetIso ? Date.parse(targetIso) : Number.NaN;
  const fallbackTargetMs = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7, 18, 0, 0).getTime();
  const targetMs = Number.isFinite(parsedMs) ? parsedMs : fallbackTargetMs;
  const diffSecs = Math.max(0, Math.floor((targetMs - now.getTime()) / 1000));
  const days = Math.floor(diffSecs / 86400);
  const hours = Math.floor((diffSecs % 86400) / 3600);
  const mins = Math.floor((diffSecs % 3600) / 60);
  const secs = diffSecs % 60;

  return (
    <div className="flex h-full flex-col justify-between">
      <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--atmos-text-secondary)]">
        <span className="truncate">{label || "Countdown"}</span>
        <span className="font-mono text-[9px] text-[var(--atmos-highlight)]">
          {diffSecs === 0 ? "Reached" : `${days}d left`}
        </span>
      </div>
      <div className="grid grid-cols-4 gap-1.5 text-center font-mono tabular-nums">
        {[
          { v: String(days).padStart(2, "0"), u: "D" },
          { v: String(hours).padStart(2, "0"), u: "H" },
          { v: String(mins).padStart(2, "0"), u: "M" },
          { v: String(secs).padStart(2, "0"), u: "S" },
        ].map((item) => (
          <div key={item.u} className="rounded-lg border border-white/8 bg-white/[0.03] py-1.5">
            <div className="text-[16px] font-semibold leading-none text-white">{item.v}</div>
            <div className="mt-1 text-[8px] text-white/45">{item.u}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function CustomWidgetContent({
  text,
  imageUrl,
  accentColor,
}: {
  text: string | null;
  imageUrl: string | null;
  accentColor: string | null;
}) {
  return (
    <div className="relative flex h-full items-center gap-3 overflow-hidden">
      {imageUrl && (
        <img
          src={imageUrl}
          alt={text || "Custom widget"}
          className="h-14 w-14 shrink-0 rounded-xl border border-white/10 object-cover"
        />
      )}
      <div
        aria-hidden="true"
        style={accentColor ? { backgroundColor: accentColor } : undefined}
        className="h-10 w-1 shrink-0 rounded-full bg-gradient-to-b from-[var(--atmos-highlight)] to-[var(--atmos-accent)]"
      />
      <p className="line-clamp-3 text-[13px] leading-relaxed font-medium text-white/95">
        {text && text.trim().length > 0 ? text : "Custom Atmos Widget"}
      </p>
    </div>
  );
}
