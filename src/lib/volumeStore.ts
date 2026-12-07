import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { getSystemVolume, isDesktopRuntime, setSystemVolume } from "@/services/tauriBridge";
import type { SystemVolumeState } from "@/types/contracts";

const DEFAULT_VOLUME: SystemVolumeState = {
  levelPercent: 50,
  muted: false,
  available: false,
};

let currentVolume: SystemVolumeState = DEFAULT_VOLUME;
const subscribers = new Set<(state: SystemVolumeState, isChangeEvent: boolean) => void>();
let unlistenPromise: Promise<() => void> | null = null;
let initialized = false;

function ensureListener(): void {
  if (initialized || !isDesktopRuntime()) return;
  initialized = true;

  void getSystemVolume()
    .then((initial) => {
      currentVolume = initial;
      for (const cb of subscribers) cb(initial, false);
    })
    .catch(() => {});

  unlistenPromise = listen<SystemVolumeState>("atmos://volume-changed", (event) => {
    currentVolume = event.payload;
    for (const cb of subscribers) cb(event.payload, true);
  });
}

export function subscribeSystemVolume(
  cb: (state: SystemVolumeState, isChangeEvent: boolean) => void,
): () => void {
  subscribers.add(cb);
  ensureListener();
  return () => {
    subscribers.delete(cb);
    if (subscribers.size === 0 && unlistenPromise) {
      const p = unlistenPromise;
      unlistenPromise = null;
      initialized = false;
      void p.then((unlisten) => unlisten()).catch(() => {});
    }
  };
}

export async function updateMasterVolume(
  levelPercent?: number,
  muted?: boolean,
): Promise<SystemVolumeState> {
  const next = await setSystemVolume(levelPercent, muted);
  currentVolume = next;
  for (const cb of subscribers) cb(next, true);
  return next;
}

export function useSystemVolume(): SystemVolumeState {
  const [volume, setVolume] = useState<SystemVolumeState>(() => currentVolume);

  useEffect(() => {
    return subscribeSystemVolume((next) => {
      setVolume(next);
    });
  }, []);

  return volume;
}

export function useVolumeHudVisibility(
  enabled: boolean,
  autoDismissMs = 2200,
): { volume: SystemVolumeState; visible: boolean } {
  const [volume, setVolume] = useState<SystemVolumeState>(() => currentVolume);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!enabled) {
      const hideId = window.setTimeout(() => setVisible(false), 0);
      return () => window.clearTimeout(hideId);
    }
    let timerId: number | null = null;
    const unsub = subscribeSystemVolume((next, isChangeEvent) => {
      setVolume(next);
      if (!isChangeEvent) return;
      setVisible(true);
      if (timerId !== null) window.clearTimeout(timerId);
      timerId = window.setTimeout(() => setVisible(false), autoDismissMs);
    });
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
      unsub();
    };
  }, [enabled, autoDismissMs]);

  return { volume, visible };
}
