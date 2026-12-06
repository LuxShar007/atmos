import { useEffect, useMemo, useState } from "react";
import { BarChart3, Clock3, Disc3, Download, History, Pause, Play, RotateCcw, ShieldCheck } from "lucide-react";
import { GlassSurface } from "@/components/GlassSurface";
import { SectionHeader } from "@/components/SectionHeader";
import {
  clearListeningHistory,
  exportListeningHistory,
  isListeningTrackingEnabled,
  listeningHistoryEvent,
  readListeningHistory,
  setListeningTrackingEnabled,
  type ListeningHistory,
} from "@/lib/listeningIntelligence";
import type { MediaState } from "@/types/contracts";

interface ListeningInsightsPageProps {
  media: MediaState;
}

function formatTime(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
}

export function ListeningInsightsPage({ media }: ListeningInsightsPageProps) {
  const [history, setHistory] = useState<ListeningHistory>(() => readListeningHistory());
  const [confirmClear, setConfirmClear] = useState(false);
  const [trackingEnabled, setTrackingEnabled] = useState(() => isListeningTrackingEnabled());

  useEffect(() => {
    const refresh = () => setHistory(readListeningHistory());
    const refreshTracking = () => setTrackingEnabled(isListeningTrackingEnabled());
    window.addEventListener(listeningHistoryEvent, refresh);
    window.addEventListener("storage", refresh);
    window.addEventListener("atmos:listening-tracking-changed", refreshTracking);
    return () => {
      window.removeEventListener(listeningHistoryEvent, refresh);
      window.removeEventListener("storage", refresh);
      window.removeEventListener("atmos:listening-tracking-changed", refreshTracking);
    };
  }, []);

  const totalSeconds = history.tracks.reduce((sum, track) => sum + track.seconds, 0);
  const totalPlays = history.tracks.reduce((sum, track) => sum + track.plays, 0);
  const topTracks = useMemo(
    () => [...history.tracks].sort((a, b) => b.seconds - a.seconds).slice(0, 6),
    [history.tracks],
  );
  const week = useMemo(() => {
    const today = new Date();
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(today);
      date.setDate(today.getDate() - (6 - index));
      const key = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
      return {
        key,
        label: date.toLocaleDateString(undefined, { weekday: "short" }),
        seconds: history.days.find((day) => day.date === key)?.seconds ?? 0,
      };
    });
  }, [history.days]);
  const maxDay = Math.max(1, ...week.map((day) => day.seconds));
  const current = media.activeSession;

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Listening Intelligence"
        action={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={exportListeningHistory}
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.035] px-3 py-2 text-[11px] text-[var(--atmos-text-secondary)] transition-colors hover:border-white/20 hover:text-white"
            >
              <Download className="h-3.5 w-3.5" />
              Export JSON
            </button>
            <button
              type="button"
              onClick={() => {
                if (confirmClear) {
                  clearListeningHistory();
                  setConfirmClear(false);
                  setHistory(readListeningHistory());
                } else setConfirmClear(true);
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.035] px-3 py-2 text-[11px] text-[var(--atmos-text-secondary)] transition-colors hover:border-white/20 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {confirmClear ? "Confirm clear" : "Clear history"}
            </button>
          </div>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[rgba(var(--atmos-accent-rgb),0.2)] bg-[rgba(var(--atmos-accent-rgb),0.055)] p-4">
        <div className="flex min-w-0 items-start gap-3">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--atmos-highlight)]" />
          <div>
            <div className="text-[12px] font-medium text-[var(--atmos-text-primary)]">Private by design</div>
            <p className="mt-1 text-[11px] leading-relaxed text-[var(--atmos-text-secondary)]">
              Listening history stays in this app's local storage on this device. It is not uploaded or synced. Pause tracking whenever you want; clear history at any time.
            </p>
          </div>
        </div>
        <button
          type="button"
          aria-pressed={trackingEnabled}
          onClick={() => setListeningTrackingEnabled(!trackingEnabled)}
          className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-[10px] font-medium text-white transition-colors hover:bg-white/10"
        >
          {trackingEnabled ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          {trackingEnabled ? "Pause tracking" : "Resume tracking"}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <GlassSurface className="p-4">
          <div className="flex items-center gap-2 text-[11px] text-[var(--atmos-text-secondary)]"><Clock3 className="h-4 w-4" /> Total listening</div>
          <div className="mt-3 text-2xl font-semibold tracking-tight text-white">{formatTime(totalSeconds)}</div>
          <div className="mt-1 text-[10px] text-[var(--atmos-text-muted)]">Recorded listening time</div>
        </GlassSurface>
        <GlassSurface className="p-4">
          <div className="flex items-center gap-2 text-[11px] text-[var(--atmos-text-secondary)]"><Disc3 className="h-4 w-4" /> Plays</div>
          <div className="mt-3 text-2xl font-semibold tracking-tight text-white">{totalPlays.toLocaleString()}</div>
          <div className="mt-1 text-[10px] text-[var(--atmos-text-muted)]">Track play starts</div>
        </GlassSurface>
        <GlassSurface className="p-4">
          <div className="flex items-center gap-2 text-[11px] text-[var(--atmos-text-secondary)]"><History className="h-4 w-4" /> Tracks</div>
          <div className="mt-3 text-2xl font-semibold tracking-tight text-white">{history.tracks.length.toLocaleString()}</div>
          <div className="mt-1 text-[10px] text-[var(--atmos-text-muted)]">Unique tracks recorded</div>
        </GlassSurface>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <GlassSurface className="xl:col-span-7 p-5">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-[var(--atmos-highlight)]" />
            <h2 className="text-[13px] font-semibold text-[var(--atmos-text-primary)]">Last seven days</h2>
          </div>
          <div className="mt-6 flex h-44 items-end gap-3">
            {week.map((day) => (
              <div key={day.key} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2">
                <span className="text-[9px] tabular-nums text-[var(--atmos-text-muted)]">{day.seconds ? formatTime(day.seconds) : "—"}</span>
                <div className="flex h-32 w-full items-end overflow-hidden rounded-lg bg-white/[0.035]">
                  <div
                    className="w-full rounded-lg bg-[var(--atmos-accent)] shadow-[0_0_18px_rgba(var(--atmos-accent-rgb),0.25)] transition-[height] duration-700"
                    style={{ height: `${day.seconds ? Math.max(4, (day.seconds / maxDay) * 100) : 0}%` }}
                  />
                </div>
                <span className="text-[10px] text-[var(--atmos-text-secondary)]">{day.label}</span>
              </div>
            ))}
          </div>
        </GlassSurface>

        <GlassSurface className="xl:col-span-5 p-5">
          <h2 className="text-[13px] font-semibold text-[var(--atmos-text-primary)]">Now playing</h2>
          {current ? (
            <div className="mt-4 flex items-center gap-3">
              {media.artworkDataUrl ? (
                <img src={media.artworkDataUrl} alt="" className="h-14 w-14 rounded-xl object-cover" />
              ) : (
                <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-white/[0.05]"><Disc3 className="h-5 w-5 text-[var(--atmos-highlight)]" /></div>
              )}
              <div className="min-w-0">
                <div className="truncate text-[12px] font-medium text-white">{current.title || "Untitled"}</div>
                <div className="truncate text-[11px] text-[var(--atmos-text-secondary)]">{current.artist || "Unknown artist"}</div>
                <div className="mt-1 text-[9px] uppercase tracking-wider text-[var(--atmos-highlight)]">{current.playbackStatus}</div>
              </div>
            </div>
          ) : (
            <p className="mt-4 text-[11px] text-[var(--atmos-text-secondary)]">No active media session detected.</p>
          )}
        </GlassSurface>
      </div>

      <GlassSurface className="p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[13px] font-semibold text-[var(--atmos-text-primary)]">Most listened</h2>
          <span className="text-[10px] text-[var(--atmos-text-muted)]">Ranked by recorded time</span>
        </div>
        {topTracks.length ? (
          <div className="mt-3 divide-y divide-white/[0.055]">
            {topTracks.map((track, index) => (
              <div key={track.key} className="flex items-center gap-3 py-3">
                <span className="w-5 text-[11px] tabular-nums text-[var(--atmos-text-muted)]">{String(index + 1).padStart(2, "0")}</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12px] font-medium text-[var(--atmos-text-primary)]">{track.title}</div>
                  <div className="truncate text-[10px] text-[var(--atmos-text-secondary)]">{track.artist}{track.album ? ` · ${track.album}` : ""}</div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] font-medium tabular-nums text-white">{formatTime(track.seconds)}</div>
                  <div className="text-[9px] text-[var(--atmos-text-muted)]">{track.plays} plays</div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="py-10 text-center text-[11px] text-[var(--atmos-text-secondary)]">
            Your listening story starts when a track plays. Keep Atmos open and this page will build your private history.
          </div>
        )}
      </GlassSurface>
    </div>
  );
}
