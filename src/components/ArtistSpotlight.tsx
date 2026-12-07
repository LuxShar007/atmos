import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  fetchVerifiedArtistSpotlight,
  type ArtistSpotlightInfo,
} from "@/lib/artistSpotlightCache";
import { resolveSpotlightTypography } from "@/lib/artistTypography";
import type { MediaSessionInfo, QualityProfile } from "@/types/contracts";

interface ArtistSpotlightProps {
  session: MediaSessionInfo | null;
  artworkDataUrl: string | null;
  extractedPalette?: string[] | null;
  fallbackAccent?: string;
  enabled?: boolean;
  durationSecs?: number;
  allowOnlineLookup?: boolean;
  reducedMotion?: boolean;
  qualityProfile?: QualityProfile;
  suspended?: boolean;
  replayNonce?: number;
}

type SpotlightPhase = "idle" | "artist" | "now-playing";

/**
 * Clean, transparent, Apple/macOS-minimal floating Artist Spotlight sequence.
 * Triggers once per genuinely new track (not on pause/resume, seek, or setting changes)
 * and transitions smoothly from Artist Introduction -> Now Playing -> Lyrics/Cover.
 */
export function ArtistSpotlight({
  session,
  artworkDataUrl,
  extractedPalette,
  fallbackAccent = "#A56BFF",
  enabled = true,
  durationSecs = 5.5,
  allowOnlineLookup = true,
  reducedMotion = false,
  qualityProfile = "balanced",
  suspended = false,
  replayNonce = 0,
}: ArtistSpotlightProps) {
  const [phase, setPhase] = useState<SpotlightPhase>("idle");
  const [artistInfo, setArtistInfo] = useState<ArtistSpotlightInfo | null>(null);
  const lastTrackKeyRef = useRef<string>("");
  const lastReplayNonceRef = useRef<number>(replayNonce);

  const trackKey = session
    ? `${session.title.trim()}::${session.artist.trim()}`
    : "";

  useEffect(() => {
    if (!enabled || suspended || !session || !trackKey) {
      const id = window.setTimeout(() => setPhase("idle"), 0);
      return () => window.clearTimeout(id);
    }

    const isReplay = replayNonce !== lastReplayNonceRef.current;
    const isNewTrack = trackKey !== lastTrackKeyRef.current;
    if (!isNewTrack && !isReplay) {
      return;
    }

    lastTrackKeyRef.current = trackKey;
    lastReplayNonceRef.current = replayNonce;

    const controller = new AbortController();
    const totalMs = Math.max(3000, Math.min(10000, durationSecs * 1000));
    const switchMs = Math.round(totalMs * 0.58);

    const startTimer = window.setTimeout(() => {
      setArtistInfo(null);
      setPhase("artist");
    }, 0);

    void fetchVerifiedArtistSpotlight(session.artist, {
      allowOnlineLookup,
      signal: controller.signal,
    }).then((info) => {
      if (!controller.signal.aborted) {
        setArtistInfo(info);
      }
    });

    const nowPlayingTimer = window.setTimeout(() => {
      setPhase("now-playing");
    }, switchMs);

    const doneTimer = window.setTimeout(() => {
      setPhase("idle");
    }, totalMs);

    return () => {
      controller.abort();
      window.clearTimeout(startTimer);
      window.clearTimeout(nowPlayingTimer);
      window.clearTimeout(doneTimer);
    };
  }, [trackKey, replayNonce, enabled, suspended, durationSecs, allowOnlineLookup, session]);

  const typography = useMemo(
    () =>
      resolveSpotlightTypography({
        genreOrIdentity: artistInfo?.genreOrIdentity ?? null,
        extractedPalette,
        fallbackAccent,
      }),
    [artistInfo?.genreOrIdentity, extractedPalette, fallbackAccent],
  );

  const isMinimalMotion = reducedMotion || qualityProfile === "power-saver";
  const portrait = artistInfo?.portraitUrl || artworkDataUrl;
  const conciseBio = artistInfo?.summary || artistInfo?.genreOrIdentity || null;

  return (
    <AnimatePresence mode="wait">
      {phase !== "idle" && session && (
        <motion.div
          key={`${trackKey}-${phase}`}
          aria-live="polite"
          initial={isMinimalMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={isMinimalMotion ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.99 }}
          transition={{ duration: isMinimalMotion ? 0 : 0.48, ease: [0.22, 1, 0.36, 1] }}
          className="pointer-events-none fixed inset-x-0 top-[14vh] z-40 flex flex-col items-center px-6 text-center select-none"
        >
          {phase === "artist" ? (
            <div className="flex max-w-2xl flex-col items-center gap-3">
              {portrait && (
                <img
                  src={portrait}
                  alt={session.artist}
                  className="h-16 w-16 rounded-full object-cover shadow-[0_14px_40px_rgba(0,0,0,0.65)]"
                />
              )}
              <div
                style={{ color: typography.accentColor }}
                className="text-[11px] font-medium tracking-[0.28em] uppercase opacity-90"
              >
                Artist Spotlight
              </div>
              <h2
                style={{
                  fontFamily: typography.fontFamily,
                  fontWeight: typography.fontWeight,
                  letterSpacing: typography.letterSpacing,
                }}
                className="text-[clamp(30px,3.8vw,50px)] leading-[1.06] text-white drop-shadow-[0_6px_28px_rgba(0,0,0,0.8)]"
              >
                {session.artist}
              </h2>
              {conciseBio && (
                <p className="max-w-xl text-[13px] leading-relaxed font-normal text-white/75 drop-shadow-[0_2px_12px_rgba(0,0,0,0.85)]">
                  {conciseBio}
                </p>
              )}
            </div>
          ) : (
            <div className="flex max-w-2xl flex-col items-center gap-2">
              {artworkDataUrl && (
                <img
                  src={artworkDataUrl}
                  alt={session.title}
                  className="h-14 w-14 rounded-2xl object-cover shadow-[0_14px_40px_rgba(0,0,0,0.65)]"
                />
              )}
              <div
                style={{ color: typography.accentColor }}
                className="text-[11px] font-medium tracking-[0.26em] uppercase opacity-90"
              >
                Now Playing
              </div>
              <div
                style={{
                  fontFamily: typography.fontFamily,
                  fontWeight: typography.fontWeight,
                  letterSpacing: typography.letterSpacing,
                }}
                className="text-[clamp(24px,3vw,40px)] leading-[1.1] text-white drop-shadow-[0_6px_28px_rgba(0,0,0,0.8)]"
              >
                {session.title}
              </div>
              <div className="text-[14px] font-medium text-white/75 drop-shadow-[0_2px_12px_rgba(0,0,0,0.85)]">
                {[session.artist, session.album].filter(Boolean).join(" · ")}
              </div>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
