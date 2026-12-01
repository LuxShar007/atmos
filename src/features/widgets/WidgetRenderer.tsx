import { useEffect, useRef, useState } from "react";
import { Disc3, Music2, Pause, Play, RotateCcw, SkipBack, SkipForward } from "lucide-react";
import { useLyricsEngine } from "@/hooks/useLyricsEngine";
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
  AudioFeatures,
  LyricsMotionPreset,
  MediaCommandAction,
  MediaState,
  PulseState,
  SceneId,
  WidgetConfig,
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
}

export function WidgetRenderer({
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
}: WidgetRendererProps) {
  const accentBorder = widget.useThemeAccent
    ? "border-[rgba(var(--atmos-accent-rgb),0.4)]"
    : "border-white/[0.12]";

  return (
    <div
      style={{
        backgroundColor: `color-mix(in srgb, var(--atmos-surface) ${Math.round(widget.opacity * 82)}%, transparent)`,
        backdropFilter: "blur(var(--atmos-blur-radius)) saturate(170%)",
        WebkitBackdropFilter: "blur(var(--atmos-blur-radius)) saturate(170%)",
      }}
      className={cn(
        "flex h-full w-full flex-col justify-between overflow-hidden rounded-2xl border p-3.5 shadow-[0_18px_42px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.14)]",
        accentBorder,
      )}
    >
      {widget.kind === "now-playing" && (
        <NowPlayingContent
          media={media}
          onControlMedia={onControlMedia}
          compact={compact}
          styleMode={widget.customText ?? "standard"}
        />
      )}
      {widget.kind === "album-artwork" && (
        <AlbumArtworkContent media={media} styleMode={widget.customText ?? "card"} />
      )}
      {widget.kind === "ambient-clock" && (
        <AmbientClockContent styleMode={widget.customText ?? "24h"} />
      )}
      {widget.kind === "focus-timer" && (
        <FocusTimerContent key={widget.customText ?? "25"} defaultMinutes={widget.customText} />
      )}
      {widget.kind === "audio-waveform" && (
        <AudioWaveformContent
          pulse={pulse}
          suspended={suspended}
          styleMode={widget.customText ?? "bars"}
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
}

function NowPlayingContent({
  media,
  onControlMedia,
  compact,
  styleMode,
}: {
  media: MediaState;
  onControlMedia: (action: MediaCommandAction) => void;
  compact: boolean;
  styleMode: string;
}) {
  const session = media.activeSession;
  if (!session) {
    return (
      <div className="flex h-full items-center gap-2.5 text-[12px] text-[var(--atmos-text-secondary)]">
        <Disc3 className="h-4 w-4 shrink-0 text-[var(--atmos-text-muted)]" />
        <span>{media.availability === "unsupported" ? "Unavailable" : "No media playing"}</span>
      </div>
    );
  }

  const isPlaying = session.playbackStatus === "playing";
  const showArtwork = styleMode !== "compact";
  const artSize = styleMode === "art-focus" ? "h-16 w-16" : "h-14 w-14";
  return (
    <div className="flex h-full items-center gap-3">
      {showArtwork &&
        (media.artworkDataUrl ? (
          <img
            src={media.artworkDataUrl}
            alt={session.album || session.title}
            className={`${artSize} shrink-0 rounded-xl border border-white/10 object-cover`}
          />
        ) : (
          <div
            className={`flex ${artSize} shrink-0 items-center justify-center rounded-xl border border-[var(--atmos-border-subtle)] bg-white/[0.04] text-[var(--atmos-highlight)]`}
          >
            <Disc3 className="h-6 w-6" />
          </div>
        ))}
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13px] font-semibold text-[var(--atmos-text-primary)]">
          {session.title || "Untitled"}
        </div>
        <div className="truncate text-[11px] text-[var(--atmos-text-secondary)]">
          {session.artist || formatFriendlyAppName(session.appId)}
        </div>
        <div className="mt-2 flex items-center gap-1.5">
          {media.capabilities.canPrevious && (
            <button
              type="button"
              aria-label="Previous track"
              onClick={() => onControlMedia("previous")}
              className="rounded-lg p-1 text-[var(--atmos-text-secondary)] transition-colors hover:bg-white/[0.08] hover:text-white"
            >
              <SkipBack className="h-3.5 w-3.5" />
            </button>
          )}
          {(isPlaying ? media.capabilities.canPause : media.capabilities.canPlay) && (
            <button
              type="button"
              aria-label={isPlaying ? "Pause" : "Play"}
              onClick={() => onControlMedia(isPlaying ? "pause" : "play")}
              className="rounded-lg bg-[rgba(var(--atmos-accent-rgb),0.22)] p-1.5 text-[var(--atmos-highlight)] transition-colors hover:bg-[rgba(var(--atmos-accent-rgb),0.36)]"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            </button>
          )}
          {media.capabilities.canNext && (
            <button
              type="button"
              aria-label="Next track"
              onClick={() => onControlMedia("next")}
              className="rounded-lg p-1 text-[var(--atmos-text-secondary)] transition-colors hover:bg-white/[0.08] hover:text-white"
            >
              <SkipForward className="h-3.5 w-3.5" />
            </button>
          )}
          {!compact && media.durationSecs !== null && (
            <span className="ml-auto font-mono text-[10px] tabular-nums text-[var(--atmos-text-muted)]">
              {formatDurationSeconds(media.positionSecs)} /{" "}
              {formatDurationSeconds(media.durationSecs)}
            </span>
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
        <Disc3 className="h-6 w-6 text-[var(--atmos-text-muted)]" />
        <span className="text-[11px] text-[var(--atmos-text-secondary)]">No artwork</span>
      </div>
    );
  }
  if (styleMode === "vinyl") {
    const playing = media.activeSession?.playbackStatus === "playing";
    return (
      <div className="flex h-full w-full items-center justify-center">
        <div
          style={{ animationPlayState: playing ? "running" : "paused" }}
          className="atmos-vinyl-disc atmos-vinyl-spin flex aspect-square h-full max-h-full items-center justify-center rounded-full border border-white/15 p-5"
        >
          <img
            src={media.artworkDataUrl}
            alt={media.activeSession?.album ?? "Album artwork"}
            className="h-full w-full rounded-full object-cover ring-2 ring-black/70"
          />
        </div>
      </div>
    );
  }
  return (
    <div
      className={cn(
        "relative h-full w-full overflow-hidden",
        styleMode === "bleed" ? "rounded-none" : "rounded-xl",
      )}
    >
      <img
        src={media.artworkDataUrl}
        alt={media.activeSession?.album ?? "Album artwork"}
        className="h-full w-full object-cover"
      />
    </div>
  );
}

function AmbientClockContent({ styleMode }: { styleMode: string }) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const timeText = now.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: styleMode === "seconds" ? "2-digit" : undefined,
    hour12: styleMode === "12h",
  });
  const dateText = now.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });

  return (
    <div className="flex h-full flex-col justify-center">
      <div className="font-mono text-[26px] leading-none font-semibold tracking-tight tabular-nums text-[var(--atmos-text-primary)]">
        {timeText}
      </div>
      {styleMode !== "minimal" && (
        <div className="mt-1.5 text-[11px] text-[var(--atmos-text-secondary)]">{dateText}</div>
      )}
    </div>
  );
}

