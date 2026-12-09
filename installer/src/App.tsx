import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  Check,
  FolderOpen,
  Minus,
  Play,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { AtmosMark } from "@/components/AtmosMark";
import { InstallerIntro } from "@/components/InstallerIntro";

interface SetupDefaults {
  version: string;
  publisher: string;
  mode: "install" | "uninstall";
  defaultInstallDir: string;
  existingInstallDir: string | null;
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
  const [mode, setMode] = useState<"install" | "uninstall">("install");
  const [step, setStep] = useState<SetupStep>("configure");
  const [version, setVersion] = useState("1.1.0");
  const [publisher, setPublisher] = useState("A5mos Studio");
  const [installDir, setInstallDir] = useState("C:\\Users\\Default\\AppData\\Local\\Atmos");
  const [existingInstallDir, setExistingInstallDir] = useState<string | null>(null);
  const [desktopShortcut, setDesktopShortcut] = useState(true);
  const [startMenuShortcut, setStartMenuShortcut] = useState(true);
  const [launchOnStartup, setLaunchOnStartup] = useState(false);
  const [removeUserData, setRemoveUserData] = useState(false);
  const [webview2Ready, setWebview2Ready] = useState(true);
  const [progressPct, setProgressPct] = useState(0);
  const [progressStage, setProgressStage] = useState("Preparing...");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [installedExePath, setInstalledExePath] = useState<string | null>(null);

