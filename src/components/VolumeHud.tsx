import { Volume1, Volume2, VolumeX } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useVolumeHudVisibility } from "@/lib/volumeStore";

interface VolumeHudProps {
  enabled?: boolean;
  reducedMotion?: boolean;
  suspended?: boolean;
  accentHex?: string;
  highlightHex?: string;
}

/**
 * Compact floating Atmos Volume HUD triggered by Windows audio endpoint changes
 * (hardware volume keys, mute key, headset wheel, or in-app controls).
 */
export function VolumeHud({
  enabled = true,
  reducedMotion = false,
  suspended = false,
  accentHex = "#7C5CFF",
  highlightHex = "#A56BFF",
}: VolumeHudProps) {
  const { volume, visible } = useVolumeHudVisibility(enabled && !suspended, 2200);
  const pct = volume.muted ? 0 : Math.max(0, Math.min(100, volume.levelPercent));

  const Icon = volume.muted || pct === 0 ? VolumeX : pct < 50 ? Volume1 : Volume2;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="atmos-volume-hud"
          role="status"
          aria-live="polite"
          aria-label={volume.muted ? "Volume muted" : `Volume ${pct}%`}
          initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 14, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.97 }}
          transition={{ duration: reducedMotion ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="pointer-events-none fixed bottom-8 left-1/2 z-50 flex w-[256px] -translate-x-1/2 items-center gap-3 rounded-2xl border border-white/14 bg-[#0D0D13]/92 px-3.5 py-2.5 shadow-[0_20px_50px_-12px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.12)]"
        >
          <div
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl"
            style={{ backgroundColor: `${accentHex}26`, color: highlightHex }}
          >
            <Icon className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center justify-between text-[11px] font-medium">
              <span className="text-white/80">{volume.muted ? "Muted" : "Volume"}</span>
              <span className="font-mono tabular-nums text-white">{pct}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                style={{ width: `${pct}%` }}
                className="h-full rounded-full transition-[width] duration-150"
                style={{
                  background: volume.muted
                    ? "rgba(255,255,255,.3)"
                    : `linear-gradient(90deg, ${accentHex}, ${highlightHex})`,
                }}
              />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
