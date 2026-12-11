import { useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { LoaderCircle } from "lucide-react";
import { AtmosAIPage } from "@/features/ai/AtmosAIPage";
import { useAtmosApp } from "@/hooks/useAtmosApp";
import { useWindowSuspended } from "@/hooks/useHardwareCapabilities";

/**
 * Dedicated transparent, always-on-top AI surface.
 * The app state and action handlers are shared with the main Atmos window;
 * this view owns only its floating presentation.
 */
export function AtmosAIFloatingView() {
  const windowSuspended = useWindowSuspended();
  const {
    snapshot,
    loading,
    setScene,
    updateSceneOptions,
    toggleWallpaper,
    chooseTheme,
    selectMode,
    controlMedia,
    updateSettings,
  } = useAtmosApp();

  useEffect(() => {
    document.body.classList.remove("atmos-main-body", "atmos-companion-body");
    document.body.classList.add("atmos-ai-body");
    return () => {
      document.body.classList.remove("atmos-ai-body");
    };
  }, []);

  const close = () => {
    void invoke("toggle_ai_window", { visible: false }).catch(() => {});
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        void invoke("toggle_ai_window", { visible: false }).catch(() => {});
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  if (loading || !snapshot) {
    return (
      <div className="atmos-ai-window-loading flex h-screen w-screen items-center justify-center bg-transparent">
        <LoaderCircle className="h-5 w-5 animate-spin text-white/55" />
      </div>
    );
  }

  return (
    <AtmosAIPage
      active={!windowSuspended}
      reducedMotion={snapshot.settings.reducedMotion}
      snapshot={snapshot}
      onSelectScene={(id) => void setScene(id)}
      onUpdateSceneOptions={updateSceneOptions}
      onToggleWallpaper={toggleWallpaper}
      onSelectTheme={chooseTheme}
      onSelectMode={selectMode}
      onControlMedia={controlMedia}
      onUpdateSettings={updateSettings}
      presentation="floating"
      onClose={close}
    />
  );
}