function FocusTimerContent({ defaultMinutes }: { defaultMinutes: string | null }) {
  const [timer, setTimer] = useState(() => getFocusTimerSnapshot());

  useEffect(() => {
    return subscribeFocusTimer(setTimer);
  }, []);

  const configuredMins = Math.max(1, Math.min(90, Number(defaultMinutes) || 25));

  return (
    <div className="flex h-full flex-col justify-between">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-[var(--atmos-text-secondary)]">
          {timer.completed ? "Complete" : "Focus"}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label={timer.running ? "Pause focus timer" : "Start focus timer"}
            onClick={toggleFocusTimer}
            className="cursor-pointer rounded-md bg-[rgba(var(--atmos-accent-rgb),0.24)] p-1 text-[var(--atmos-highlight)] hover:bg-[rgba(var(--atmos-accent-rgb),0.38)]"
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
      <div
        className={cn(
          "font-mono text-[26px] leading-none font-semibold tabular-nums",
          timer.completed ? "text-emerald-300" : "text-[var(--atmos-text-primary)]",
        )}
      >
        {formatDurationSeconds(timer.remainingSecs)}
      </div>
    </div>
  );
}

function AudioWaveformContent({
  pulse,
  suspended = false,
  styleMode,
}: {
  pulse: PulseState;
  suspended?: boolean;
  styleMode: string;
}) {
  const [audioFeatures, setAudioFeatures] = useState<AudioFeatures | null>(() =>
    getLatestAudioFeatures(),
  );

  useEffect(() => {
    if (pulse.status !== "active" || suspended) {
      return;
    }
    let lastUpdateMs = 0;
    return subscribeAudioFeatures((features) => {
      const now = performance.now();
      if (now - lastUpdateMs < 80) return;
      lastUpdateMs = now;
      setAudioFeatures(features);
    });
  }, [pulse.status, suspended]);

  const active = pulse.status === "active" && audioFeatures !== null;
  const bars = active ? audioFeatures.waveform.slice(0, 24) : new Array<number>(24).fill(0);

  return (
    <div className="flex h-full flex-col justify-between">
      <div className="flex items-center justify-between text-[11px] text-[var(--atmos-text-secondary)]">
        <span>Audio</span>
        <span>
          {pulse.status === "active" ? "Active" : pulse.status === "disabled" ? "Off" : "Unavailable"}
        </span>
      </div>
      <div
        className={cn(
          "flex h-12 gap-1 pt-2",
          styleMode === "mirror" ? "items-center" : "items-end",
        )}
      >
        {bars.map((sample, idx) => {
          const heightPct = active ? Math.max(8, Math.min(100, Math.abs(sample) * 180)) : 6;
          return (
            <div
              key={idx}
              style={{ height: `${heightPct}%` }}
              className={cn(
                "flex-1 transition-[height] duration-75",
                styleMode === "dots" ? "max-h-2 rounded-full" : "rounded-full",
                active ? "bg-[var(--atmos-accent)]" : "bg-white/10",
              )}
            />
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
        return (
          <button
            key={scene.id}
            type="button"
            onClick={() => onSelectScene(scene.id)}
            className={cn(
              "cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors",
              active
                ? "border-[rgba(var(--atmos-accent-rgb),0.55)] bg-[rgba(var(--atmos-accent-rgb),0.2)] text-[var(--atmos-highlight)]"
                : "border-[var(--atmos-border-subtle)] bg-white/[0.03] text-[var(--atmos-text-secondary)] hover:text-white",
            )}
          >
            {scene.name}
          </button>
        );
      })}
    </div>
  );
}

function PersonalQuoteContent({ quote }: { quote: string | null }) {
  return (
    <div className="flex h-full items-center">
      <p className="line-clamp-3 text-[13px] leading-relaxed font-medium text-[var(--atmos-text-primary)]">
        {quote && quote.trim().length > 0 ? quote : "Quiet clarity"}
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
