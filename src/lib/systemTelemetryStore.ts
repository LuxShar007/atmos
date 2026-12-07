import { useEffect, useState } from "react";
import { getSystemMetrics } from "@/services/tauriBridge";
import type { QualityProfile, SystemMetrics } from "@/types/contracts";

interface TelemetrySubscriber {
  profile: QualityProfile;
  callback: (metrics: SystemMetrics | null) => void;
}

const subscribers = new Set<TelemetrySubscriber>();
let cachedMetrics: SystemMetrics | null = null;
let intervalId: number | null = null;
let activeIntervalMs: number | null = null;
let inFlight = false;

function resolveTelemetryIntervalMs(profile: QualityProfile): number {
  if (profile === "power-saver") return 10_000;
  if (profile === "high-performance") return 2_000;
  return 4_000;
}

async function pollMetrics(): Promise<void> {
  if (inFlight || subscribers.size === 0) return;
  inFlight = true;
  try {
    const next = await getSystemMetrics();
    cachedMetrics = next;
    for (const sub of subscribers) {
      sub.callback(next);
    }
  } catch {
    // Keep last known metrics on transient IPC failure
  } finally {
    inFlight = false;
  }
}

function recomputeTelemetryTimer(): void {
  if (typeof window === "undefined") return;

  if (subscribers.size === 0) {
    if (intervalId !== null) {
      window.clearInterval(intervalId);
      intervalId = null;
      activeIntervalMs = null;
    }
    return;
  }

  let minMs = 10_000;
  for (const sub of subscribers) {
    const candidate = resolveTelemetryIntervalMs(sub.profile);
    if (candidate < minMs) minMs = candidate;
  }

  if (intervalId !== null && activeIntervalMs === minMs) {
    return;
  }

  if (intervalId !== null) {
    window.clearInterval(intervalId);
  }
  activeIntervalMs = minMs;
  intervalId = window.setInterval(() => {
    void pollMetrics();
  }, minMs);
}

/**
 * Shared system telemetry hook that consolidates CPU, RAM, GPU, and Battery polling
 * into a single throttled IPC call and suspends automatically when minimized/hidden.
 */
export function useSharedSystemMetrics(
  profile: QualityProfile = "balanced",
  suspended = false,
): SystemMetrics | null {
  const [metrics, setMetrics] = useState<SystemMetrics | null>(() => cachedMetrics);

  useEffect(() => {
    if (suspended) return;

    const sub: TelemetrySubscriber = {
      profile,
      callback: (next) => setMetrics(next),
    };
    subscribers.add(sub);
    recomputeTelemetryTimer();

    if (!cachedMetrics) {
      void pollMetrics();
    }

    return () => {
      subscribers.delete(sub);
      recomputeTelemetryTimer();
    };
  }, [profile, suspended]);

  return metrics;
}
