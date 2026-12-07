import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  fetchVerifiedArtistSpotlight,
  readArtistSpotlightSide,
  type ArtistSpotlightInfo,
  type ArtistSpotlightSide,
} from "@/lib/artistSpotlightCache";
import { resolveSpotlightTypography } from "@/lib/artistTypography";
import { formatFriendlyAppName } from "@/lib/formatters";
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
  side?: ArtistSpotlightSide;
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
  side: sideProp,
}: ArtistSpotlightProps) {
  const [phase, setPhase] = useState<SpotlightPhase>("idle");
  const [artistInfo, setArtistInfo] = useState<ArtistSpotlightInfo | null>(null);
  const [storedSide, setStoredSide] = useState<ArtistSpotlightSide>(() =>
    readArtistSpotlightSide(),
  );
  const lastTrackKeyRef = useRef<string>("");
  const lastReplayNonceRef = useRef<number>(replayNonce);
  const sessionRef = useRef(session);
  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  useEffect(() => {
    const onStorage = () => setStoredSide(readArtistSpotlightSide());
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const resolvedSide = sideProp ?? storedSide;

  const trackKey = session
    ? `${session.title.trim()}::${session.artist.trim()}`
    : "";

  useEffect(() => {
    const currentSession = sessionRef.current;
    if (!enabled || suspended || !currentSession || !trackKey) {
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
    // Enforce hard 6-second maximum duration
    const totalMs = Math.max(2500, Math.min(6000, durationSecs * 1000));
    const switchMs = Math.round(totalMs * 0.58);

    const startTimer = window.setTimeout(() => {
      setArtistInfo(null);
      setPhase("artist");
    }, 0);

    void fetchVerifiedArtistSpotlight(currentSession.artist, {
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
  }, [trackKey, replayNonce, enabled, suspended, durationSecs, allowOnlineLookup]);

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
  const sessionFallbackInfo = session
    ? [
        session.album ? `From ${session.album}` : `Track: ${session.title}`,
        formatFriendlyAppName(session.appId),
      ]
        .filter(Boolean)
        .join(" · ")
    : null;
  const conciseBio = artistInfo?.summary || artistInfo?.genreOrIdentity || sessionFallbackInfo;
  const isRight = resolvedSide === "right";

  return (
    <AnimatePresence mode="wait">
      {phase !== "idle" && session && (
        <motion.div
          key={`${trackKey}-${phase}`}
          aria-live="polite"
          initial={
            isMinimalMotion
              ? { opacity: 0 }
              : { opacity: 0, x: isRight ? 18 : -18, scale: 0.985 }
          }
          animate={{ opacity: 1, x: 0, scale: 1 }}
          exit={
            isMinimalMotion
              ? { opacity: 0 }
              : { opacity: 0, x: isRight ? 12 : -12, scale: 0.99 }
          }
          transition={{ duration: isMinimalMotion ? 0 : 0.44, ease: [0.22, 1, 0.36, 1] }}
          className={`pointer-events-none fixed top-10 z-40 flex max-w-md flex-col select-none ${
            isRight ? "right-10 items-end text-right" : "left-10 items-start text-left"
          }`}
        >
          {phase === "artist" ? (
            <div className={`flex flex-col gap-2.5 ${isRight ? "items-end" : "items-start"}`}>
              {portrait && (
                <img
                  src={portrait}
                  alt={session.artist}
                  className="h-14 w-14 rounded-full object-cover shadow-[0_14px_40px_rgba(0,0,0,0.65)]"
                />
              )}
              <div
                style={{ color: typography.accentColor }}
                className="text-[11px] font-medium tracking-[0.26em] uppercase opacity-90"
              >
                Artist Spotlight
              </div>
              <h2
                style={{
                  fontFamily: typography.fontFamily,
                  fontWeight: typography.fontWeight,
                  letterSpacing: typography.letterSpacing,
                }}
                className="text-[clamp(26px,3vw,42px)] leading-[1.06] text-white drop-shadow-[0_6px_28px_rgba(0,0,0,0.85)]"
              >
                {session.artist}
              </h2>
              {conciseBio && (
                <p className="max-w-sm text-[13px] leading-relaxed font-normal text-white/85 drop-shadow-[0_2px_14px_rgba(0,0,0,0.9)]">
                  {conciseBio}
                </p>
              )}
              {artistInfo?.highlightNote && (
                <div className="max-w-sm text-[11px] leading-snug font-medium tracking-wide text-[#D8CEFF]/90 drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)]">
                  {artistInfo.highlightNote}
                </div>
              )}
            </div>
          ) : (
            <div className={`flex flex-col gap-2 ${isRight ? "items-end" : "items-start"}`}>
              {artworkDataUrl && (
                <img
                  src={artworkDataUrl}
                  alt={session.title}
                  className="h-12 w-12 rounded-2xl object-cover shadow-[0_14px_40px_rgba(0,0,0,0.65)]"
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
                className="text-[clamp(22px,2.5vw,34px)] leading-[1.1] text-white drop-shadow-[0_6px_28px_rgba(0,0,0,0.85)]"
              >
                {session.title}
              </div>
              <div className="text-[13px] font-medium text-white/80 drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)]">
                {[session.artist, session.album].filter(Boolean).join(" · ")}
              </div>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
