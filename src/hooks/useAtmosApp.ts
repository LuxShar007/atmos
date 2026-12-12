import { useCallback, useEffect, useRef, useState } from "react";
import {
  clearAudioFeatures,
  publishAudioFeatures,
  setPulseBandGains,
} from "@/lib/audioFeatureBus";
import { extractPaletteFromDataUrl } from "@/lib/colorExtractor";
import { isSceneUnlocked } from "@/lib/entitlements";
import { publishLyricsUpdated } from "@/lib/lyricsBus";
import { setSleepCompleteHandler } from "@/lib/sleepTimerStore";
import { applyThemeCssVariables } from "@/lib/themeValidator";
import { publishWindowVisibility } from "@/lib/windowActivity";
import * as bridge from "@/services/tauriBridge";
import { updaterService } from "@/services/updaterService";
import { resolveAppleOriginalMotionArtwork } from "@/services/appleMotionArtwork";
import {
  isAppleOriginalMotionArtworkEnabled,
  subscribeAppleOriginalMotionArtworkSetting,
} from "@/services/appleMotionArtworkPreference";
import type {
  AppSettings,
  AppSnapshot,
  MediaCommandAction,
  MediaState,
  PersonalModeId,
  PulseConfig,
  SceneId,
  WidgetConfig,
} from "@/types/contracts";

export interface UseAtmosAppResult {
  snapshot: AppSnapshot | null;
  loading: boolean;
  error: string | null;
  setScene: (sceneId: SceneId) => Promise<void>;
  updateSceneOptions: (patch: {
    intensity?: number;
    speed?: number;
    albumArtTint?: boolean;
  }) => Promise<void>;
  refreshMedia: () => Promise<void>;
  selectSession: (sessionId: string) => Promise<void>;
  controlMedia: (action: MediaCommandAction) => Promise<void>;
  togglePulse: (enabled: boolean) => Promise<void>;
  updatePulse: (patch: Partial<PulseConfig>) => Promise<void>;
  refreshDevices: () => Promise<void>;
  saveWidget: (widget: WidgetConfig) => Promise<void>;
  resetWidgets: () => Promise<void>;
  selectMode: (modeId: PersonalModeId) => Promise<void>;
  chooseTheme: (themeId: string) => Promise<void>;
  importTheme: (rawJson: string) => Promise<void>;
  exportTheme: (themeId: string) => Promise<string>;
  exportThemeFile: (themeId: string) => Promise<string | null>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  toggleCompanion: (visible?: boolean) => Promise<void>;
  toggleWallpaper: (enabled?: boolean) => Promise<void>;
  toggleLockscreen: (visible?: boolean) => Promise<void>;
  clearError: () => void;
}

