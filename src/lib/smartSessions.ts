import { useEffect, useRef, useState } from "react";
import { isSceneUnlocked } from "@/lib/entitlements";
import type { AppSnapshot, SceneId } from "@/types/contracts";

const SMART_SESSIONS_STORAGE_KEY = "atmos.smart-sessions.enabled";
const SMART_SESSIONS_EVENT = "atmos:smart-sessions-changed";

interface SessionRecipe {
  id: string;
  label: string;
  description: string;
  sceneId: SceneId;
  intensity: number;
  speed: number;
  albumArtTint: boolean;
}

export function getSessionRecipe(snapshot: AppSnapshot, date = new Date()): SessionRecipe {
  if (snapshot.pulse.status === "active" && isSceneUnlocked(snapshot, "pulse")) {
    return {
      id: "audio",
      label: "Audio-reactive",
      description: "Audio Pulse is active, so Atmos follows your live soundscape.",
      sceneId: "pulse",
      intensity: 0.9,
      speed: 0.88,
      albumArtTint: true,
    };
  }

  const hour = date.getHours();
  if (hour >= 7 && hour < 18) {
    return {
      id: "day",
      label: "Day Focus",
      description: "A calmer, low-distraction scene for daytime work.",
      sceneId: "focus",
      intensity: 0.48,
      speed: 0.52,
      albumArtTint: false,
    };
  }
  if (hour >= 18 && hour < 22) {
    return {
      id: "evening",
      label: "Evening Drift",
      description: "A warmer, slower atmosphere for your evening listening.",
      sceneId: "drift",
      intensity: 0.76,
      speed: 0.62,
      albumArtTint: true,
    };
  }
  return {
    id: "night",
    label: "Late Night",
    description: "A quiet, reduced-motion scene for late hours.",
    sceneId: "still",
    intensity: 0.38,
    speed: 0.3,
    albumArtTint: false,
  };
}

export function isSmartSessionsEnabled(): boolean {
  try {
    return window.localStorage.getItem(SMART_SESSIONS_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export function setSmartSessionsEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(SMART_SESSIONS_STORAGE_KEY, String(enabled));
  } catch {
    // Smart Sessions still works for this app session if storage is unavailable.
  }
  window.dispatchEvent(new CustomEvent(SMART_SESSIONS_EVENT));
}

export function useSmartSessionsScheduler(
  snapshot: AppSnapshot | null,
  onSelectScene: (sceneId: SceneId) => void | Promise<void>,
  onUpdateSceneOptions: (patch: {
    intensity?: number;
    speed?: number;
    albumArtTint?: boolean;
  }) => void | Promise<void>,
): void {
  const [enabled, setEnabled] = useState(isSmartSessionsEnabled);
  const snapshotRef = useRef<AppSnapshot | null>(snapshot);
  const onSelectSceneRef = useRef(onSelectScene);
  const onUpdateOptionsRef = useRef(onUpdateSceneOptions);

  useEffect(() => {
    snapshotRef.current = snapshot;
  }, [snapshot]);

  useEffect(() => {
    onSelectSceneRef.current = onSelectScene;
    onUpdateOptionsRef.current = onUpdateSceneOptions;
  }, [onSelectScene, onUpdateSceneOptions]);

  useEffect(() => {
    const sync = () => setEnabled(isSmartSessionsEnabled());
    window.addEventListener(SMART_SESSIONS_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(SMART_SESSIONS_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const pulseStatus = snapshot?.pulse.status;
  useEffect(() => {
    if (!enabled) return;

    const applyRecipe = () => {
      const current = snapshotRef.current;
      if (!current) return;
      const next = getSessionRecipe(current);
      if (!isSceneUnlocked(current, next.sceneId)) return;
      const sceneChanged = current.scene.activeSceneId !== next.sceneId;
      const optionsChanged =
        Math.abs(current.scene.intensity - next.intensity) > 0.03 ||
        Math.abs((current.scene.speed ?? 1) - next.speed) > 0.03 ||
        current.scene.albumArtTint !== next.albumArtTint;
      if (sceneChanged) void onSelectSceneRef.current(next.sceneId);
      if (sceneChanged || optionsChanged) {
        void onUpdateOptionsRef.current({
          intensity: next.intensity,
          speed: next.speed,
          albumArtTint: next.albumArtTint,
        });
      }
    };

    const initialApply = window.setTimeout(applyRecipe, 0);
    const interval = window.setInterval(applyRecipe, 60_000);
    return () => {
      window.clearTimeout(initialApply);
      window.clearInterval(interval);
    };
  }, [enabled, pulseStatus]);
}

