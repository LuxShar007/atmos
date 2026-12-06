import { useCallback, useEffect, useState } from "react";
import { Clock3, Sparkles } from "lucide-react";
import { GlassSurface } from "@/components/GlassSurface";
import { isSceneUnlocked } from "@/lib/entitlements";
import type { AppSnapshot, SceneId } from "@/types/contracts";
import { getSessionRecipe } from "@/lib/smartSessions";

const STORAGE_KEY = "atmos.smart-sessions.enabled";

interface SmartSessionsCardProps {
  snapshot: AppSnapshot;
  onSelectScene: (sceneId: SceneId) => void;
  onUpdateSceneOptions: (patch: {
    intensity?: number;
    speed?: number;
    albumArtTint?: boolean;
  }) => void;
}


function readEnabled() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export function SmartSessionsCard({
  snapshot,
  onSelectScene,
  onUpdateSceneOptions,
}: SmartSessionsCardProps) {
  const [enabled, setEnabled] = useState(readEnabled);
  const [now, setNow] = useState(() => new Date());
  const recipe = getSessionRecipe(snapshot, now);

  const applyRecipe = useCallback(() => {
    const next = getSessionRecipe(snapshot);
    if (!isSceneUnlocked(snapshot, next.sceneId)) return;
    const sceneChanged = snapshot.scene.activeSceneId !== next.sceneId;
    const optionsChanged =
      Math.abs(snapshot.scene.intensity - next.intensity) > 0.03 ||
      Math.abs((snapshot.scene.speed ?? 1) - next.speed) > 0.03 ||
      snapshot.scene.albumArtTint !== next.albumArtTint;
    if (sceneChanged) onSelectScene(next.sceneId);
    if (sceneChanged || optionsChanged) {
      onUpdateSceneOptions({
        intensity: next.intensity,
        speed: next.speed,
        albumArtTint: next.albumArtTint,
      });
    }
  }, [snapshot, onSelectScene, onUpdateSceneOptions]);

  useEffect(() => {
    const clockInterval = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(clockInterval);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    // Defer the first application to an event-loop turn so React's effect does
    // not synchronously trigger scene updates during the commit phase.
    const initialApply = window.setTimeout(applyRecipe, 0);
    const interval = window.setInterval(applyRecipe, 60_000);
    return () => {
      window.clearTimeout(initialApply);
      window.clearInterval(interval);
    };
  }, [enabled, applyRecipe]);

  const toggle = () => {
    const next = !enabled;
    setEnabled(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, String(next));
    } catch {
      // Smart Sessions still works for this app session if storage is unavailable.
    }
  };

  return (
    <GlassSurface className="space-y-4 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="rounded-xl border border-[rgba(var(--atmos-accent-rgb),0.25)] bg-[rgba(var(--atmos-accent-rgb),0.1)] p-2">
            <Sparkles className="h-4 w-4 text-[var(--atmos-highlight)]" />
          </div>
          <div>
            <div className="text-[13px] font-semibold text-[var(--atmos-text-primary)]">Smart Sessions</div>
            <p className="mt-1 max-w-xl text-[11px] leading-relaxed text-[var(--atmos-text-secondary)]">
              Let Atmos adapt your scene to the time of day and active audio-reactive mode. Runs locally, checks once per minute, and never needs a cloud connection.
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          onClick={toggle}
          className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-[11px] font-medium transition-colors ${
            enabled
              ? "border-[rgba(var(--atmos-accent-rgb),0.55)] bg-[rgba(var(--atmos-accent-rgb),0.14)] text-white"
              : "border-white/10 bg-white/[0.035] text-[var(--atmos-text-secondary)]"
          }`}
        >
          <span className={`h-2 w-2 rounded-full ${enabled ? "bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.8)]" : "bg-white/30"}`} />
          {enabled ? "Enabled" : "Enable"}
        </button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-black/15 px-4 py-3">
        <div>
          <div className="flex items-center gap-2 text-[12px] font-semibold text-white">
            <Clock3 className="h-3.5 w-3.5 text-[var(--atmos-highlight)]" />
            {recipe.label}
          </div>
          <p className="mt-1 text-[10px] text-[var(--atmos-text-secondary)]">{recipe.description}</p>
        </div>
        <span className="text-[10px] tabular-nums text-[var(--atmos-text-muted)]">
          {now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
        </span>
      </div>
      {enabled && (
        <p className="text-[10px] text-[var(--atmos-text-muted)]">
          Smart Sessions will update the scene automatically. Your manual scene selection remains untouched while this is disabled.
        </p>
      )}
    </GlassSurface>
  );
}
