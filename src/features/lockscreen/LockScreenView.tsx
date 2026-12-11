import { useEffect, useState, type CSSProperties } from "react";
import { Disc3, LockOpen, Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { motion } from "motion/react";
import { LyricsStage } from "@/features/lyrics/LyricsStage";
import { SceneCanvas } from "@/features/scenes/SceneCanvas";
import { getSceneDescriptor } from "@/features/scenes/sceneCatalog";
import { useAtmosApp } from "@/hooks/useAtmosApp";
import { useWindowSuspended } from "@/hooks/useHardwareCapabilities";
import { useLyricsEngine } from "@/hooks/useLyricsEngine";

function hexToRgbChannels(hex: string): string {
  const normalized = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) return "124, 92, 255";
  const value = Number.parseInt(normalized, 16);
  return `${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}`;
}

export function LockScreenView() {
  const { snapshot, controlMedia, toggleLockscreen } = useAtmosApp();
  const windowSuspended = useWindowSuspended();
  const [now, setNow] = useState<Date>(() => new Date());

  const media = snapshot?.media ?? {
    availability: "no_session" as const,
    statusMessage: null,
    activeSession: null,
    sessions: [],
    artworkDataUrl: null,
    positionSecs: null,
    durationSecs: null,
    capabilities: {
      canPlay: false,
      canPause: false,
      canNext: false,
      canPrevious: false,
    },
  };
  const session = media.activeSession;

  const { parsed, clockAnchor, getPlaybackMs } = useLyricsEngine(media);

  useEffect(() => {
    document.body.classList.remove("atmos-companion-body");
    document.body.classList.add("atmos-main-body");
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        void toggleLockscreen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggleLockscreen]);

  if (!snapshot) {
    return null;
  }

  const { settings, scene, pulse, themes } = snapshot;
  const activeTheme =
    themes.find((t) => t.theme.id === settings.activeThemeId)?.theme ?? themes[0]?.theme;
  const isPlaying = session?.playbackStatus === "playing";
  const timeText = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const dateText = now.toLocaleDateString([], {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
  const lockAccent =
    scene.albumArtTint && scene.extractedPalette?.[0]
      ? scene.extractedPalette[0]
      : activeTheme?.colors.accent ?? "#7C5CFF";
  const lockHighlight =
    scene.albumArtTint && scene.extractedPalette?.[1]
      ? scene.extractedPalette[1]
      : activeTheme?.colors.highlight ?? "#B8A9FF";
  const lockAccentStyle = {
    "--atmos-accent": lockAccent,
    "--atmos-highlight": lockHighlight,
    "--atmos-accent-rgb": hexToRgbChannels(lockAccent),
    "--atmos-highlight-rgb": hexToRgbChannels(lockHighlight),
  } as CSSProperties;

  return (
    <div style={lockAccentStyle} className="relative flex h-screen w-screen flex-col justify-between overflow-hidden bg-[#09090B] select-none">
      {/* Fullscreen GPU Scene Backdrop */}
      <div className="pointer-events-none absolute inset-0">
        <SceneCanvas
          sceneId={scene.activeSceneId}
          intensity={scene.intensity}
          speed={scene.speed ?? 1.0}
          qualityProfile={settings.qualityProfile}
          reducedMotion={settings.reducedMotion}
          accentHex={getSceneDescriptor(scene.activeSceneId).palette[1]}
          highlightHex={getSceneDescriptor(scene.activeSceneId).palette[2]}
          paletteOverride={scene.albumArtTint ? scene.extractedPalette : null}
          pulseActive={pulse.status === "active"}
          suspended={windowSuspended}
        />
      </div>

      {/* Subtle Album Art Mist */}
      {media.artworkDataUrl && scene.albumArtTint && (
        <img
          src={media.artworkDataUrl}
          alt=""
          className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-20 blur-3xl transition-opacity duration-1000"
        />
      )}

      {/* Lock Screen Clock */}
      <motion.header
        initial={settings.reducedMotion ? false : { opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: settings.reducedMotion ? 0 : 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 flex flex-col items-center pt-12 text-center"
      >
        <div className="text-[14px] font-medium tracking-wide text-white/75">{dateText}</div>
        <div className="mt-1 text-[76px] leading-none font-light tracking-[-0.04em] text-white tabular-nums drop-shadow-[0_6px_28px_rgba(0,0,0,0.45)]">
          {timeText}
        </div>
      </motion.header>

      {/* Live Animated Lyrics Center Stage */}
      <main className="relative z-10 flex min-h-0 flex-1 items-center justify-center px-10">
        {parsed ? (
          <div className="h-full w-full max-w-4xl">
            <LyricsStage
              accentHex={
                scene.albumArtTint && scene.extractedPalette?.[0]
                  ? scene.extractedPalette[0]
                  : settings.lyricsAccentColor
              }
              parsed={parsed}
              motionPreset={settings.lyricsMotionPreset ?? "fluid-focus"}
              clockAnchor={clockAnchor}
              getPlaybackMs={getPlaybackMs}
              blurDepth={true}
              wordSweep={true}
              beatReactive={true}
              motionIntensity={1.0}
              starNodeSpacing={settings.lyricsStarNodeSpacing ?? 1.0}
              scaleMultiplier={settings.lyricsScale ?? 1.0}
              posX={settings.lyricsPosX ?? 50}
              posY={settings.lyricsPosY ?? 50}
              sizeScale="stage"
              alignment={settings.lyricsAlignment ?? "center"}
              reducedMotion={settings.reducedMotion}
              suspended={windowSuspended}
              fullscreen={true}
              desktopOneByOne={true}
            />
          </div>
        ) : null}
      </main>

      {/* Bottom Now Playing + Unlock Bar */}
      <motion.footer
        initial={settings.reducedMotion ? false : { opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: settings.reducedMotion ? 0 : 0.42, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-20 flex items-center justify-center px-6 pb-8"
      >
        <div className="atmos-glass flex items-center gap-4 rounded-2xl px-4 py-3 shadow-2xl">
          {session ? (
            <>
              {media.artworkDataUrl ? (
                <img
                  src={media.artworkDataUrl}
                  alt={session.title}
                  className="h-11 w-11 rounded-xl object-cover"
                />
              ) : (
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/[0.06] text-[var(--atmos-highlight)]">
                  <Disc3 className="h-5 w-5" />
                </div>
              )}
              <div className="max-w-[220px] min-w-[120px]">
                <div className="truncate text-[13px] font-semibold text-white">{session.title}</div>
                <div className="truncate text-[11px] text-white/65">{session.artist}</div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Previous track"
                  onClick={() => void controlMedia("previous")}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white/[0.06] text-white/85 transition-colors hover:bg-white/[0.14]"
                >
                  <SkipBack className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label={isPlaying ? "Pause" : "Play"}
                  onClick={() => void controlMedia(isPlaying ? "pause" : "play")}
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white text-black transition-transform hover:scale-105"
                >
                  {isPlaying ? (
                    <Pause className="h-4 w-4 fill-current" />
                  ) : (
                    <Play className="h-4 w-4 translate-x-0.5 fill-current" />
                  )}
                </button>
                <button
                  type="button"
                  aria-label="Next track"
                  onClick={() => void controlMedia("next")}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white/[0.06] text-white/85 transition-colors hover:bg-white/[0.14]"
                >
                  <SkipForward className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="h-6 w-px bg-white/15" />
            </>
          ) : null}

          <button
            type="button"
            onClick={() => void toggleLockscreen(false)}
            className="flex cursor-pointer items-center gap-2 rounded-xl border border-white/15 bg-white/[0.08] px-3.5 py-2 text-[12px] font-medium text-white transition-colors hover:bg-white/[0.16]"
          >
            <LockOpen className="h-3.5 w-3.5 text-[var(--atmos-highlight)]" />
            Unlock
          </button>
        </div>
      </motion.footer>
    </div>
  );
}
