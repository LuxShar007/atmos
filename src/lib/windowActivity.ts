import type { WindowVisibilityPayload } from "@/types/contracts";

type VisibilityListener = (visible: boolean) => void;

const windowVisibilityState = new Map<string, boolean>();
const listeners = new Map<string, Set<VisibilityListener>>();

export function getCurrentWindowLabel(): string {
  if (typeof window === "undefined") {
    return "main";
  }
  const params = new URLSearchParams(window.location.search);
  const w = params.get("window");
  if (w === "companion") return "companion";
  if (w === "wallpaper") return "wallpaper";
  if (w === "lockscreen") return "lockscreen";
  if (w === "ai") return "ai";
  return "main";
}

export function publishWindowVisibility(payload: WindowVisibilityPayload): void {
  const effectiveVisible = payload.visible && !payload.minimized;
  windowVisibilityState.set(payload.window, effectiveVisible);
  const windowListeners = listeners.get(payload.window);
  if (!windowListeners) return;
  for (const listener of windowListeners) {
    listener(effectiveVisible);
  }
}

export function isWindowActive(windowLabel = getCurrentWindowLabel()): boolean {
  const docHidden = typeof document !== "undefined" && document.visibilityState === "hidden";
  if (docHidden) {
    return false;
  }
  const tracked = windowVisibilityState.get(windowLabel);
  return tracked ?? true;
}

export function subscribeWindowVisibility(
  windowLabel: string,
  listener: VisibilityListener,
): () => void {
  let set = listeners.get(windowLabel);
  if (!set) {
    set = new Set<VisibilityListener>();
    listeners.set(windowLabel, set);
  }
  set.add(listener);

  const handleDocVisibility = () => {
    listener(isWindowActive(windowLabel));
  };

  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", handleDocVisibility);
  }

  return () => {
    set.delete(listener);
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", handleDocVisibility);
    }
  };
}
