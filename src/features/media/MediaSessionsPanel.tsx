import { Disc3, Pause, Play, RefreshCw, SkipBack, SkipForward } from "lucide-react";
import { GlassSurface } from "@/components/GlassSurface";
import { SectionHeader } from "@/components/SectionHeader";
import { formatDurationSeconds, formatFriendlyAppName } from "@/lib/formatters";
import type { MediaCommandAction, MediaState } from "@/types/contracts";

interface MediaSessionsPanelProps {
  media: MediaState;
  onRefresh: () => Promise<void>;
  onSelectSession: (sessionId: string) => Promise<void>;
  onControl: (action: MediaCommandAction) => Promise<void>;
}

export function MediaSessionsPanel({
  media,
  onRefresh,
  onSelectSession,
  onControl,
}: MediaSessionsPanelProps) {
  const active = media.activeSession;
  const isPlaying = active?.playbackStatus === "playing";

  return (
    <GlassSurface className="space-y-4 p-5">
      <SectionHeader
        title="Media Sessions"
        action={
          <button
            type="button"
            onClick={() => void onRefresh()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--atmos-border-subtle)] bg-white/[0.03] px-3 py-1.5 text-[12px] font-medium text-[var(--atmos-text-secondary)] hover:text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        }
      />

      {!active ? (
        <div className="flex items-center gap-3 rounded-xl border border-[var(--atmos-border-subtle)] bg-black/20 px-4 py-3.5 text-[12px] text-[var(--atmos-text-secondary)]">
          <Disc3 className="h-4 w-4 text-[var(--atmos-text-muted)]" />
          <span>{media.statusMessage ?? "No active media session"}</span>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-4 rounded-xl border border-[var(--atmos-border-subtle)] bg-black/25 p-4">
            {media.artworkDataUrl ? (
              <img
                src={media.artworkDataUrl}
                alt={active.album || active.title}
                className="h-16 w-16 rounded-xl border border-white/10 object-cover"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-xl border border-[var(--atmos-border-subtle)] bg-white/[0.04]">
                <Disc3 className="h-6 w-6 text-[var(--atmos-highlight)]" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-medium text-[var(--atmos-highlight)]">
                {formatFriendlyAppName(active.appId)}
              </div>
              <div className="mt-0.5 truncate text-[15px] font-semibold text-[var(--atmos-text-primary)]">
                {active.title || "Untitled"}
              </div>
              {(active.artist || active.album) && (
                <div className="truncate text-[12px] text-[var(--atmos-text-secondary)]">
                  {[active.artist, active.album].filter(Boolean).join(" · ")}
                </div>
              )}
              {media.durationSecs !== null && (
                <div className="mt-1 font-mono text-[11px] tabular-nums text-[var(--atmos-text-muted)]">
                  {formatDurationSeconds(media.positionSecs)} /{" "}
                  {formatDurationSeconds(media.durationSecs)}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              {media.capabilities.canPrevious && (
                <button
                  type="button"
                  aria-label="Previous track"
                  onClick={() => void onControl("previous")}
                  className="cursor-pointer rounded-xl border border-[var(--atmos-border-subtle)] bg-white/[0.04] p-2 text-[var(--atmos-text-secondary)] hover:text-white"
                >
                  <SkipBack className="h-4 w-4" />
                </button>
              )}
              {(isPlaying ? media.capabilities.canPause : media.capabilities.canPlay) && (
                <button
                  type="button"
                  aria-label={isPlaying ? "Pause" : "Play"}
                  onClick={() => void onControl(isPlaying ? "pause" : "play")}
                  className="cursor-pointer rounded-xl bg-[var(--atmos-accent)] p-2.5 text-white hover:opacity-90"
                >
                  {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                </button>
              )}
              {media.capabilities.canNext && (
                <button
                  type="button"
                  aria-label="Next track"
                  onClick={() => void onControl("next")}
                  className="cursor-pointer rounded-xl border border-[var(--atmos-border-subtle)] bg-white/[0.04] p-2 text-[var(--atmos-text-secondary)] hover:text-white"
                >
                  <SkipForward className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {media.sessions.length > 1 && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {media.sessions.map((session) => (
                <button
                  key={session.sessionId}
                  type="button"
                  onClick={() => void onSelectSession(session.sessionId)}
                  className={`cursor-pointer rounded-xl border px-3 py-2 text-left transition-colors ${
                    session.sessionId === active.sessionId
                      ? "border-[rgba(var(--atmos-accent-rgb),0.55)] bg-[rgba(var(--atmos-accent-rgb),0.14)]"
                      : "border-[var(--atmos-border-subtle)] bg-white/[0.02] hover:bg-white/[0.04]"
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-medium text-[var(--atmos-highlight)]">
                      {formatFriendlyAppName(session.appId)}
                    </span>
                    <span className="capitalize text-[var(--atmos-text-muted)]">
                      {session.playbackStatus}
                    </span>
                  </div>
                  <div className="mt-0.5 truncate text-[12px] text-[var(--atmos-text-primary)]">
                    {session.title || "Untitled"}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </GlassSurface>
  );
}