export function useAtmosApp(): UseAtmosAppResult {
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const motionArtworkRequestRef = useRef(0);
  const motionArtworkTrackRef = useRef<string | null>(null);
  const [paletteArtworkKey, setPaletteArtworkKey] = useState<string | null>(null);

  const resolveAppleMotionForMedia = useCallback((media: MediaState) => {
    const session = media.activeSession;
    if (!isAppleOriginalMotionArtworkEnabled() || !session || session.playbackStatus !== "playing") {
      motionArtworkRequestRef.current += 1;
      motionArtworkTrackRef.current = null;
      setSnapshot((prev) => prev ? { ...prev, media: { ...prev.media, motionArtworkUrl: null } } : prev);
      return;
    }

    const trackKey = [session.title, session.artist, session.album].join("::");
    if (motionArtworkTrackRef.current === trackKey) return;
    motionArtworkTrackRef.current = trackKey;
    const requestId = ++motionArtworkRequestRef.current;
    setSnapshot((prev) => prev ? { ...prev, media: { ...prev.media, motionArtworkUrl: null } } : prev);

    void resolveAppleOriginalMotionArtwork({
      title: session.title,
      artist: session.artist,
      album: session.album,
      storefront: "in",
    }).then((asset) => {
      if (requestId !== motionArtworkRequestRef.current) return;
      setSnapshot((prev) => prev ? {
        ...prev,
        media: { ...prev.media, motionArtworkUrl: asset?.mp4Url ?? null },
      } : prev);
    }).catch((lookupError: unknown) => {
      if (requestId !== motionArtworkRequestRef.current) return;
      setSnapshot((prev) => prev ? { ...prev, media: { ...prev.media, motionArtworkUrl: null } } : prev);
      console.warn("[Atmos] Apple original motion artwork unavailable:", lookupError);
    });
  }, []);

  const activeThemeId = snapshot?.settings.activeThemeId ?? null;
  const appFontFamily = snapshot?.settings.appFontFamily;
  const extractedPaletteKey = snapshot?.scene.albumArtTint
    ? (snapshot.scene.extractedPalette ?? []).join(",")
    : "";
  const bassGain = snapshot?.pulse.config.bassGain;
  const midGain = snapshot?.pulse.config.midGain;
  const highGain = snapshot?.pulse.config.highGain;

  // Sync active theme tokens to CSS variables only when theme, palette, or font actually changes
  useEffect(() => {
    if (!snapshot || !activeThemeId) return;
    const activeTheme =
      snapshot.themes.find((t) => t.theme.id === activeThemeId)?.theme ?? snapshot.themes[0]?.theme;
    if (activeTheme) {
      applyThemeCssVariables(
        activeTheme,
        snapshot.scene.albumArtTint ? snapshot.scene.extractedPalette : null,
        appFontFamily,
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeThemeId, extractedPaletteKey, appFontFamily]);

  useEffect(() => {
    if (bassGain === undefined && midGain === undefined && highGain === undefined) return;
    setPulseBandGains({ bassGain, midGain, highGain });
  }, [bassGain, midGain, highGain]);

  // Extract palette from real album artwork when enabled
  const artworkDataUrl = snapshot?.media.artworkDataUrl ?? null;
  const albumArtTint = snapshot?.scene.albumArtTint ?? false;

  useEffect(() => {
    let cancelled = false;
    // The consumer-facing snapshot hides a previous track's palette until
    // extraction for the current artwork has completed.
    if (!albumArtTint || !artworkDataUrl) {
      return () => {
        cancelled = true;
      };
    }
    void extractPaletteFromDataUrl(artworkDataUrl)
      .then((palette) => {
        if (cancelled || palette.length === 0) return;
        setPaletteArtworkKey(artworkDataUrl);
        setSnapshot((prev) =>
          prev
            ? {
                ...prev,
                scene: { ...prev.scene, extractedPalette: palette },
              }
            : prev,
        );
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          console.warn("[Atmos] Album-art palette extraction failed:", error);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [artworkDataUrl, albumArtTint]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let mounted = true;

    async function boot() {
      try {
        const initial = await bridge.getInitialSnapshot();
        if (!mounted) return;
        updaterService.setDistributionChannel(initial.runtime.distributionChannel ?? "direct");
        setSnapshot(initial);
        resolveAppleMotionForMedia(initial.media);
        setLoading(false);

        unlisten = await bridge.subscribeAtmosEvents({
          onSnapshot: (next) => {
            if (!mounted) return;
            updaterService.setDistributionChannel(next.runtime.distributionChannel ?? "direct");
            setSnapshot((prev) => {
              if (!prev) return next;
              const previousSession = prev.media.activeSession;
              const nextSession = next.media.activeSession;
              const previousTrackKey = previousSession
                ? `${previousSession.appId}::${previousSession.title}::${previousSession.artist}::${previousSession.album}`
                : null;
              const nextTrackKey = nextSession
                ? `${nextSession.appId}::${nextSession.title}::${nextSession.artist}::${nextSession.album}`
                : null;
              const sameTrack = previousTrackKey === nextTrackKey;
              return {
                ...next,
                media: {
                  ...next.media,
                  artworkDataUrl:
                    next.media.artworkDataUrl ?? (sameTrack ? prev.media.artworkDataUrl : null),
                  // Apple motion art is resolved by the frontend and is not part
                  // of native snapshots. Preserve it across unrelated snapshots.
                  motionArtworkUrl:
                    next.media.motionArtworkUrl ?? (sameTrack ? prev.media.motionArtworkUrl : null),
                },
              };
            });
          },
          onMedia: (media) => {
            if (!mounted) return;
            resolveAppleMotionForMedia(media);
            setSnapshot((prev) => {
              if (!prev) return prev;
              const previousSession = prev.media.activeSession;
              const nextSession = media.activeSession;
              const previousTrackKey = previousSession
                ? `${previousSession.appId}::${previousSession.title}::${previousSession.artist}::${previousSession.album}`
                : null;
              const nextTrackKey = nextSession
                ? `${nextSession.appId}::${nextSession.title}::${nextSession.artist}::${nextSession.album}`
                : null;
              const sameTrack = previousTrackKey === nextTrackKey;
              return {
                ...prev,
                media: {
                  ...media,
                  artworkDataUrl:
                    media.artworkDataUrl ?? (sameTrack ? prev.media.artworkDataUrl : null),
                  // Do not erase the asynchronous Apple catalogue result when
                  // Windows publishes another media-session update.
                  motionArtworkUrl:
                    media.motionArtworkUrl ?? (sameTrack ? prev.media.motionArtworkUrl : null),
                },
              };
            });
          },
          onAudio: (features) => {
            if (!mounted) return;
            publishAudioFeatures(features);
          },
          onPulse: (pulse) => {
            if (!mounted) return;
            if (pulse.status !== "active") {
              clearAudioFeatures();
            }
            setSnapshot((prev) => (prev ? { ...prev, pulse } : prev));
          },
          onWindowVisibility: (visibility) => {
            if (!mounted) return;
            publishWindowVisibility(visibility);
          },
          onLyricsUpdated: (trackKey) => {
            if (!mounted) return;
            publishLyricsUpdated(trackKey);
          },
        });
      } catch (err) {
        if (!mounted) return;
        setError(err instanceof Error ? err.message : "Failed to load Atmos state.");
        setLoading(false);
      }
    }

    void boot();

    return () => {
      mounted = false;
      unlisten?.();
    };
  }, [resolveAppleMotionForMedia]);

  useEffect(() => {
    return subscribeAppleOriginalMotionArtworkSetting(() => {
      if (snapshot?.media) resolveAppleMotionForMedia(snapshot.media);
    });
  }, [snapshot?.media, resolveAppleMotionForMedia]);

  const wrap = useCallback(async (action: () => Promise<void>) => {
    try {
      setError(null);
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  const setScene = useCallback(
    async (sceneId: SceneId) => {
      if (!isSceneUnlocked(snapshot, sceneId)) {
        setError("This Atmosphere scene is part of Atmos Peach. Activate a Peach license to use it.");
        return;
      }
      await wrap(async () => {
        const scene = await bridge.setActiveScene(sceneId);
        setSnapshot((prev) => (prev ? { ...prev, scene } : prev));
      });
    },
    [snapshot, wrap],
  );

  const updateSceneOptions = useCallback(
    async (patch: { intensity?: number; speed?: number; albumArtTint?: boolean }) => {
      setSnapshot((prev) =>
        prev
          ? {
              ...prev,
              scene: {
                ...prev.scene,
                ...patch,
                extractedPalette:
                  patch.albumArtTint === false ? null : prev.scene.extractedPalette,
              },
            }
          : prev,
      );
      await wrap(async () => {
        const scene = await bridge.updateSceneConfig({
          ...patch,
          extractedPalette: patch.albumArtTint === false ? null : undefined,
        });
        setSnapshot((prev) => (prev ? { ...prev, scene } : prev));
      });
    },
    [wrap],
  );

  const refreshMedia = useCallback(async () => {
    await wrap(async () => {
      const media = await bridge.refreshMediaState();
      setSnapshot((prev) => (prev ? { ...prev, media } : prev));
    });
  }, [wrap]);

  const selectSession = useCallback(
    async (sessionId: string) => {
      await wrap(async () => {
        const media = await bridge.selectMediaSession(sessionId);
        setSnapshot((prev) => (prev ? { ...prev, media } : prev));
      });
    },
    [wrap],
  );

  const controlMedia = useCallback(
    async (action: MediaCommandAction) => {
      await wrap(async () => {
        const media = await bridge.sendMediaCommand(action);
        setSnapshot((prev) => (prev ? { ...prev, media } : prev));
      });
    },
    [wrap],
  );

  const togglePulse = useCallback(
    async (enabled: boolean) => {
      await wrap(async () => {
        const pulse = await bridge.setPulseEnabled(enabled);
        if (!enabled || pulse.status !== "active") {
          clearAudioFeatures();
        }
        setSnapshot((prev) => (prev ? { ...prev, pulse } : prev));
      });
    },
    [wrap],
  );

  const updatePulse = useCallback(
    async (patch: Partial<PulseConfig>) => {
      setSnapshot((prev) =>
        prev ? { ...prev, pulse: { ...prev.pulse, config: { ...prev.pulse.config, ...patch } } } : prev,
      );
      await wrap(async () => {
        const pulse = await bridge.updatePulseConfig(patch);
        setSnapshot((prev) => (prev ? { ...prev, pulse } : prev));
      });
    },
    [wrap],
  );

  const refreshDevices = useCallback(async () => {
    await wrap(async () => {
      const pulse = await bridge.refreshAudioDevices();
      setSnapshot((prev) => (prev ? { ...prev, pulse } : prev));
    });
  }, [wrap]);

  const saveWidget = useCallback(
    async (widget: WidgetConfig) => {
      setSnapshot((prev) =>
        prev
          ? {
              ...prev,
              widgets: prev.widgets.map((w) => (w.id === widget.id ? widget : w)),
            }
          : prev,
      );
      await wrap(async () => {
        const widgets = await bridge.saveWidgetConfig(widget);
        setSnapshot((prev) => (prev ? { ...prev, widgets } : prev));
      });
    },
    [wrap],
  );

  const resetWidgets = useCallback(async () => {
    await wrap(async () => {
      const widgets = await bridge.resetWidgetsLayout();
      setSnapshot((prev) => (prev ? { ...prev, widgets } : prev));
    });
  }, [wrap]);

  const selectMode = useCallback(
    async (modeId: PersonalModeId) => {
      await wrap(async () => {
        const next = await bridge.applyPersonalMode(modeId);
        setSnapshot(next);
      });
    },
    [wrap],
  );

  const chooseTheme = useCallback(
    async (themeId: string) => {
      await wrap(async () => {
        const next = await bridge.selectTheme(themeId);
        setSnapshot(next);
      });
    },
    [wrap],
  );

  const importTheme = useCallback(
    async (rawJson: string) => {
      await wrap(async () => {
        const next = await bridge.importAtmosTheme(rawJson);
        setSnapshot(next);
      });
    },
    [wrap],
  );

  const exportTheme = useCallback(async (themeId: string) => {
    return bridge.exportAtmosTheme(themeId);
  }, []);

  const exportThemeFile = useCallback(async (themeId: string) => {
    return bridge.exportAtmosThemeFile(themeId);
  }, []);

  const settingsSeqRef = useRef(0);

  const updateSettings = useCallback(
    async (patch: Partial<AppSettings>) => {
      const seq = ++settingsSeqRef.current;
      setSnapshot((prev) =>
        prev ? { ...prev, settings: { ...prev.settings, ...patch } } : prev,
      );
      await wrap(async () => {
        const settings = await bridge.updateAppSettings(patch);
        if (seq !== settingsSeqRef.current) return;
        setSnapshot((prev) => (prev ? { ...prev, settings } : prev));
      });
    },
    [wrap],
  );

  const toggleCompanion = useCallback(
    async (visible?: boolean) => {
      await wrap(async () => {
        const nextVisible = await bridge.toggleCompanionWindow(visible);
        setSnapshot((prev) =>
          prev ? { ...prev, settings: { ...prev.settings, companionVisible: nextVisible } } : prev,
        );
      });
    },
    [wrap],
  );

  const toggleWallpaper = useCallback(
    async (enabled?: boolean) => {
      await wrap(async () => {
        const nextEnabled = await bridge.toggleWallpaperWindow(enabled);
        setSnapshot((prev) =>
          prev
            ? {
                ...prev,
                settings: { ...prev.settings, desktopWallpaperEnabled: nextEnabled },
              }
            : prev,
        );
      });
    },
    [wrap],
  );

  const toggleLockscreen = useCallback(
    async (visible?: boolean) => {
      await wrap(async () => {
        await bridge.toggleLockscreenWindow(visible);
      });
    },
    [wrap],
  );

  const prevPlayingRef = useRef<boolean>(false);
  const playbackStatus = snapshot?.media.activeSession?.playbackStatus;
  const autoModeOnPlayback = snapshot?.settings.autoModeOnPlayback ?? false;
  const autoEdgeLightOnPlayback = snapshot?.settings.autoEdgeLightOnPlayback ?? false;
  const activeModeId = snapshot?.settings.activeModeId;

  useEffect(() => {
    const isPlayingNow = playbackStatus === "playing";
    const startedPlaying = !prevPlayingRef.current && isPlayingNow;
    const stoppedPlaying = prevPlayingRef.current && !isPlayingNow;
    prevPlayingRef.current = isPlayingNow;

    if (startedPlaying && autoModeOnPlayback && activeModeId !== "listening") {
      void selectMode("listening");
    }
    if (autoEdgeLightOnPlayback) {
      if (startedPlaying) {
        void updateSettings({ screenEdgeLight: "beat-orbit" });
      } else if (stoppedPlaying) {
        void updateSettings({ screenEdgeLight: "off" });
      }
    }
  }, [
    playbackStatus,
    autoModeOnPlayback,
    autoEdgeLightOnPlayback,
    activeModeId,
    selectMode,
    updateSettings,
  ]);

  useEffect(() => {
    setSleepCompleteHandler(() => {
      void controlMedia("pause");
      void setScene("still");
      void updateSettings({ screenEdgeLight: "off" });
    });
    return () => setSleepCompleteHandler(null);
  }, [controlMedia, setScene, updateSettings]);

  const snapshotForConsumers =
    snapshot &&
    albumArtTint &&
    artworkDataUrl &&
    snapshot.scene.extractedPalette &&
    paletteArtworkKey !== artworkDataUrl
      ? { ...snapshot, scene: { ...snapshot.scene, extractedPalette: null } }
      : snapshot;

  return {
    snapshot: snapshotForConsumers,
    loading,
    error,
    setScene,
    updateSceneOptions,
    refreshMedia,
    selectSession,
    controlMedia,
    togglePulse,
    updatePulse,
    refreshDevices,
    saveWidget,
    resetWidgets,
    selectMode,
    chooseTheme,
    importTheme,
    exportTheme,
    exportThemeFile,
    updateSettings,
    toggleCompanion,
    toggleWallpaper,
    toggleLockscreen,
    clearError: () => setError(null),
  };
}
