import { useEffect, useState } from "react";
import { Disc3, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { formatDurationSeconds } from "@/lib/formatters";
import type { MediaState, WallpaperShowcaseMode } from "@/types/contracts";

interface DesktopShowcaseViewProps {
  mode: Exclude<WallpaperShowcaseMode, "none" | "lyrics">;
  media: MediaState;
  reducedMotion: boolean;
  suspended?: boolean;
}

export function DesktopShowcaseView({
  mode,
  media,
  reducedMotion,
  suspended = false,
}: DesktopShowcaseViewProps) {
  const session = media.activeSession;
  const isPlaying = session?.playbackStatus === "playing" && !suspended;
  const [artworkExpanded, setArtworkExpanded] = useState(false);
  const syncKey = `${session?.sessionId ?? "none"}:${Math.round(media.positionSecs ?? 0)}`;
  const [tickState, setTickState] = useState<{ key: string; added: number }>({
    key: syncKey,
    added: 0,
  });

  useEffect(() => {
    if (!isPlaying || mode !== "vinyl") return;
    const rate = media.playbackRate && media.playbackRate > 0 ? media.playbackRate : 1;
    const id = window.setInterval(() => {
      setTickState((prev) => ({
        key: syncKey,
        added: prev.key === syncKey ? prev.added + rate : rate,
      }));
    }, 1000);
    return () => window.clearInterval(id);
  }, [isPlaying, mode, syncKey, media.playbackRate]);

  const totalSecs = media.durationSecs ?? 0;
  const rawElapsed = (media.positionSecs ?? 0) + (tickState.key === syncKey ? tickState.added : 0);
  const elapsedSecs = totalSecs > 0 ? Math.min(totalSecs, rawElapsed) : rawElapsed;
  const progressPct =
    totalSecs > 0 ? Math.min(100, Math.max(0, (elapsedSecs / totalSecs) * 100)) : 0;
  const remainingSecs = totalSecs > 0 ? Math.max(0, totalSecs - elapsedSecs) : 0;

  useEffect(() => {
    if (!artworkExpanded) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setArtworkExpanded(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [artworkExpanded]);

  return (
    <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
      {mode === "cover-art" && (
        <div
          data-render-target="1920x1080"
          className="absolute inset-0 h-full w-full overflow-hidden bg-[#09090B]"
        >
          {media.artworkDataUrl ? (
            <motion.button
              type="button"
              aria-label="Expand album artwork"
              onClick={() => setArtworkExpanded(true)}
              initial={reducedMotion ? false : { opacity: 0, scale: 1.015 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: reducedMotion ? 0 : 0.55, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-auto absolute inset-0 h-full w-full cursor-zoom-in overflow-hidden"
            >
              <img
                src={media.artworkDataUrl}
                alt={session?.title ?? "Album artwork"}
                draggable={false}
                className="absolute inset-0 h-full w-full object-cover"
              />
            </motion.button>
          ) : (
            <div className="absolute inset-0 flex items-center justify-center text-[var(--atmos-highlight)]">
              <Disc3 className="h-20 w-20 opacity-65" />
            </div>
          )}

          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-black/10" />
          <div className="pointer-events-none absolute bottom-[4vh] left-1/2 z-20 w-[min(78vw,900px)] -translate-x-1/2 text-center">
            <div className="truncate text-[clamp(18px,2vw,30px)] font-semibold tracking-tight text-white drop-shadow-[0_6px_24px_rgba(0,0,0,0.85)]">
              {session?.title ?? "No active media"}
            </div>
            {session?.artist && (
              <div className="mt-1 truncate text-[clamp(12px,1.05vw,16px)] font-medium text-white/80 drop-shadow-lg">
                {session.artist}
              </div>
            )}
          </div>
        </div>
      )}

      {mode === "vinyl" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center px-10 text-center">
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="relative flex items-center justify-center"
          >
            {/* Album Sleeve */}
            <button type="button" aria-label="Expand album artwork" onClick={() => setArtworkExpanded(true)} className="pointer-events-auto relative z-10 h-[240px] w-[240px] cursor-zoom-in overflow-hidden rounded-2xl border border-white/20 bg-[#121216] text-left shadow-[0_28px_64px_rgba(0,0,0,0.7)]">
              {media.artworkDataUrl ? (
                <img
                  src={media.artworkDataUrl}
                  alt={session?.title ?? "Album sleeve"}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-[var(--atmos-highlight)]">
                  <Disc3 className="h-14 w-14 opacity-60" />
                </div>
              )}
            </button>

            {/* Spinning Vinyl Record emerging to the right */}
            <button
              type="button"
              aria-label="Expand album artwork"
              onClick={() => setArtworkExpanded(true)}
              style={{
                animationPlayState: isPlaying && !reducedMotion ? "running" : "paused",
              }}
              className={`atmos-vinyl-disc relative -ml-24 flex h-[228px] w-[228px] items-center justify-center rounded-full border border-white/15 shadow-[0_20px_50px_rgba(0,0,0,0.75)] ${
                reducedMotion ? "" : "atmos-vinyl-spin"
              }`}
            >
              <div className="relative flex h-[92px] w-[92px] items-center justify-center overflow-hidden rounded-full border-2 border-black/80 bg-[#18181f]">
                {media.artworkDataUrl ? (
                  <img src={media.artworkDataUrl} alt="" className="h-full w-full object-cover" />
                ) : (
                  <div className="h-full w-full bg-[radial-gradient(circle,var(--atmos-accent),#121216)]" />
                )}
                <span className="absolute h-3.5 w-3.5 rounded-full border border-white/25 bg-[#09090B]" />
              </div>
            </button>
          </motion.div>

          <div className="mt-7 w-full max-w-md">
            <div className="truncate text-[26px] font-semibold tracking-tight text-white drop-shadow-[0_6px_22px_rgba(0,0,0,0.65)]">
              {session?.title ?? "No active media"}
            </div>
            {session?.artist && (
              <div className="mt-1 truncate text-[15px] font-medium text-white/65">
                {session.artist}
              </div>
            )}

            {/* Apple Music-style live timestamp & progress bar */}
            {session && totalSecs > 0 && (
              <div className="mx-auto mt-5 w-full max-w-[340px] space-y-1.5">
                <div className="h-[3px] w-full overflow-hidden rounded-full bg-white/18">
                  <div
                    style={{ width: `${progressPct}%` }}
                    className="h-full rounded-full bg-white/90 transition-[width] duration-300"
                  />
                </div>
                <div className="flex items-center justify-between font-mono text-[11px] font-medium tabular-nums text-white/60">
                  <span>{formatDurationSeconds(elapsedSecs)}</span>
                  <span>-{formatDurationSeconds(remainingSecs)}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <AnimatePresence>
        {artworkExpanded && media.artworkDataUrl && (
          <motion.button
            type="button"
            aria-label="Close expanded artwork"
            onClick={() => setArtworkExpanded(false)}
            initial={reducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reducedMotion ? undefined : { opacity: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.28 }}
            className="pointer-events-auto absolute inset-0 z-[80] flex cursor-zoom-out items-center justify-center overflow-hidden bg-[#050509]/80 p-[5vw] text-left backdrop-blur-2xl"
          >
            <img src={media.artworkDataUrl} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-cover" />
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(18,20,34,0.16),rgba(2,3,8,0.82))]" />
            <motion.img
              src={media.artworkDataUrl}
              alt={session?.title ?? "Expanded album artwork"}
              draggable={false}
              initial={reducedMotion ? false : { opacity: 0, scale: 0.94, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: reducedMotion ? 0 : 0.42, ease: [0.22, 1, 0.36, 1] }}
              className="absolute inset-0 h-full w-full object-cover"
            />
            <span className="absolute right-7 top-7 z-20 flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white/90 shadow-xl backdrop-blur-xl">
              <X className="h-4 w-4" />
            </span>
            <span className="absolute bottom-7 left-1/2 z-20 -translate-x-1/2 rounded-full border border-white/15 bg-black/25 px-4 py-2 text-xs text-white/75 backdrop-blur-xl">
              {session?.title ?? "Now Playing"}{session?.artist ? ` · ${session.artist}` : ""}
            </span>
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
