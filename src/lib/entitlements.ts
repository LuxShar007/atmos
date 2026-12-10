import type { AppSnapshot, Edition, EntitlementId, SceneId, WidgetKind } from "@/types/contracts";

export const PEACH_EXPLORE_URL = "https://a5mos.vercel.app/peach";

export const ENTITLEMENTS: Record<
  EntitlementId,
  { id: EntitlementId; label: string; description: string }
> = {
  "peach.premium_scenes": {
    id: "peach.premium_scenes",
    label: "Premium Scenes & Effects",
    description: "Aurora, Pulse and Notorious shader scenes plus Beat Orbit edge lighting.",
  },
  "peach.advanced_visualizer": {
    id: "peach.advanced_visualizer",
    label: "Advanced Audio Visualizer",
    description: "Per-band Bass/Mid/High EQ controls and output device selection.",
  },
  "peach.multi_monitor": {
    id: "peach.multi_monitor",
    label: "Multi-Monitor Experiences",
    description: "Assign Desktop Wallpaper and atmospheric stages across secondary displays.",
  },
  "peach.scene_studio": {
    id: "peach.scene_studio",
    label: "Atmos Scene Studio",
    description: "Full Scene Studio workspace and live preset tuning.",
  },
  "peach.advanced_widgets": {
    id: "peach.advanced_widgets",
    label: "Advanced Widgets & Layouts",
    description: "Audio Waveform, Scene Switcher, Personal Quote, Lyrics Sync, Weather, Calendar, System HUD, and Battery widgets.",
  },
  "peach.theme_studio": {
    id: "peach.theme_studio",
    label: "Complete Theme Studio",
    description: "Create, import, and export custom .atmos.json themes.",
  },
};

export const FREE_SCENES: ReadonlySet<SceneId> = new Set<SceneId>(["drift", "still", "focus"]);
export const PEACH_SCENES: ReadonlySet<SceneId> = new Set<SceneId>(["aurora", "pulse", "notorious"]);

export const FREE_WIDGETS: ReadonlySet<WidgetKind> = new Set<WidgetKind>([
  "now-playing",
  "album-artwork",
  "ambient-clock",
  "focus-timer",
]);

export function getEdition(snapshot: AppSnapshot | null | undefined): Edition {
  const lic = snapshot?.license;
  if (
    lic?.edition === "peach" &&
    (lic.status === "activated" || lic.status === "offline-grace")
  ) {
    return "peach";
  }
  return "free";
}

export function hasEntitlement(
  snapshot: AppSnapshot | null | undefined,
  entitlement: EntitlementId,
): boolean {
  if (getEdition(snapshot) !== "peach") {
    return false;
  }
  return Boolean(snapshot?.license?.entitlements.includes(entitlement));
}

export function isSceneUnlocked(
  snapshot: AppSnapshot | null | undefined,
  sceneId: SceneId,
): boolean {
  if (FREE_SCENES.has(sceneId)) return true;
  return hasEntitlement(snapshot, "peach.premium_scenes");
}

export function isWidgetUnlocked(
  snapshot: AppSnapshot | null | undefined,
  kind: WidgetKind,
): boolean {
  if (FREE_WIDGETS.has(kind)) return true;
  return hasEntitlement(snapshot, "peach.advanced_widgets");
}
