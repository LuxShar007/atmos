import { useEffect, useMemo, useState } from "react";
import { BarChart3, Clock3, Disc3, History, Music2, RotateCcw, Sparkles, Users } from "lucide-react";
import { GlassSurface } from "@/components/GlassSurface";
import { SectionHeader } from "@/components/SectionHeader";
import { clearListeningHistory, getListeningStats, type ListeningStats, type ListeningTrackRecord } from "@/lib/listeningHistory";

function formatListeningTime(seconds: number): string {
  const totalMinutes = Math.floor(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0) return minutes > 0 ? hours + "h " + minutes + "m" : hours + "h";
  return totalMinutes + " min";
}

function formatLastPlayed(timestamp: number): string {
  if (!timestamp) return "Not played yet";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(timestamp);
}

function TrackRow({ track, rank, metric }: { track: ListeningTrackRecord; rank?: number; metric: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.025] px-3 py-3">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/[0.06] text-[var(--atmos-highlight)]">
        <Disc3 className="h-5 w-5" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13px] font-medium text-[var(--atmos-text-primary)]">{rank ? rank + ". " : ""}{track.title}</div>
        <div className="truncate text-[11px] text-[var(--atmos-text-secondary)]">{track.artist}{track.album ? " · " + track.album : ""}</div>
      </div>
      <div className="shrink-0 text-right text-[11px] tabular-nums text-[var(--atmos-text-secondary)]">{metric}</div>
    </div>
  );
}

export function ListeningIntelligencePage() {
  const [stats, setStats] = useState<ListeningStats>(() => getListeningStats());
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    const refresh = () => setStats(getListeningStats());
    const timer = window.setInterval(refresh, 15_000);
    window.addEventListener("storage", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  const totalTime = useMemo(() => formatListeningTime(stats.totalSeconds), [stats.totalSeconds]);

  const clear = () => {
    clearListeningHistory();
    setStats(getListeningStats());
    setConfirmClear(false);
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Listening Intelligence"
        action={
          <button type="button" onClick={() => setConfirmClear(true)} className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[11px] text-[var(--atmos-text-secondary)] transition-colors hover:border-red-400/30 hover:text-red-200">
            <RotateCcw className="h-3.5 w-3.5" /> Clear history
          </button>
        }
      />
      <p className="-mt-4 text-[11px] text-[var(--atmos-text-secondary)]">Your personal listening diary, stored locally on this device.</p>

      {confirmClear && (
        <GlassSurface className="flex flex-wrap items-center justify-between gap-3 p-4">
          <span className="text-[12px] text-[var(--atmos-text-primary)]">Clear all locally stored listening history?</span>
          <div className="flex gap-2">
            <button type="button" onClick={() => setConfirmClear(false)} className="rounded-lg border border-white/10 px-3 py-1.5 text-[11px]">Cancel</button>
            <button type="button" onClick={clear} className="rounded-lg bg-red-500/80 px-3 py-1.5 text-[11px] font-medium text-white">Clear history</button>
          </div>
        </GlassSurface>
      )}

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[
          { label: "Listening time", value: totalTime, icon: Clock3 },
          { label: "Track plays", value: stats.totalPlays.toLocaleString(), icon: Music2 },
          { label: "Artists discovered", value: stats.uniqueArtists.toLocaleString(), icon: Users },
          { label: "Tracks tracked", value: stats.tracks.length.toLocaleString(), icon: Disc3 },
        ].map((item) => {
          const Icon = item.icon;
          return <GlassSurface key={item.label} className="p-4">
            <div className="flex items-center justify-between text-[var(--atmos-text-secondary)]"><span className="text-[11px]">{item.label}</span><Icon className="h-4 w-4" /></div>
            <div className="mt-3 text-2xl font-semibold tracking-tight text-[var(--atmos-text-primary)]">{item.value}</div>
          </GlassSurface>;
        })}
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <GlassSurface className="space-y-3 p-5">
          <div className="flex items-center gap-2"><History className="h-4 w-4 text-[var(--atmos-highlight)]" /><h2 className="text-[14px] font-semibold">Recently played</h2></div>
          {stats.recentTracks.length ? stats.recentTracks.map(track => <TrackRow key={track.key} track={track} metric={formatLastPlayed(track.lastPlayedAt)} />) : <EmptyState />}
        </GlassSurface>
        <GlassSurface className="space-y-3 p-5">
          <div className="flex items-center gap-2"><BarChart3 className="h-4 w-4 text-[var(--atmos-highlight)]" /><h2 className="text-[14px] font-semibold">Your top tracks</h2></div>
          {stats.topTracks.length ? stats.topTracks.map((track, index) => {
            const max = Math.max(1, ...stats.topTracks.map(item => item.listenedSeconds));
            const width = Math.max(4, track.listenedSeconds / max * 100);
            return <div key={track.key} className="space-y-1.5">
              <TrackRow track={track} rank={index + 1} metric={formatListeningTime(track.listenedSeconds)} />
              <div className="ml-3 h-1 overflow-hidden rounded-full bg-white/[0.06]"><div className="h-full rounded-full bg-gradient-to-r from-[var(--atmos-accent)] to-[var(--atmos-highlight)]" style={{ width: width + "%" }} /></div>
            </div>;
          }) : <EmptyState />}
        </GlassSurface>
      </div>

      <GlassSurface className="flex items-start gap-3 p-4">
        <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[var(--atmos-highlight)]" />
        <div><div className="text-[12px] font-medium text-[var(--atmos-text-primary)]">Private by design</div><p className="mt-1 text-[11px] leading-relaxed text-[var(--atmos-text-secondary)]">Listening history stays in this Atmos installation. It is not uploaded or shared. You can clear it whenever you want.</p></div>
      </GlassSurface>
    </div>
  );
}

function EmptyState() {
  return <div className="flex min-h-36 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/10 text-center">
    <Sparkles className="h-5 w-5 text-[var(--atmos-text-muted)]" />
    <p className="text-[12px] text-[var(--atmos-text-secondary)]">Your listening story starts here.</p>
    <p className="text-[10px] text-[var(--atmos-text-muted)]">Play music and Atmos will build your history.</p>
  </div>;
}
