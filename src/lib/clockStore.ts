import { useEffect, useState } from "react";

interface ClockSubscriber {
  needsSeconds: boolean;
  callback: () => void;
}

const subscribers = new Set<ClockSubscriber>();
let intervalId: number | null = null;
let activePeriodMs: number | null = null;

function recomputeClockTimer(): void {
  if (typeof window === "undefined") return;

  if (subscribers.size === 0) {
    if (intervalId !== null) {
      window.clearInterval(intervalId);
      intervalId = null;
      activePeriodMs = null;
    }
    return;
  }

  let needsSeconds = false;
  for (const sub of subscribers) {
    if (sub.needsSeconds) {
      needsSeconds = true;
      break;
    }
  }

  const desiredPeriodMs = needsSeconds ? 1000 : 30_000;
  if (intervalId !== null && activePeriodMs === desiredPeriodMs) {
    return;
  }

  if (intervalId !== null) {
    window.clearInterval(intervalId);
  }
  activePeriodMs = desiredPeriodMs;
  intervalId = window.setInterval(() => {
    for (const sub of subscribers) {
      sub.callback();
    }
  }, desiredPeriodMs);
}

/**
 * Shared clock subscription that consolidates all time-based widgets onto one timer
 * and automatically pauses when suspended or unmounted.
 */
export function useSharedClock(needsSeconds: boolean, suspended = false): Date {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    if (suspended) return;

    const sub: ClockSubscriber = {
      needsSeconds,
      callback: () => setNow(new Date()),
    };
    subscribers.add(sub);
    recomputeClockTimer();

    return () => {
      subscribers.delete(sub);
      recomputeClockTimer();
    };
  }, [needsSeconds, suspended]);

  return now;
}
