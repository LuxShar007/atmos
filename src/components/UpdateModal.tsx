import { Download, RefreshCw, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { updaterService, useUpdaterState } from "@/services/updaterService";

export function UpdateModal() {
  const state = useUpdaterState();
  const isOpen =
    !state.dismissed &&
    (state.status === "available" ||
      state.status === "downloading" ||
      state.status === "installing" ||
      (state.status === "error" && state.availableVersion !== null));

  const isBusy = state.status === "downloading" || state.status === "installing";

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label="Software Update"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-md rounded-2xl border border-white/12 bg-[#121216]/95 p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-[15px] font-semibold text-white">
                  Atmos {state.availableVersion} is available
                </h2>
                <p className="mt-1 text-[12px] text-white/60">
                  Installed: v{state.currentVersion} · Available: v{state.availableVersion}
                </p>
              </div>
              {!isBusy && (
                <button
                  type="button"
                  onClick={() => updaterService.dismissPrompt()}
                  className="rounded-lg p-1.5 text-white/50 transition hover:bg-white/8 hover:text-white"
                  aria-label="Close update prompt"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {state.releaseNotes && (
              <div className="mt-4 max-h-44 overflow-y-auto rounded-xl border border-white/8 bg-black/30 p-3 text-[12px] leading-relaxed whitespace-pre-wrap text-white/75">
                {state.releaseNotes}
              </div>
            )}

            {(state.status === "downloading" || state.status === "installing") && (
              <div className="mt-4 space-y-2">
                <div className="flex items-center justify-between text-[12px] text-white/75">
                  <span>
                    {state.status === "installing"
                      ? "Installing update and restarting..."
                      : "Downloading update..."}
                  </span>
                  <span>
                    {state.downloadProgressPct !== null ? `${state.downloadProgressPct}%` : ""}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-[var(--atmos-accent)] transition-all duration-150"
                    style={{ width: `${state.downloadProgressPct ?? 12}%` }}
                  />
                </div>
              </div>
            )}

            {state.status === "error" && state.errorMessage && (
              <div className="mt-4 rounded-xl border border-red-400/25 bg-red-500/10 px-3 py-2.5 text-[12px] text-red-200">
                {state.errorMessage}
              </div>
            )}

            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => updaterService.dismissPrompt()}
                className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-[12px] font-medium text-white/75 transition hover:bg-white/10 disabled:opacity-45"
              >
                Remind me later
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void updaterService.installAndRestart()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--atmos-accent)] px-4 py-2 text-[12px] font-semibold text-white transition hover:brightness-110 disabled:opacity-60"
              >
                {isBusy ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                Install and restart
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
