import { isSceneUnlocked } from "@/lib/entitlements";
import type { AppSnapshot, SceneId } from "@/types/contracts";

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

