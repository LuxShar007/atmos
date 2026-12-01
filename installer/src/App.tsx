import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Check, FolderOpen, Minus, Play, Sparkles, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { InstallerIntro } from "@/components/InstallerIntro";

interface SetupDefaults {
  version: string;
  defaultInstallDir: string;
  hasEmbeddedPayload: boolean;
  webview2Ready: boolean;
}

interface InstallProgressPayload {
  percent: number;
  stage: string;
}

type SetupStep = "configure" | "installing" | "complete" | "error";

const isTauri = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export function App() {
  const [introDone, setIntroDone] = useState(false);
  const [step, setStep] = useState<SetupStep>("configure");
  const [version, setVersion] = useState("0.1.0");
  const [installDir, setInstallDir] = useState("C:\\Users\\Default\\AppData\\Local\\Atmos");
  const [desktopShortcut, setDesktopShortcut] = useState(true);
  const [startMenuShortcut, setStartMenuShortcut] = useState(true);
  const [launchOnStartup, setLaunchOnStartup] = useState(false);
  const [webview2Ready, setWebview2Ready] = useState(true);
  const [progressPct, setProgressPct] = useState(0);
  const [progressStage, setProgressStage] = useState("Preparing installation...");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [installedExePath, setInstalledExePath] = useState<string | null>(null);

  useEffect(() => {
    if (!isTauri()) return;
    void invoke<SetupDefaults>("get_setup_defaults")
      .then((defaults) => {
        setVersion(defaults.version);
        setInstallDir(defaults.defaultInstallDir);
        setWebview2Ready(defaults.webview2Ready);
      })
      .catch(() => {});

    let unlisten: (() => void) | undefined;
    void listen<InstallProgressPayload>("setup://progress", (event) => {
      setProgressPct(event.payload.percent);
      setProgressStage(event.payload.stage);
    }).then((fn) => {
      unlisten = fn;
    });

    return () => {
      unlisten?.();
    };
  }, []);

  const handleBrowseFolder = async () => {
    if (!isTauri()) return;
    const picked = await invoke<string | null>("pick_install_folder", {
      currentDir: installDir,
    }).catch(() => null);
    if (picked) {
      setInstallDir(picked);
    }
  };

  const handleInstall = async () => {
    setStep("installing");
    setErrorMessage(null);
    setProgressPct(8);
    setProgressStage("Preparing Atmos installation...");

    if (!isTauri()) {
      // Preview fallback outside Tauri desktop runtime
      setProgressPct(100);
      setProgressStage("Installation complete");
      setStep("complete");
      return;
    }

    try {
      const exePath = await invoke<string>("run_install", {
        options: {
          installDir,
          desktopShortcut,
          startMenuShortcut,
          launchOnStartup,
        },
      });
      setInstalledExePath(exePath);
      setProgressPct(100);
      setStep("complete");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
      setStep("error");
    }
  };

  const handleLaunchAtmos = async () => {
    if (isTauri() && installedExePath) {
      await invoke("launch_installed_app", { exePath: installedExePath }).catch(() => {});
      await getCurrentWindow().close();
    }
  };

  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-[#09090B] text-[#F5F5F7]">
      {!introDone && <InstallerIntro onComplete={() => setIntroDone(true)} />}

      {/* Ambient violet glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 h-64 w-[520px] -translate-x-1/2 rounded-full bg-[#7C5CFF]/22 blur-[100px]"
      />

      {/* Custom Titlebar */}
      <header
        data-tauri-drag-region
        className="relative z-10 flex h-11 shrink-0 items-center justify-between border-b border-white/8 px-4"
      >
        <div data-tauri-drag-region className="flex items-center gap-2 text-xs font-medium text-white/80">
          <Sparkles className="h-3.5 w-3.5 text-[#B8A9FF]" />
          <span className="tracking-[0.14em]">ATMOS SETUP</span>
          <span className="text-white/40">v{version}</span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => isTauri() && void getCurrentWindow().minimize()}
            className="rounded-lg p-1.5 text-white/55 transition hover:bg-white/8 hover:text-white"
            aria-label="Minimize installer"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => isTauri() && void getCurrentWindow().close()}
            className="rounded-lg p-1.5 text-white/55 transition hover:bg-red-500/20 hover:text-red-200"
            aria-label="Close installer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex flex-1 flex-col justify-between p-6">
        <AnimatePresence mode="wait">
          {step === "configure" && (
            <motion.div
              key="configure"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-1 flex-col justify-between"
            >
              <div className="space-y-5">
                <div>
                  <h1 className="text-2xl font-semibold tracking-tight text-white">
                    Install Atmos for Windows
                  </h1>
                  <p className="mt-1 text-xs text-white/60">
                    Windows x64 · WebView2 {webview2Ready ? "detected" : "recommended"}
                  </p>
                </div>

                <div className="setup-glass space-y-4 rounded-2xl p-4">
                  <div>
                    <label className="block text-xs font-medium text-white/75">
                      Destination Folder
                    </label>
                    <div className="mt-2 flex items-center gap-2">
                      <input
                        type="text"
                        value={installDir}
                        onChange={(e) => setInstallDir(e.target.value)}
                        className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white outline-none focus:border-[#7C5CFF]"
                      />
                      <button
                        type="button"
                        onClick={() => void handleBrowseFolder()}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-white/10 bg-white/6 px-3 py-2 text-xs font-medium text-white/85 transition hover:bg-white/12"
                      >
                        <FolderOpen className="h-3.5 w-3.5" />
                        Browse
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2.5 border-t border-white/8 pt-3 text-xs">
                    <OptionCheckbox
                      label="Create Desktop shortcut"
                      checked={desktopShortcut}
                      onChange={setDesktopShortcut}
                    />
                    <OptionCheckbox
                      label="Create Start Menu shortcut"
                      checked={startMenuShortcut}
                      onChange={setStartMenuShortcut}
                    />
                    <OptionCheckbox
                      label="Launch Atmos when Windows starts"
                      checked={launchOnStartup}
                      onChange={setLaunchOnStartup}
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-4">
                <span className="text-[11px] text-white/45">Mozilla Public License 2.0</span>
                <button
                  type="button"
                  onClick={() => void handleInstall()}
                  className="rounded-xl bg-[#7C5CFF] px-6 py-2.5 text-xs font-semibold text-white shadow-[0_10px_28px_-6px_rgba(124,92,255,0.7)] transition hover:brightness-110"
                >
                  Install Atmos
                </button>
              </div>
            </motion.div>
          )}

          {step === "installing" && (
            <motion.div
              key="installing"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="flex flex-1 flex-col justify-center space-y-6"
            >
              <div>
                <h1 className="text-2xl font-semibold text-white">Installing Atmos</h1>
                <p className="mt-1.5 text-xs text-white/65">{progressStage}</p>
              </div>

              <div className="setup-glass space-y-3 rounded-2xl p-5">
                <div className="flex items-center justify-between text-xs text-white/75">
                  <span>Progress</span>
                  <span>{progressPct}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <motion.div
                    className="h-full rounded-full bg-gradient-to-r from-[#7C5CFF] to-[#B8A9FF]"
                    initial={{ width: "0%" }}
                    animate={{ width: `${progressPct}%` }}
                    transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                  />
                </div>
                <div className="truncate text-[11px] text-white/45">{installDir}</div>
              </div>
            </motion.div>
          )}

          {step === "complete" && (
            <motion.div
              key="complete"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex flex-1 flex-col justify-between"
            >
              <div className="flex flex-1 flex-col items-center justify-center text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#7C5CFF]/40 bg-[#7C5CFF]/20 text-[#B8A9FF]">
                  <Check className="h-6 w-6" />
                </div>
                <h1 className="mt-4 text-2xl font-semibold text-white">Atmos is ready</h1>
                <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-white/60">
                  Installed to {installDir}. You can launch Atmos now or open it anytime from the
                  Start Menu.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => isTauri() && void getCurrentWindow().close()}
                  className="rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-medium text-white/80 transition hover:bg-white/10"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => void handleLaunchAtmos()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#7C5CFF] px-5 py-2.5 text-xs font-semibold text-white shadow-[0_10px_28px_-6px_rgba(124,92,255,0.7)] transition hover:brightness-110"
                >
                  <Play className="h-3.5 w-3.5" />
                  Launch Atmos
                </button>
              </div>
            </motion.div>
          )}

          {step === "error" && (
            <motion.div
              key="error"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex flex-1 flex-col justify-between"
            >
              <div className="space-y-4">
                <h1 className="text-2xl font-semibold text-white">Installation Failed</h1>
                <div className="rounded-2xl border border-red-400/25 bg-red-500/10 p-4 text-xs leading-relaxed text-red-200">
                  {errorMessage ?? "Unable to complete installation."}
                </div>
              </div>
              <div className="flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setStep("configure")}
                  className="rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-medium text-white/85 hover:bg-white/10"
                >
                  Back
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}

function OptionCheckbox({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2.5 text-white/80">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-3.5 w-3.5 accent-[#7C5CFF]"
      />
      <span>{label}</span>
    </label>
  );
}
