import { useEffect, useState } from "react";
import {
  detectHardwareCapabilities,
  fallbackCapabilitiesSnapshot,
  type HardwareCapabilities,
} from "@/lib/hardwareCapabilities";
import {
  getCurrentWindowLabel,
  isWindowActive,
  subscribeWindowVisibility,
} from "@/lib/windowActivity";

let cachedCapabilities: HardwareCapabilities | null = null;
let probePromise: Promise<HardwareCapabilities> | null = null;

export function getCachedHardwareCapabilities(): Promise<HardwareCapabilities> {
  if (cachedCapabilities) {
    return Promise.resolve(cachedCapabilities);
  }
  if (!probePromise) {
    probePromise = detectHardwareCapabilities().then((caps) => {
      cachedCapabilities = caps;
      return caps;
    });
  }
  return probePromise;
}

export function useHardwareCapabilities(): HardwareCapabilities {
  const [capabilities, setCapabilities] = useState<HardwareCapabilities>(
    () => cachedCapabilities ?? fallbackCapabilitiesSnapshot(),
  );

  useEffect(() => {
    let active = true;
    void getCachedHardwareCapabilities().then((caps) => {
      if (active) {
        setCapabilities(caps);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  return capabilities;
}

export function useWindowSuspended(): boolean {
  const [suspended, setSuspended] = useState<boolean>(() => !isWindowActive(getCurrentWindowLabel()));

  useEffect(() => {
    const label = getCurrentWindowLabel();
    return subscribeWindowVisibility(label, (visible) => {
      setSuspended(!visible);
    });
  }, []);

  return suspended;
}