  useEffect(() => {
    if (!isTauri()) return;
    void invoke<SetupDefaults>("get_setup_defaults")
      .then((defaults) => {
        setVersion(defaults.version);
        setPublisher(defaults.publisher || "A5mos Studio");
        setMode(defaults.mode === "uninstall" ? "uninstall" : "install");
        setExistingInstallDir(defaults.existingInstallDir);
        setInstallDir(defaults.existingInstallDir ?? defaults.defaultInstallDir);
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

  const handleUninstall = async () => {
    setStep("installing");
    setErrorMessage(null);
    setProgressPct(10);
    setProgressStage("Preparing to remove Atmos...");

    if (!isTauri()) {
      setProgressPct(100);
      setProgressStage("Atmos has been uninstalled");
      setStep("complete");
      return;
    }

    try {
      await invoke("run_uninstall_ui", { removeUserData });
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

  const isUninstall = mode === "uninstall";

  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-[#000000] text-[#F5F5F7]">
      {!introDone && !isUninstall && <InstallerIntro onComplete={() => setIntroDone(true)} />}

      <div aria-hidden="true" className="setup-watermark"><AtmosMark className="h-full w-full" variant="white" /></div>

      {/* Ambient glow */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -top-24 left-1/2 h-64 w-[520px] -translate-x-1/2 rounded-full blur-[100px] ${
          isUninstall ? "bg-rose-500/18" : "bg-[#7C5CFF]/24"
        }`}
      />

      {/* Custom Titlebar */}
      <header
        data-tauri-drag-region
        className="relative z-10 flex h-11 shrink-0 items-center justify-between border-b border-white/8 px-4"
      >
        <div
          data-tauri-drag-region
          className="flex items-center gap-2 text-xs font-medium text-white/85"
        >
          {isUninstall ? (
            <Trash2 className="h-3.5 w-3.5 text-rose-300" />
          ) : (
            <AtmosMark className="h-3.5 w-3.5 shrink-0" />
          )}
          <span className="tracking-[0.14em]">
            {isUninstall ? "ATMOS UNINSTALL" : "ATMOS SETUP"}
          </span>
          <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] text-white/60">
            v{version}
          </span>
          <span className="text-[11px] text-white/40">· {publisher}</span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => isTauri() && void getCurrentWindow().minimize()}
            className="rounded-lg p-1.5 text-white/55 transition hover:bg-white/8 hover:text-white"
            aria-label="Minimize window"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => isTauri() && void getCurrentWindow().close()}
            className="rounded-lg p-1.5 text-white/55 transition hover:bg-red-500/20 hover:text-red-200"
            aria-label="Close window"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex flex-1 flex-col justify-between p-6">
        <AnimatePresence mode="wait">
          {step === "configure" && !isUninstall && (
            <motion.div
              key="configure-install"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-1 flex-col justify-between"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h1 className="text-2xl font-semibold tracking-tight text-white">
                      {existingInstallDir ? "Update Atmos for Windows" : "Install Atmos for Windows"}
                    </h1>
                    <p className="mt-1 text-xs text-white/60">
                      {publisher} · Windows x64 · WebView2 {webview2Ready ? "detected" : "recommended"}
                    </p>
                  </div>
                  {existingInstallDir && (
                    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-500/12 px-2.5 py-1 text-[10px] font-medium text-emerald-200">
                      <ShieldCheck className="h-3 w-3" />
                      Settings &amp; license preserved
                    </span>
                  )}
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
                        className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-white/10 bg-white/6 px-3 py-2 text-xs font-medium text-white/85 transition hover:bg-white/12"
                      >
                        <FolderOpen className="h-3.5 w-3.5" />
                        Browse
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 border-t border-white/8 pt-3 text-xs sm:grid-cols-2">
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
                <span className="text-[11px] text-white/45">
                  {publisher} · Mozilla Public License 2.0
                </span>
                <button
                  type="button"
                  onClick={() => void handleInstall()}
                  className="cursor-pointer rounded-xl bg-[#7C5CFF] px-6 py-2.5 text-xs font-semibold text-white shadow-[0_10px_28px_-6px_rgba(124,92,255,0.7)] transition hover:brightness-110"
                >
                  {existingInstallDir ? "Update Atmos" : "Install Atmos"}
                </button>
              </div>
            </motion.div>
          )}

          {step === "configure" && isUninstall && (
            <motion.div
              key="configure-uninstall"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-1 flex-col justify-between"
            >
              <div className="space-y-4">
                <div>
                  <h1 className="text-2xl font-semibold tracking-tight text-white">
                    Uninstall Atmos
                  </h1>
                  <p className="mt-1 text-xs text-white/60">
                    Remove Atmos v{version} and Windows shortcuts from this computer.
                  </p>
                </div>

                <div className="setup-glass space-y-4 rounded-2xl p-4">
                  <div>
                    <div className="text-[11px] font-medium text-white/60">Installed Location</div>
                    <div className="mt-1 truncate rounded-xl border border-white/8 bg-black/35 px-3 py-2 text-xs text-white/85">
                      {installDir}
                    </div>
                  </div>

                  <div className="space-y-2 border-t border-white/8 pt-3 text-xs">
                    <OptionCheckbox
                      label="Also remove saved settings, scenes, and Atmos Peach license data"
                      checked={removeUserData}
                      onChange={setRemoveUserData}
                    />
                    <p className="pl-6 text-[11px] text-white/45">
                      Leave unchecked if you plan to reinstall Atmos later without losing preferences.
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-4">
                <button
                  type="button"
                  onClick={() => isTauri() && void getCurrentWindow().close()}
                  className="cursor-pointer rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-medium text-white/80 transition hover:bg-white/10"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleUninstall()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-rose-600 px-5 py-2.5 text-xs font-semibold text-white shadow-[0_10px_28px_-6px_rgba(225,29,72,0.6)] transition hover:bg-rose-500"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Uninstall Atmos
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
                <h1 className="text-2xl font-semibold text-white">
                  {isUninstall ? "Uninstalling Atmos" : "Installing Atmos"}
                </h1>
                <p className="mt-1.5 text-xs text-white/65">{progressStage}</p>
              </div>

              <div className="setup-glass space-y-3 rounded-2xl p-5">
                <div className="flex items-center justify-between text-xs text-white/75">
                  <span>Progress</span>
                  <span className="tabular-nums">{progressPct}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <motion.div
                    className={`h-full rounded-full ${
                      isUninstall
                        ? "bg-gradient-to-r from-rose-500 to-rose-300"
                        : "bg-gradient-to-r from-[#7C5CFF] to-[#B8A9FF]"
                    }`}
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
                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-2xl border ${
                    isUninstall
                      ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-300"
                      : "border-[#7C5CFF]/40 bg-[#7C5CFF]/20 text-[#B8A9FF]"
                  }`}
                >
                  <Check className="h-6 w-6" />
                </div>
                <h1 className="mt-4 text-2xl font-semibold text-white">
                  {isUninstall ? "Atmos has been removed" : "Atmos is ready"}
                </h1>
                <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-white/60">
                  {isUninstall
                    ? "Application files, shortcuts, and Windows startup entries were removed cleanly."
                    : `Installed to ${installDir}. You can launch Atmos now or open it anytime from the Start Menu.`}
                </p>
              </div>

              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => isTauri() && void getCurrentWindow().close()}
                  className="cursor-pointer rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-medium text-white/80 transition hover:bg-white/10"
                >
                  Close
                </button>
                {!isUninstall && (
                  <button
                    type="button"
                    onClick={() => void handleLaunchAtmos()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C5CFF] px-5 py-2.5 text-xs font-semibold text-white shadow-[0_10px_28px_-6px_rgba(124,92,255,0.7)] transition hover:brightness-110"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Launch Atmos
                  </button>
                )}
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
                <h1 className="text-2xl font-semibold text-white">
                  {isUninstall ? "Uninstall Failed" : "Installation Failed"}
                </h1>
                <div className="rounded-2xl border border-red-400/25 bg-red-500/10 p-4 text-xs leading-relaxed text-red-200">
                  {errorMessage ?? "Unable to complete operation."}
                </div>
              </div>
              <div className="flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setStep("configure")}
                  className="cursor-pointer rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-medium text-white/85 hover:bg-white/10"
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
