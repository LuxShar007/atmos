import { useEffect, useRef, useState } from "react";
import { Disc3 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { LyricsStage } from "@/features/lyrics/LyricsStage";
import { SceneCanvas } from "@/features/scenes/SceneCanvas";
import { CoverArtWallpaperEffect } from "@/features/wallpaper/CoverArtWallpaperEffect";
import { DesktopShowcaseView } from "@/features/wallpaper/DesktopShowcaseView";
import { ScreenEdgeLight } from "@/features/wallpaper/ScreenEdgeLight";
import { WidgetRenderer } from "@/features/widgets/WidgetRenderer";
import { useAtmosApp } from "@/hooks/useAtmosApp";
import { useWindowSuspended } from "@/hooks/useHardwareCapabilities";
import { useLyricsEngine } from "@/hooks/useLyricsEngine";
import { formatFriendlyAppName } from "@/lib/formatters";
import { getSleepTimerState, subscribeSleepTimer, type SleepTimerState } from "@/lib/sleepTimerStore";

export function WallpaperView() {
  const { snapshot, setScene, controlMedia, saveWidget, updateSettings } = useAtmosApp();
  const windowSuspended = useWindowSuspended();
  const media = snapshot?.media;
  const session = media?.activeSession;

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
  const showLyricsStage = effectiveShowcase === "lyrics" && parsed !== null;
  const visibleWidgets = widgets.filter(
    (w) => w.visible && !(showLyricsStage && w.kind === "lyrics-sync"),
  );

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#09090B] select-none">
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

      {/* GPU Cover Art Background Modes (Fitted, Moving, Animated Canvas, Impasto Oil Paint, Crumpled) */}
      {settings.wallpaperCoverStyle && settings.wallpaperCoverStyle !== "none" ? (
        <CoverArtWallpaperEffect
          artworkDataUrl={snapshot.media.artworkDataUrl}
          styleMode={settings.wallpaperCoverStyle}
          reducedMotion={settings.reducedMotion}
          suspended={suspended}
        />
      ) : (
        snapshot.media.artworkDataUrl &&
        scene.albumArtTint && (
          <img
            src={snapshot.media.artworkDataUrl}
            alt=""
            className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-15 blur-3xl transition-opacity duration-1000"
          />
        )
      )}

      {/* Animated Desktop Widgets Overlay */}
      {settings.wallpaperShowWidgets && (
        <div
          className={`absolute inset-0 p-8 ${
            settings.wallpaperEditMode ? "pointer-events-auto" : "pointer-events-none"
          }`}
        >
          {settings.wallpaperEditMode && (
            <div className="atmos-glass fixed top-5 left-6 z-40 flex flex-wrap items-center gap-3 rounded-xl px-3.5 py-2 text-[12px] text-white">
              <span>Drag widgets & lyrics to arrange</span>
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
                    ? "cursor-grab active:cursor-grabbing rounded-2xl ring-2 ring-[var(--atmos-accent)]"
                    : undefined
                }
              >
                <WidgetRenderer
                  widget={widget}
                  media={snapshot.media}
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
          className="pointer-events-none absolute inset-0 z-10"
        >
          <LyricsStage
            parsed={parsed}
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
          {settings.wallpaperEditMode && (
            <div
              onPointerDown={(e) => {
                const startX = e.clientX;
                const startY = e.clientY;
                const origX = settings.lyricsPosX ?? 50;
                const origY = settings.lyricsPosY ?? 50;
                const handle = e.currentTarget;
                const onMove = (mv: PointerEvent) => {
                  const nx = Math.max(8, Math.min(92, origX + ((mv.clientX - startX) / window.innerWidth) * 100));
                  const ny = Math.max(12, Math.min(88, origY + ((mv.clientY - startY) / window.innerHeight) * 100));
                  handle.style.left = `${nx}%`;
                  handle.style.top = `${ny}%`;
                };
                const onUp = (up: PointerEvent) => {
                  window.removeEventListener("pointermove", onMove);
                  window.removeEventListener("pointerup", onUp);
                  const nx = Math.round(Math.max(8, Math.min(92, origX + ((up.clientX - startX) / window.innerWidth) * 100)));
                  const ny = Math.round(Math.max(12, Math.min(88, origY + ((up.clientY - startY) / window.innerHeight) * 100)));
                  void updateSettings({ lyricsPosX: nx, lyricsPosY: ny });
                };
                window.addEventListener("pointermove", onMove);
                window.addEventListener("pointerup", onUp);
              }}
              style={{
                left: `${Math.max(8, Math.min(92, settings.lyricsPosX ?? 50))}%`,
                top: `${Math.max(12, Math.min(88, settings.lyricsPosY ?? 50))}%`,
                transform: "translate(-50%, -50%)",
              }}
              className="pointer-events-auto fixed z-30 cursor-grab rounded-xl border border-dashed border-[var(--atmos-accent)] bg-black/45 px-3 py-1.5 text-[11px] font-medium text-white shadow-lg backdrop-blur-md active:cursor-grabbing"
            >
              Drag Lyrics ({Math.round(settings.lyricsPosX ?? 50)}%, {Math.round(settings.lyricsPosY ?? 50)}%)
            </div>
          )}
        </motion.div>
      )}

      {/* Cover Art or Spinning Vinyl Desktop Showcase */}
      {(effectiveShowcase === "cover-art" || effectiveShowcase === "vinyl") && (
        <DesktopShowcaseView
          mode={effectiveShowcase}
          media={snapshot.media}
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
            {snapshot.media.artworkDataUrl ? (
              <img
                src={snapshot.media.artworkDataUrl}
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
