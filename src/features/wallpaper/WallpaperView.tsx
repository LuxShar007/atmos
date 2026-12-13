import { useEffect, useRef, useState, type CSSProperties } from "react";
import { listen } from "@tauri-apps/api/event";
import { Disc3 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { LyricsStage } from "@/features/lyrics/LyricsStage";
import { SceneCanvas } from "@/features/scenes/SceneCanvas";
import { getSceneDescriptor } from "@/features/scenes/sceneCatalog";

import { MotionVideoBackground } from "@/features/wallpaper/MotionVideoBackground";
import { CoverArtWallpaperEffect } from "@/features/wallpaper/CoverArtWallpaperEffect";
import { AsciiCoverArtEffect } from "@/features/wallpaper/AsciiCoverArtEffect";
import { ScreenEdgeLight } from "@/features/wallpaper/ScreenEdgeLight";
import { MotionBlurFilters } from "@/components/MotionBlurFilters";
import { AtmosWallpaperEffects } from "@/features/wallpaper/AtmosWallpaperEffects";
import { ExpandableDesktopWidget } from "@/features/widgets/ExpandableDesktopWidget";
import { ArtistSpotlight } from "@/components/ArtistSpotlight";
import { DesktopControlDock } from "@/components/DesktopControlDock";
import { VolumeHud } from "@/components/VolumeHud";
import {
  getSystemVolume,
  isDesktopRuntime,
  setSystemVolume,
  setWallpaperInteractiveRects,
  type CompanionScreenBounds,
} from "@/services/tauriBridge";
import { readWidgetOverrides } from "@/lib/widgetLayouts";
import { resolveCoverVisualMode } from "@/lib/coverVisualMode";
import { resolveWallpaperShowcaseMode } from "@/lib/wallpaperShowcaseMode";
import {
  isAppleOriginalMotionArtworkEnabled,
  subscribeAppleOriginalMotionArtworkSetting,
} from "@/services/appleMotionArtworkPreference";
import { useAtmosApp } from "@/hooks/useAtmosApp";
import { useWindowSuspended } from "@/hooks/useHardwareCapabilities";
import { useLyricsEngine } from "@/hooks/useLyricsEngine";
import { formatFriendlyAppName } from "@/lib/formatters";
import { getSleepTimerState, subscribeSleepTimer, type SleepTimerState } from "@/lib/sleepTimerStore";

function hexToRgbChannels(hex: string): string {
  const normalized = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) return "124, 92, 255";
  const value = Number.parseInt(normalized, 16);
  return `${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}`;
}

