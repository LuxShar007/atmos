import { Disc3 } from "lucide-react";
import { motion } from "motion/react";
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

  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center px-10 text-center">
      {mode === "cover-art" && (
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, scale: 0.94, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: reducedMotion ? 0 : 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col items-center"
        >
          <div className="relative flex h-[280px] w-[280px] items-center justify-center rounded-3xl border border-white/20 bg-white/[0.04] p-2.5 shadow-[0_32px_72px_rgba(0,0,0,0.65)] backdrop-blur-2xl">
            {media.artworkDataUrl ? (
              <img
                src={media.artworkDataUrl}
                alt={session?.title ?? "Album artwork"}
                className="h-full w-full rounded-2xl object-cover shadow-xl"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center rounded-2xl bg-white/[0.04] text-[var(--atmos-highlight)]">
                <Disc3 className="h-16 w-16 opacity-65" />
              </div>
            )}
          </div>
        </motion.div>
      )}

      {mode === "vinyl" && (
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, scale: 0.94, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: reducedMotion ? 0 : 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="relative flex items-center justify-center"
        >
          {/* Album Sleeve */}
          <div className="relative z-10 h-[240px] w-[240px] overflow-hidden rounded-2xl border border-white/20 bg-[#121216] shadow-[0_28px_64px_rgba(0,0,0,0.7)]">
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
          </div>

          {/* Spinning Vinyl Record emerging to the right */}
          <div
            style={{
              animationPlayState: isPlaying && !reducedMotion ? "running" : "paused",
            }}
            className={`atmos-vinyl-disc relative -ml-24 flex h-[228px] w-[228px] items-center justify-center rounded-full border border-white/15 shadow-[0_20px_50px_rgba(0,0,0,0.75)] ${
              reducedMotion ? "" : "atmos-vinyl-spin"
            }`}
          >
            {/* Center Label Artwork */}
            <div className="relative flex h-[92px] w-[92px] items-center justify-center overflow-hidden rounded-full border-2 border-black/80 bg-[#18181f]">
              {media.artworkDataUrl ? (
                <img
                  src={media.artworkDataUrl}
                  alt=""
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="h-full w-full bg-[radial-gradient(circle,var(--atmos-accent),#121216)]" />
              )}
              {/* Spindle Center Hole */}
              <span className="absolute h-3.5 w-3.5 rounded-full border border-white/25 bg-[#09090B]" />
            </div>
          </div>
        </motion.div>
      )}

      {/* Track Title & Artist */}
      <div className="mt-7 max-w-xl">
        <div className="truncate text-[26px] font-semibold tracking-tight text-white drop-shadow-[0_6px_22px_rgba(0,0,0,0.65)]">
          {session?.title ?? "No active media"}
        </div>
        {session?.artist && (
          <div className="mt-1 truncate text-[15px] font-medium text-white/65">
            {session.artist}
          </div>
        )}
      </div>
    </div>
  );
}
