import { useEffect, useRef, useState } from "react";
import { Disc3 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { LyricsStage } from "@/features/lyrics/LyricsStage";
import { SceneCanvas } from "@/features/scenes/SceneCanvas";
import { CoverArtWallpaperEffect } from "@/features/wallpaper/CoverArtWallpaperEffect";
import { DesktopShowcaseView } from "@/features/wallpaper/DesktopShowcaseView";
import { WallpaperVideoBackground } from "@/features/wallpaper/WallpaperVideoBackground";
import { AtmosLivingClock } from "@/features/wallpaper/AtmosLivingClock";
import { AtmosCanvasWallpaper } from "@/features/wallpaper/AtmosCanvasWallpaper";
import { ScreenEdgeLight } from "@/features/wallpaper/ScreenEdgeLight";
import { WidgetRenderer } from "@/features/widgets/WidgetRenderer";
import { useAtmosApp } from "@/hooks/useAtmosApp";
import { useWindowSuspended } from "@/hooks/useHardwareCapabilities";
import { useLyricsEngine } from "@/hooks/useLyricsEngine";
import { useHighResolutionArtwork } from "@/features/wallpaper/useHighResolutionArtwork";
import { formatFriendlyAppName } from "@/lib/formatters";
import { getSleepTimerState, subscribeSleepTimer, type SleepTimerState } from "@/lib/sleepTimerStore";

export function WallpaperView() {
  const { snapshot, setScene, controlMedia, saveWidget, updateSettings } = useAtmosApp();
  const windowSuspended = useWindowSuspended();
  const media = snapshot?.media;
  const session = media?.activeSession;
  const highResolutionArtwork = useHighResolutionArtwork(media);

  const { parsed, clockAnchor, getPlaybackMs } = useLyricsEngine(
    media ?? {
      availability: "no_session",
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
    },
  );

  // Smooth transient track announcement toast when song changes on desktop
  const [bannerSessionKey, setBannerSessionKey] = useState<string | null>(null);
  const [sleepState, setSleepState] = useState<SleepTimerState>(() => getSleepTimerState());
  const prevTrackRef = useRef<string>("");

  useEffect(() => subscribeSleepTimer(setSleepState), []);

  const currentTrackSig = session ? `${session.title}::${session.artist}` : "";
  useEffect(() => {
    if (!currentTrackSig) return;
    if (prevTrackRef.current && prevTrackRef.current === currentTrackSig) return;
    prevTrackRef.current = currentTrackSig;
    const showId = window.setTimeout(() => setBannerSessionKey(currentTrackSig), 0);
    const hideId = window.setTimeout(() => setBannerSessionKey(null), 4600);
    return () => {
      window.clearTimeout(showId);
      window.clearTimeout(hideId);
    };
  }, [currentTrackSig]);

  useEffect(() => {
    document.body.classList.remove("atmos-companion-body");
    document.body.classList.add("atmos-main-body");
  }, []);

  if (!snapshot) {
    return null;
  }

  const displayMedia = { ...snapshot.media, artworkDataUrl: highResolutionArtwork };
  const { settings, scene, pulse, widgets, themes } = snapshot;
  const activeTheme =
    themes.find((t) => t.theme.id === settings.activeThemeId)?.theme ?? themes[0]?.theme;
  const suspended = windowSuspended || !settings.desktopWallpaperEnabled;
  const effectiveShowcase =
    settings.wallpaperShowcaseMode && settings.wallpaperShowcaseMode !== "none"
      ? settings.wallpaperShowcaseMode
      : settings.wallpaperShowLyrics
        ? "lyrics"
        : "none";
  const videoShowcaseActive = effectiveShowcase === "video";
  const showLyricsStage = (effectiveShowcase === "lyrics" || (videoShowcaseActive && settings.wallpaperShowLyrics)) && parsed !== null;
  const visibleWidgets = widgets.filter(
    (w) => w.visible && !(showLyricsStage && w.kind === "lyrics-sync"),
  );

  return (
    <div data-wallpaper-viewport className="fixed inset-0 h-full w-full overflow-hidden bg-[#09090B] select-none">
      {/* Full-Monitor GPU Shader & Particle Wallpaper */}
      <div className="pointer-events-none absolute inset-0">
        <SceneCanvas
          sceneId={scene.activeSceneId}
          intensity={scene.intensity * (1 - sleepState.fadeProgress * 0.55)}
          speed={scene.speed ?? 1.0}
          qualityProfile={settings.qualityProfile}
          reducedMotion={settings.reducedMotion}
          accentHex={activeTheme?.colors.accent}
          highlightHex={activeTheme?.colors.highlight}
          paletteOverride={scene.albumArtTint ? scene.extractedPalette : null}
          pulseActive={pulse.status === "active"}
          suspended={suspended}
        />
      </div>

      <AnimatePresence initial={false} mode="sync">
        {videoShowcaseActive && (
          <motion.div
            key="video-wallpaper-background"
            initial={settings.reducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={settings.reducedMotion ? undefined : { opacity: 0 }}
            transition={{ duration: settings.reducedMotion ? 0 : 0.62, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-0"
          >
            <WallpaperVideoBackground
              src={settings.wallpaperVideoUrl ?? ""}
              poster={displayMedia.artworkDataUrl}
              startSeconds={settings.wallpaperVideoStartSeconds ?? 0}
              loopSeconds={settings.wallpaperVideoLoopSeconds ?? 10}
              suspended={suspended}
              reducedMotion={settings.reducedMotion}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* GPU Cover Art Background Modes (Fitted, Moving, Animated Canvas, Impasto Oil Paint, Crumpled) */}
      {!videoShowcaseActive && settings.wallpaperCoverStyle && settings.wallpaperCoverStyle !== "none" ? (
        <AnimatePresence initial={false} mode="sync">
          <motion.div
            key={settings.wallpaperCoverStyle}
            initial={settings.reducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={settings.reducedMotion ? undefined : { opacity: 0 }}
            transition={{ duration: settings.reducedMotion ? 0 : 0.72, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none absolute inset-0"
          >
            <CoverArtWallpaperEffect
              artworkDataUrl={displayMedia.artworkDataUrl}
              styleMode={settings.wallpaperCoverStyle}
              reducedMotion={settings.reducedMotion}
              suspended={suspended}
              targetFps={settings.targetFps}
            />
          </motion.div>
        </AnimatePresence>
      ) : (
        !videoShowcaseActive &&
        displayMedia.artworkDataUrl &&
        scene.albumArtTint && (
          <img
            src={displayMedia.artworkDataUrl}
            alt=""
            className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-15 blur-3xl transition-opacity duration-1000"
          />
        )
      )}

      {!videoShowcaseActive && settings.wallpaperCoverStyle === "canvas" && (
        <AtmosCanvasWallpaper
          title={session?.title}
          artist={session?.artist}
          album={session?.album}
          artworkDataUrl={displayMedia.artworkDataUrl}
          reducedMotion={settings.reducedMotion}
          suspended={suspended}
        />
      )}

      {/* Widget layer itself is transparent to input; each widget opts into pointer input. */}
      {settings.wallpaperShowWidgets && (
        <div className="pointer-events-none absolute inset-0 z-20 p-8">
          {settings.wallpaperEditMode && (
            <div className="atmos-glass pointer-events-auto fixed top-5 left-6 z-40 flex flex-wrap items-center gap-3 rounded-xl px-3.5 py-2 text-[12px] text-white">
              <span>Drag widgets or lyric text to reposition</span>
              {showLyricsStage && (
                <div className="flex items-center gap-1.5 border-l border-white/15 pl-3">
                  <span className="text-[11px] text-white/70">Lyrics Size</span>
                  <button
                    type="button"
                    aria-label="Decrease lyrics size"
                    onClick={() =>
                      void updateSettings({
                        lyricsScale: Math.max(0.6, Number(((settings.lyricsScale ?? 1.0) - 0.1).toFixed(2))),
                      })
                    }
                    className="cursor-pointer rounded bg-white/10 px-2 py-0.5 text-[11px] font-semibold hover:bg-white/20"
                  >
                    -
                  </button>
                  <span className="w-10 text-center font-mono text-[11px] tabular-nums">
                    {Math.round((settings.lyricsScale ?? 1.0) * 100)}%
                  </span>
                  <button
                    type="button"
                    aria-label="Increase lyrics size"
                    onClick={() =>
                      void updateSettings({
                        lyricsScale: Math.min(2.4, Number(((settings.lyricsScale ?? 1.0) + 0.1).toFixed(2))),
                      })
                    }
                    className="cursor-pointer rounded bg-white/10 px-2 py-0.5 text-[11px] font-semibold hover:bg-white/20"
                  >
                    +
                  </button>
                </div>
              )}
              <button
                type="button"
                onClick={() => void updateSettings({ wallpaperEditMode: false })}
                className="cursor-pointer rounded-lg bg-white/15 px-2.5 py-1 text-[11px] font-medium hover:bg-white/25"
              >
                Done
              </button>
            </div>
          )}
          <AnimatePresence>
            {visibleWidgets.map((widget, idx) => (
              <motion.div
                key={widget.id}
                layout={!settings.reducedMotion}
                initial={settings.reducedMotion ? false : { opacity: 0, scale: 0.94, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={settings.reducedMotion ? undefined : { opacity: 0, scale: 0.92, y: 8 }}
                transition={{
                  duration: settings.reducedMotion ? 0 : 0.42,
                  delay: settings.reducedMotion ? 0 : idx * 0.04,
                  ease: [0.22, 1, 0.36, 1],
                }}
                onPointerDown={(e) => {
                  if (!settings.wallpaperEditMode) return;
                  if ((e.target as HTMLElement).closest("button")) return;
                  const startX = e.clientX;
                  const startY = e.clientY;
                  const origX = widget.x;
                  const origY = widget.y;
                  const el = e.currentTarget;
                  const onMove = (mv: PointerEvent) => {
                    const dx = ((mv.clientX - startX) / window.innerWidth) * 680;
                    const dy = ((mv.clientY - startY) / window.innerHeight) * 480;
                    el.style.left = `${Math.max(2, Math.min(72, ((origX + dx) / 680) * 100))}%`;
                    el.style.top = `${Math.max(2, Math.min(78, ((origY + dy) / 480) * 100))}%`;
                  };
                  const onUp = (up: PointerEvent) => {
                    window.removeEventListener("pointermove", onMove);
                    window.removeEventListener("pointerup", onUp);
                    const dx = ((up.clientX - startX) / window.innerWidth) * 680;
                    const dy = ((up.clientY - startY) / window.innerHeight) * 480;
                    void saveWidget({
                      ...widget,
                      x: Math.round(Math.max(12, Math.min(520, origX + dx))),
                      y: Math.round(Math.max(12, Math.min(380, origY + dy))),
                    });
                  };
                  window.addEventListener("pointermove", onMove);
                  window.addEventListener("pointerup", onUp);
                }}
                style={{
                  position: "absolute",
                  left: `${Math.max(2, Math.min(82, (widget.x / 680) * 100))}%`,
                  top: `${Math.max(2, Math.min(82, (widget.y / 480) * 100))}%`,
                  width: `${widget.width}px`,
                  maxWidth: "calc(100vw - 40px)",
                  height: `${widget.height}px`,
                }}
                className={
                  settings.wallpaperEditMode
                    ? "pointer-events-auto cursor-grab active:cursor-grabbing rounded-2xl ring-2 ring-[var(--atmos-accent)]"
                    : "pointer-events-auto"
                }
              >
                <WidgetRenderer
                  widget={widget}
                  media={displayMedia}
                  pulse={pulse}
                  activeSceneId={scene.activeSceneId}
                  onSelectScene={(id) => void setScene(id)}
                  onControlMedia={(action) => void controlMedia(action)}
                  compact
                  suspended={suspended}
                  reducedMotion={settings.reducedMotion}
                  motionPreset={settings.lyricsMotionPreset}
                />
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      {/* Fullscreen Apple Music One-by-One Animated Desktop Lyrics */}
      {showLyricsStage && parsed && (
        <motion.div
          initial={settings.reducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: settings.reducedMotion ? 0 : 0.45 }}
          className={`absolute inset-0 z-10 ${settings.wallpaperEditMode ? "pointer-events-auto cursor-grab" : "pointer-events-none"}`}
          onPointerDown={(e) => {
            if (!settings.wallpaperEditMode) return;
            const target = e.target as HTMLElement;
            if (!target.closest("[data-lyrics-drag-surface='true']")) return;
            if (target.closest("button, a, input, textarea, select")) return;
            e.preventDefault();
            const startX = e.clientX;
            const startY = e.clientY;
            const originalX = settings.lyricsPosX ?? 50;
            const originalY = settings.lyricsPosY ?? 50;
            const layer = e.currentTarget;
            const onMove = (moveEvent: PointerEvent) => {
              layer.style.transform = `translate3d(${moveEvent.clientX - startX}px, ${moveEvent.clientY - startY}px, 0)`;
            };
            const onUp = (upEvent: PointerEvent) => {
              window.removeEventListener("pointermove", onMove);
              window.removeEventListener("pointerup", onUp);
              layer.style.transform = "";
              const nextX = Math.round(Math.max(8, Math.min(92, originalX + ((upEvent.clientX - startX) / window.innerWidth) * 100)));
              const nextY = Math.round(Math.max(12, Math.min(88, originalY + ((upEvent.clientY - startY) / window.innerHeight) * 100)));
              void updateSettings({ lyricsPosX: nextX, lyricsPosY: nextY });
            };
            window.addEventListener("pointermove", onMove);
            window.addEventListener("pointerup", onUp);
          }}
        >
          <LyricsStage
            parsed={parsed}
            artworkDataUrl={displayMedia.artworkDataUrl}
            motionPreset={settings.lyricsMotionPreset}
            clockAnchor={clockAnchor}
            getPlaybackMs={getPlaybackMs}
            blurDepth
            wordSweep
            beatReactive={pulse.status === "active"}
            motionIntensity={scene.intensity}
            starNodeSpacing={settings.lyricsStarNodeSpacing ?? 1.0}
            scaleMultiplier={settings.lyricsScale ?? 1.0}
            posX={settings.lyricsPosX ?? 50}
            posY={settings.lyricsPosY ?? 50}
            sizeScale="stage"
            alignment={settings.lyricsAlignment ?? "center"}
            reducedMotion={settings.reducedMotion}
            suspended={suspended}
            fullscreen
            desktopOneByOne
          />
        </motion.div>
      )}

      {/* Cover Art or Spinning Vinyl Desktop Showcase */}
      {(effectiveShowcase === "cover-art" || effectiveShowcase === "vinyl") && (
        <DesktopShowcaseView
          mode={effectiveShowcase}
          media={displayMedia}
          reducedMotion={settings.reducedMotion}
          suspended={suspended}
        />
      )}

      {effectiveShowcase === "living-clock" && (
        <AtmosLivingClock
          title={session?.title}
          artist={session?.artist}
          album={session?.album}
          artworkDataUrl={displayMedia.artworkDataUrl}
          accentHex={activeTheme?.colors.accent}
          highlightHex={activeTheme?.colors.highlight}
          reducedMotion={settings.reducedMotion}
          suspended={suspended}
        />
      )}

      {/* Perimeter Steady / Beat-Orbit Screen Edge Light */}
      <ScreenEdgeLight
        mode={settings.screenEdgeLight ?? "off"}
        accentHex={
          scene.albumArtTint && scene.extractedPalette?.[0]
            ? scene.extractedPalette[0]
            : activeTheme?.colors.accent
        }
        highlightHex={
          scene.albumArtTint && scene.extractedPalette?.[1]
            ? scene.extractedPalette[1]
            : activeTheme?.colors.highlight
        }
        reducedMotion={settings.reducedMotion}
        suspended={suspended}
      />

      {/* Animated Track-Change Toast */}
      <AnimatePresence>
        {bannerSessionKey && session && (
          <motion.div
            key={bannerSessionKey}
            initial={settings.reducedMotion ? false : { opacity: 0, y: -16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={settings.reducedMotion ? undefined : { opacity: 0, y: -12, scale: 0.96 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="atmos-glass pointer-events-none fixed top-7 right-8 flex max-w-sm items-center gap-3 rounded-2xl px-4 py-3"
          >
            {displayMedia.artworkDataUrl ? (
              <img
                src={displayMedia.artworkDataUrl}
                alt={session.title}
                className="h-11 w-11 shrink-0 rounded-xl border border-white/15 object-cover"
              />
            ) : (
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-[var(--atmos-highlight)]">
                <Disc3 className="h-5 w-5" />
              </div>
            )}
            <div className="min-w-0">
              <div className="truncate text-[13px] font-semibold text-white">{session.title}</div>
              <div className="truncate text-[11px] text-[var(--atmos-text-secondary)]">
                {[session.artist, formatFriendlyAppName(session.appId)].filter(Boolean).join(" · ")}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
