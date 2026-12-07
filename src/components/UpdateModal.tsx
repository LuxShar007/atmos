import { useEffect } from "react";
import { AlertCircle, Download, RefreshCw, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { AtmosMark } from "@/components/AtmosMark";
import { updaterService, useUpdaterState } from "@/services/updaterService";

function formatMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function UpdateModal() {
  const state = useUpdaterState();
  const isOpen =
    !state.dismissed &&
    (state.status === "available" ||
      state.status === "downloading" ||
      state.status === "installing" ||
      (state.status === "error" && state.availableVersion !== null));

  const isBusy = state.status === "downloading" || state.status === "installing";

  useEffect(() => {
    if (!isOpen || isBusy) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        updaterService.dismissPrompt();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, isBusy]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="atmos-update-dialog-title"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="relative w-full max-w-md overflow-hidden rounded-2xl border border-white/12 bg-[#111116]/95 p-5 shadow-[0_28px_80px_-20px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(255,255,255,0.08)]"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-16 left-1/2 h-32 w-64 -translate-x-1/2 rounded-full bg-[var(--atmos-accent)]/20 blur-3xl"
            />

            <div className="relative flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#14141A]">
                  <AtmosMark className="h-4 w-4 shrink-0" />
                </div>
                <div>
                  <h2 id="atmos-update-dialog-title" className="text-[15px] font-semibold text-white">
                    Update Available — v{state.availableVersion}
                  </h2>
                  <p className="mt-0.5 text-[12px] text-white/60">
                    Current: v{state.currentVersion} → New: v{state.availableVersion}
                  </p>
                </div>
              </div>
              {!isBusy && (
                <button
                  type="button"
                  onClick={() => updaterService.dismissPrompt()}
                  className="rounded-lg p-1.5 text-white/50 transition hover:bg-white/8 hover:text-white"
                  aria-label="Close update dialog"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {state.releaseNotes && (
              <div className="relative mt-4 max-h-44 overflow-y-auto rounded-xl border border-white/8 bg-black/35 p-3.5 text-[12px] leading-relaxed whitespace-pre-wrap text-white/75">
                {state.releaseNotes}
              </div>
            )}

            {(state.status === "downloading" || state.status === "installing") && (
              <div className="relative mt-4 space-y-2 rounded-xl border border-white/8 bg-black/25 p-3">
                <div className="flex items-center justify-between text-[12px] text-white/80">
                  <span>
                    {state.status === "installing"
                      ? "Installing update and restarting..."
                      : "Downloading update..."}
                  </span>
                  <span className="tabular-nums text-white/65">
                    {state.totalBytes
                      ? `${formatMb(state.downloadedBytes)} / ${formatMb(state.totalBytes)} (${state.downloadProgressPct ?? 0}%)`
                      : state.downloadProgressPct !== null
                        ? `${state.downloadProgressPct}%`
                        : ""}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[var(--atmos-accent)] to-[var(--atmos-highlight)] transition-all duration-150"
                    style={{ width: `${state.downloadProgressPct ?? 10}%` }}
                  />
                </div>
              </div>
            )}

            {state.status === "error" && state.errorMessage && (
              <div
                role="alert"
                className="relative mt-4 flex items-start gap-2 rounded-xl border border-red-400/25 bg-red-500/10 px-3 py-2.5 text-[12px] text-red-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
                <span>{state.errorMessage}</span>
              </div>
            )}

            <div className="relative mt-5 flex items-center justify-end gap-2.5">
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
                {state.status === "error" ? "Retry update" : "Install and restart"}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