export function WallpaperView() {
  const { snapshot, setScene, controlMedia, saveWidget, updateSettings, toggleLockscreen } =
    useAtmosApp();
  const [systemMuted, setSystemMuted] = useState(false);
  const [appleMotionArtworkEnabled, setAppleMotionArtworkEnabled] = useState(
    () => isAppleOriginalMotionArtworkEnabled(),
  );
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
  const [expandedWidgetId, setExpandedWidgetId] = useState<string | null>(null);
  const [orbBounds, setOrbBounds] = useState<CompanionScreenBounds | null>(null);
  const [sleepState, setSleepState] = useState<SleepTimerState>(() => getSleepTimerState());
  const prevTrackRef = useRef<string>("");
  const desktopWallpaperUrl = snapshot?.settings.desktopWallpaperImageUrl ?? "";
  const [failedDesktopWallpaperUrl, setFailedDesktopWallpaperUrl] = useState<string | null>(null);
  const [desktopWallpaperRetryNonce, setDesktopWallpaperRetryNonce] = useState(0);
  const desktopWallpaperLoadError =
    Boolean(desktopWallpaperUrl) && failedDesktopWallpaperUrl === desktopWallpaperUrl;
  const desktopWallpaperSource = (() => {
    if (!desktopWallpaperUrl || desktopWallpaperRetryNonce === 0) return desktopWallpaperUrl;
    try {
      const retryUrl = new URL(desktopWallpaperUrl);
      retryUrl.searchParams.set("atmos_retry", String(desktopWallpaperRetryNonce));
      return retryUrl.toString();
    } catch {
      return desktopWallpaperUrl;
    }
  })();

  const isDesktopMode = snapshot?.settings.desktopExperienceMode === "desktop";

  useEffect(() => subscribeSleepTimer(setSleepState), []);

  useEffect(
    () => subscribeAppleOriginalMotionArtworkSetting(() => {
      setAppleMotionArtworkEnabled(isAppleOriginalMotionArtworkEnabled());
    }),
    [],
  );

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
    if (isDesktopMode) {
      document.body.classList.remove("atmos-main-body");
      document.body.classList.add("atmos-companion-body");
    } else {
      document.body.classList.remove("atmos-companion-body");
      document.body.classList.add("atmos-main-body");
    }
  }, [isDesktopMode]);

  useEffect(() => {
    if (!isDesktopRuntime()) return;
    let disposed = false;
    let unlisten: (() => void) | undefined;
    void listen<CompanionScreenBounds>("atmos://companion-bounds", (event) => {
      if (!disposed) {
        setOrbBounds(event.payload);
      }
    }).then((fn) => {
      if (disposed) fn();
      else unlisten = fn;
    });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  const dockVisible = Boolean(snapshot && !windowSuspended && snapshot.settings.desktopWallpaperEnabled);
  const dockLayoutKey = snapshot
    ? `${snapshot.settings.dockEnabled ?? true}:${snapshot.settings.dockScale ?? 1}:${snapshot.settings.dockPosX ?? 50}:${snapshot.settings.dockPosY ?? 94}`
    : "";
  const widgetRectKey = snapshot
    ? snapshot.widgets
        .filter((w) => w.visible)
        .map((w) => `${w.id}:${w.x}:${w.y}:${w.width}:${w.height}`)
        .join("|")
    : "";
  const wallpaperEditMode = snapshot?.settings.wallpaperEditMode ?? false;
  const wallpaperShowWidgets = snapshot?.settings.wallpaperShowWidgets ?? false;

  useEffect(() => {
    if (!dockVisible) {
      void setWallpaperInteractiveRects([]);
      return;
    }

    const syncRects = () => {
      const elements = document.querySelectorAll<HTMLElement>(
        '[data-testid="desktop-control-dock"], [data-widget-interactive="true"]',
      );
      const rects = Array.from(elements)
        .map((el) => {
          const r = el.getBoundingClientRect();
          return {
            x: r.left,
            y: r.top,
            width: r.width,
            height: r.height,
          };
        })
        .filter((r) => r.width > 0 && r.height > 0);
      void setWallpaperInteractiveRects(rects);
    };

    const rafId = window.requestAnimationFrame(syncRects);
    const settleId = window.setTimeout(syncRects, 280);
    window.addEventListener("resize", syncRects);
    const resizeObserver =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(syncRects) : null;
    if (resizeObserver) {
      document
        .querySelectorAll<HTMLElement>(
          '[data-testid="desktop-control-dock"], [data-widget-interactive="true"]',
        )
        .forEach((el) => resizeObserver.observe(el));
    }
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(settleId);
      window.removeEventListener("resize", syncRects);
      resizeObserver?.disconnect();
    };
  }, [
    dockVisible,
    wallpaperEditMode,
    wallpaperShowWidgets,
    isDesktopMode,
    widgetRectKey,
    expandedWidgetId,
    dockLayoutKey,
  ]);

  if (!snapshot) {
    return null;
  }

  const { settings, scene, pulse, widgets, themes } = snapshot;
  const activeTheme =
    themes.find((t) => t.theme.id === settings.activeThemeId)?.theme ?? themes[0]?.theme;
  const activeScenePalette = getSceneDescriptor(scene.activeSceneId).palette;
  const desktopAccent =
    scene.albumArtTint && scene.extractedPalette?.[0]
      ? scene.extractedPalette[0]
      : activeTheme?.colors.accent ?? activeScenePalette[1];
  const desktopHighlight =
    scene.albumArtTint && scene.extractedPalette?.[1]
      ? scene.extractedPalette[1]
      : activeTheme?.colors.highlight ?? activeScenePalette[2];
  const desktopAccentStyle = {
    "--atmos-accent": desktopAccent,
    "--atmos-highlight": desktopHighlight,
    "--atmos-accent-rgb": hexToRgbChannels(desktopAccent),
    "--atmos-highlight-rgb": hexToRgbChannels(desktopHighlight),
  } as CSSProperties;
  const hasExtractedWallpaperPalette =
    Boolean(scene.albumArtTint && scene.extractedPalette?.length);
  const wallpaperMotionStyle = {
    "--atmos-wallpaper-primary": hasExtractedWallpaperPalette
      ? scene.extractedPalette?.[0] ?? activeScenePalette[1]
      : activeScenePalette[1],
    "--atmos-wallpaper-secondary": hasExtractedWallpaperPalette
      ? scene.extractedPalette?.[1] ?? activeScenePalette[2]
      : activeScenePalette[2],
  } as CSSProperties;
  const selectedCoverStyle = settings.wallpaperCoverStyle ?? "none";
  const coverVisualMode = resolveCoverVisualMode({
    selectedStyle: selectedCoverStyle,
    showcaseMode: settings.wallpaperShowcaseMode ?? "none",
    appleMotionArtworkEnabled,
    isPlaying: session?.playbackStatus === "playing",
  });
  const artworkTrackKey = session ? `${session.title}::${session.artist}` : "no-track";
  const matchedArtworkAccent =
    scene.albumArtTint && scene.extractedPalette?.[0]
      ? scene.extractedPalette[0]
      : settings.wallpaperAccentColor;
  const coverArtActive =
    selectedCoverStyle !== "none" && Boolean(snapshot.media.artworkDataUrl);
  const suspended = windowSuspended || !settings.desktopWallpaperEnabled;
  // Old saved "cover-art" and "vinyl" showcase preferences must not override Off.
  const effectiveShowcase = resolveWallpaperShowcaseMode(
    settings.wallpaperShowcaseMode,
    settings.wallpaperShowLyrics,
  );
  const showLyricsStage = effectiveShowcase === "lyrics" && parsed !== null;
  const visibleWidgets = widgets.filter(
    (w) => w.visible && !(showLyricsStage && w.kind === "lyrics-sync"),
  );

  const widgetOverrides = readWidgetOverrides();
  const showWidgetsLayer = isDesktopMode || settings.wallpaperShowWidgets;

  return (
    <div
      style={desktopAccentStyle}
      className={`relative h-screen w-screen overflow-hidden select-none ${
        isDesktopMode ? "bg-transparent" : "bg-[#09090B]"
      }`}
      onPointerMove={(event) => {
        if (isDesktopMode || !settings.wallpaperDepthEnabled || settings.reducedMotion || suspended) return;
        const rect = event.currentTarget.getBoundingClientRect();
        const x = ((event.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
        const y = ((event.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
        event.currentTarget.style.setProperty("--atmos-depth-x", (x * settings.wallpaperParallaxIntensity * 8).toFixed(2) + "px");
        event.currentTarget.style.setProperty("--atmos-depth-y", (y * settings.wallpaperParallaxIntensity * 8).toFixed(2) + "px");
      }}
      onPointerLeave={(event) => {
        event.currentTarget.style.setProperty("--atmos-depth-x", "0px");
        event.currentTarget.style.setProperty("--atmos-depth-y", "0px");
      }}
    >
      <MotionBlurFilters intensity={settings.motionBlurIntensity} />
      {/* 4K Desktop Wallpaper Layer (Outside of Wall Mode / Custom 4K Gallery) */}
      <AnimatePresence mode="sync" initial={false}>
        {isDesktopMode && settings.desktopWallpaperImageUrl && (
          <motion.div
            key="4k-desktop-wallpaper-layer"
            initial={settings.reducedMotion ? false : { opacity: 0, scale: 1.012, filter: "blur(10px)" }}
            animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
            exit={settings.reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 1.008, filter: "blur(10px)" }}
            transition={{ duration: settings.reducedMotion ? 0 : 0.58, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none absolute inset-0 z-0"
          >
          {desktopWallpaperLoadError && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_20%_15%,rgba(110,90,170,.18),transparent_48%),linear-gradient(145deg,#11121a,#08090d_68%)]"
            />
          )}
          {desktopWallpaperLoadError && (
            <div
              role="status"
              className="pointer-events-auto absolute bottom-6 left-6 z-40 flex items-center gap-3 rounded-xl border border-white/10 bg-[#0B0B10]/85 px-3.5 py-2.5 text-[10px] text-white/70 shadow-xl backdrop-blur-xl"
            >
              <span>Couldn’t load this 4K image.</span>
              <button
                type="button"
                onClick={() => {
                  setFailedDesktopWallpaperUrl(null);
                  setDesktopWallpaperRetryNonce((value) => value + 1);
                }}
                className="rounded-lg border border-[rgba(var(--atmos-accent-rgb),0.4)] bg-[rgba(var(--atmos-accent-rgb),0.14)] px-2.5 py-1.5 font-semibold text-[var(--atmos-highlight)] transition hover:bg-[rgba(var(--atmos-accent-rgb),0.24)]"
              >
                Retry
              </button>
            </div>
          )}
          {desktopWallpaperLoadError ? (
            <SceneCanvas
              sceneId={scene.activeSceneId}
              intensity={scene.intensity * (1 - sleepState.fadeProgress * 0.45)}
              speed={scene.speed ?? 1}
              qualityProfile={settings.qualityProfile}
              reducedMotion={settings.reducedMotion}
              accentHex={activeScenePalette[1]}
              highlightHex={activeScenePalette[2]}
              paletteOverride={scene.albumArtTint ? scene.extractedPalette : null}
              pulseActive={pulse.status === "active"}
              suspended={suspended}
            />
          ) : (
            <>
              <div className="pointer-events-none absolute inset-[-2.5%] overflow-hidden">
                <AnimatePresence mode="sync" initial={false}>
                  <motion.img
                    key={`${desktopWallpaperUrl}:${desktopWallpaperRetryNonce}`}
                    src={desktopWallpaperSource}
                    alt="Atmos 4K Desktop Wallpaper"
                    decoding="async"
                    loading="eager"
                    fetchPriority="high"
                    initial={settings.reducedMotion ? false : { opacity: 0, scale: 1.025, filter: "blur(12px)" }}
                    animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
                    exit={settings.reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.99, filter: "blur(8px)" }}
                    transition={{ duration: settings.reducedMotion ? 0 : 0.72, ease: [0.22, 1, 0.36, 1] }}
                    onLoad={() => setFailedDesktopWallpaperUrl(null)}
                    onError={() => setFailedDesktopWallpaperUrl(desktopWallpaperUrl)}
                    className={`absolute inset-0 h-full w-full object-cover will-change-transform ${!settings.reducedMotion && !suspended ? "atmos-4k-wallpaper-motion" : ""}`}
                  />
                </AnimatePresence>
              </div>
              <div
                aria-hidden="true"
                className={`atmos-4k-wallpaper-colorwash pointer-events-none absolute inset-0 ${!settings.reducedMotion && !suspended ? "atmos-4k-wallpaper-colorwash--live" : ""}`}
                style={wallpaperMotionStyle}
              />
            </>
          )}
          </motion.div>
        )}
      </AnimatePresence>
      {!isDesktopMode && (
        <>
          {/* Full-Monitor GPU Shader & Particle Wallpaper (Wall Mode) */}
          <div className={`pointer-events-none absolute inset-0 ${settings.wallpaperDepthEnabled && !settings.reducedMotion ? "atmos-depth-layer" : ""}`}>
            <SceneCanvas
              sceneId={scene.activeSceneId}
              intensity={scene.intensity * (1 - sleepState.fadeProgress * 0.55)}
              speed={scene.speed ?? 1.0}
              qualityProfile={settings.qualityProfile}
              reducedMotion={settings.reducedMotion}
              accentHex={activeScenePalette[1]}
              highlightHex={activeScenePalette[2]}
              paletteOverride={scene.albumArtTint ? scene.extractedPalette : null}
              pulseActive={pulse.status === "active"}
              suspended={suspended || coverArtActive}
            />
          </div>

          <AnimatePresence mode="sync">
            {coverVisualMode !== "none" ? (
              <motion.div
                key={`${coverVisualMode}::${artworkTrackKey}`}
                initial={settings.reducedMotion ? false : { opacity: 0, filter: "blur(18px)", scale: 1.025 }}
                animate={{ opacity: 1, filter: "blur(0px)", scale: 1 }}
                exit={settings.reducedMotion ? { opacity: 0 } : { opacity: 0, filter: "blur(14px)", scale: 0.985 }}
                transition={{
                  duration: settings.reducedMotion ? 0 : 0.48,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="pointer-events-none absolute inset-0 z-[1] will-change-transform"
              >
                {coverVisualMode === "apple-motion" ? (
                  <CoverArtWallpaperEffect
                    artworkDataUrl={snapshot.media.artworkDataUrl}
                    styleMode="animated-cover"
                    reducedMotion={settings.reducedMotion}
                    suspended={suspended}
                    motionBlurEnabled={settings.motionBlurEnabled}
                    motionBlurIntensity={settings.motionBlurIntensity}
                    qualityProfile={settings.qualityProfile}
                    targetFps={settings.targetFps}
                    depthEnabled={settings.wallpaperDepthEnabled}
                    motionDirection={settings.wallpaperMotionDirection}
                    accentColor={matchedArtworkAccent}
                    aliveSourceMode="auto"
                    aliveIntensity={settings.aliveMotionIntensity ?? 0.75}
                    aliveSpeed={settings.aliveMotionSpeed ?? 0.85}
                    nativeMotionUrl={snapshot.media.motionArtworkUrl ?? null}
                  />
                ) : coverVisualMode === "ascii" ? (
                  <AsciiCoverArtEffect
                    artworkDataUrl={snapshot.media.artworkDataUrl}
                    reducedMotion={settings.reducedMotion}
                    suspended={suspended}
                    qualityProfile={settings.qualityProfile}
                    targetFps={settings.targetFps}
                    accentColor={matchedArtworkAccent}
                  />
                ) : coverVisualMode === "motion-video" ? (
                  <MotionVideoBackground
                    media={snapshot.media}
                    customVideoUrl={settings.aliveCustomVideoUrl}
                    legacyVideoUrl={settings.wallpaperYoutubeVideoUrl}
                    layoutMode={settings.motionVideoLayoutMode}
                    blurPx={settings.motionVideoBlur}
                    foregroundScale={settings.motionVideoForegroundScale}
                    brightness={settings.motionVideoBrightness}
                    saturation={settings.motionVideoSaturation}
                    colorMatch={settings.motionVideoColorMatch}
                    accentColor={matchedArtworkAccent}
                    qualityProfile={settings.qualityProfile}
                    reducedMotion={settings.reducedMotion}
                    suspended={suspended}
                  />
                ) : (
                  <CoverArtWallpaperEffect
                    artworkDataUrl={snapshot.media.artworkDataUrl}
                    styleMode={selectedCoverStyle}
                    reducedMotion={settings.reducedMotion}
                    suspended={suspended}
                    motionBlurEnabled={settings.motionBlurEnabled}
                    motionBlurIntensity={settings.motionBlurIntensity}
                    qualityProfile={settings.qualityProfile}
                    targetFps={settings.targetFps}
                    depthEnabled={settings.wallpaperDepthEnabled}
                    motionDirection={settings.wallpaperMotionDirection}
                    accentColor={matchedArtworkAccent}
                    aliveSourceMode={settings.aliveMotionSource}
                    aliveIntensity={settings.aliveMotionIntensity}
                    aliveSpeed={settings.aliveMotionSpeed}
                    aliveCustomVideoUrl={settings.aliveCustomVideoUrl}
                    nativeMotionUrl={snapshot.media.motionArtworkUrl}
                    oilPaintIntensity={settings.oilPaintIntensity}
                    oilPaintScale={settings.oilPaintScale}
                    retroDistortionIntensity={settings.retroDistortionIntensity}
                    retroContourDensity={settings.retroContourDensity}
                    retroLiquidSpeed={settings.retroLiquidSpeed}
                    retroHighlightIntensity={settings.retroHighlightIntensity}
                    retroColorIntensity={settings.retroColorIntensity}
                    retroBackgroundDarkness={settings.retroBackgroundDarkness}
                    retroGrainIntensity={settings.retroGrainIntensity}
                    retroMotionIntensity={settings.retroMotionIntensity}
                  />
                )}
              </motion.div>
            ) : null}
          </AnimatePresence>

          <AtmosWallpaperEffects
            enabled={settings.wallpaperAuraEnabled || settings.wallpaperCinematicEnabled || settings.wallpaperParticlesEnabled}
            aura={settings.wallpaperAuraEnabled}
            cinematic={settings.wallpaperCinematicEnabled}
            particles={settings.wallpaperParticlesEnabled}
            particleStyle={settings.wallpaperParticleStyle}
            qualityProfile={settings.qualityProfile}
            reducedMotion={settings.reducedMotion}
            suspended={suspended}
            playing={snapshot.media.activeSession?.playbackStatus === "playing"}
            adaptive={settings.adaptiveDesktopEnabled}
            experienceMode={settings.desktopExperienceMode}
            accentHex={
              scene.albumArtTint && scene.extractedPalette?.[0]
                ? scene.extractedPalette[0]
                : activeScenePalette[1]
            }
            highlightHex={
              scene.albumArtTint && scene.extractedPalette?.[1]
                ? scene.extractedPalette[1]
                : activeScenePalette[2]
            }
          />
        </>
      )}

      {/* Widget layer itself is transparent to input; each widget opts into pointer input. */}
      {showWidgetsLayer && (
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
            {visibleWidgets.map((widget) => (
              <ExpandableDesktopWidget
                key={widget.id}
                widget={widget}
                expanded={expandedWidgetId === widget.id}
                onToggleExpand={() =>
                  setExpandedWidgetId((prev) => (prev === widget.id ? null : widget.id))
                }
                onCollapse={() => setExpandedWidgetId(null)}
                media={snapshot.media}
                pulse={pulse}
                activeSceneId={scene.activeSceneId}
                onSelectScene={(id) => void setScene(id)}
                onControlMedia={(action) => void controlMedia(action)}
                suspended={suspended}
                reducedMotion={settings.reducedMotion}
                motionPreset={settings.lyricsMotionPreset}
                qualityProfile={settings.qualityProfile}
                visualOverride={widgetOverrides[widget.id]}
                editMode={settings.wallpaperEditMode}
                onDragStart={(e) => {
                  if (!settings.wallpaperEditMode) return;
                  if ((e.target as HTMLElement).closest("button")) return;
                  const startX = e.clientX;
                  const startY = e.clientY;
                  const origX = widget.x;
                  const origY = widget.y;
                  const el = e.currentTarget;
                  const onMove = (mv: PointerEvent) => {
                    const dx = mv.clientX - startX;
                    const dy = mv.clientY - startY;
                    el.style.left = `${Math.max(12, Math.min(window.innerWidth - 80, origX + dx))}px`;
                    el.style.top = `${Math.max(12, Math.min(window.innerHeight - 56, origY + dy))}px`;
                  };
                  const onUp = (up: PointerEvent) => {
                    window.removeEventListener("pointermove", onMove);
                    window.removeEventListener("pointerup", onUp);
                    const dx = up.clientX - startX;
                    const dy = up.clientY - startY;
                    void saveWidget({
                      ...widget,
                      x: Math.round(Math.max(12, Math.min(window.innerWidth - 80, origX + dx))),
                      y: Math.round(Math.max(12, Math.min(window.innerHeight - 56, origY + dy))),
                    });
                  };
                  window.addEventListener("pointermove", onMove);
                  window.addEventListener("pointerup", onUp);
                }}
              />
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
              accentHex={
                scene.albumArtTint && scene.extractedPalette?.[0]
                  ? scene.extractedPalette[0]
                  : settings.lyricsAccentColor
              }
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
            qualityProfile={settings.qualityProfile}
            suspended={suspended}
            fullscreen
            desktopOneByOne
            motionBlurEnabled={settings.motionBlurEnabled}
          />
        </motion.div>
      )}

      {/* Perimeter Fluid / Beat-Orbit Screen Edge Light with Orb Semicircle Bypass */}
      <ScreenEdgeLight
        mode={settings.screenEdgeLight ?? "off"}
        targetFps={settings.targetFps}
        direction={settings.edgeLightDirection ?? "clockwise"}
        customRgbColor={settings.edgeLightRgbColor}
        orbBypass={orbBounds}
        accentHex={
          scene.albumArtTint && scene.extractedPalette?.[0]
            ? scene.extractedPalette[0]
            : activeScenePalette[1]
        }
        highlightHex={
          scene.albumArtTint && scene.extractedPalette?.[1]
            ? scene.extractedPalette[1]
            : activeScenePalette[2]
        }
        reducedMotion={settings.reducedMotion}
        suspended={suspended}
      />

      <ArtistSpotlight
        session={session ?? null}
        extractedPalette={scene.albumArtTint ? scene.extractedPalette : null}
        fallbackAccent={activeTheme?.colors.highlight ?? settings.wallpaperAccentColor}
        enabled={settings.artistSpotlightEnabled ?? true}
        durationSecs={settings.artistSpotlightDurationSecs ?? 5.5}
        allowOnlineLookup={settings.lyricsOnlineLookup}
        reducedMotion={settings.reducedMotion}
        qualityProfile={settings.qualityProfile}
        suspended={suspended}
        replayNonce={settings.artistSpotlightReplayNonce ?? 0}
      />

      <VolumeHud
        enabled={settings.volumeHudEnabled ?? true}
        reducedMotion={settings.reducedMotion}
        suspended={suspended}
        accentHex={
          scene.albumArtTint && scene.extractedPalette?.[0]
            ? scene.extractedPalette[0]
            : activeTheme?.colors.accent ?? "#7C5CFF"
        }
        highlightHex={
          scene.albumArtTint && scene.extractedPalette?.[1]
            ? scene.extractedPalette[1]
            : activeTheme?.colors.highlight ?? "#A56BFF"
        }
      />

      {!suspended && (
        <DesktopControlDock
          media={snapshot.media}
          settings={settings}
          muted={systemMuted}
          onControlMedia={(action) => void controlMedia(action)}
          onUpdateSettings={(patch) => void updateSettings(patch)}
          onToggleMute={() => {
            void getSystemVolume()
              .then((cur) => setSystemVolume(cur.levelPercent, !cur.muted))
              .then((next) => setSystemMuted(next.muted))
              .catch(() => {});
          }}
          onToggleLockscreen={() => void toggleLockscreen()}
          qualityProfile={settings.qualityProfile}
          reducedMotion={settings.reducedMotion}
        />
      )}

      {/* Animated Track-Change Toast (only shown if Artist Spotlight is disabled) */}
      <AnimatePresence>
        {!(settings.artistSpotlightEnabled ?? true) && bannerSessionKey && session && (
          <motion.div
            key={bannerSessionKey}
            initial={settings.reducedMotion ? false : { opacity: 0, y: -16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={settings.reducedMotion ? undefined : { opacity: 0, y: -12, scale: 0.96 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className={`atmos-glass pointer-events-none fixed top-7 right-8 flex max-w-sm items-center gap-3 rounded-2xl px-4 py-3 ${settings.motionBlurEnabled && !settings.reducedMotion ? "atmos-motion-blur-ui-entry" : ""}`}
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-[var(--atmos-highlight)]">
              <Disc3 className="h-5 w-5" />
            </div>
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
