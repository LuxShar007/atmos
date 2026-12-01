type SleepListener = (state: SleepTimerState) => void;

export interface SleepTimerState {
  active: boolean;
  durationMinutes: number | null;
  remainingSeconds: number;
  /** 0.0 at start -> 1.0 when timer completes (drives gradual scene wind-down) */
  fadeProgress: number;
}

let state: SleepTimerState = {
  active: false,
  durationMinutes: null,
  remainingSeconds: 0,
  fadeProgress: 0,
};

let intervalId: number | null = null;
let onCompleteCallback: (() => void) | null = null;
const listeners = new Set<SleepListener>();

function emit(): void {
  const snap = { ...state };
  for (const fn of listeners) {
    fn(snap);
  }
}

function stopInterval(): void {
  if (intervalId !== null && typeof window !== "undefined") {
    window.clearInterval(intervalId);
    intervalId = null;
  }
}

export function setSleepCompleteHandler(handler: (() => void) | null): void {
  onCompleteCallback = handler;
}

export function getSleepTimerState(): SleepTimerState {
  return { ...state };
}

export function startSleepTimer(minutes: number): void {
  stopInterval();
  const totalSec = Math.max(60, Math.round(minutes * 60));
  state = {
    active: true,
    durationMinutes: minutes,
    remainingSeconds: totalSec,
    fadeProgress: 0,
  };
  emit();

  if (typeof window !== "undefined") {
    intervalId = window.setInterval(() => {
      if (!state.active) return;
      const nextRemaining = Math.max(0, state.remainingSeconds - 1);
      const progress = totalSec > 0 ? Math.min(1, (totalSec - nextRemaining) / totalSec) : 1;
      if (nextRemaining === 0) {
        stopInterval();
        state = {
          active: false,
          durationMinutes: null,
          remainingSeconds: 0,
          fadeProgress: 1,
        };
        emit();
        onCompleteCallback?.();
      } else {
        state = {
          ...state,
          remainingSeconds: nextRemaining,
          fadeProgress: progress,
        };
        emit();
      }
    }, 1000);
  }
}

export function cancelSleepTimer(): void {
  stopInterval();
  state = {
    active: false,
    durationMinutes: null,
    remainingSeconds: 0,
    fadeProgress: 0,
  };
  emit();
}

export function cycleSleepTimer(): void {
  if (!state.active) {
    startSleepTimer(15);
  } else if (state.durationMinutes === 15) {
    startSleepTimer(30);
  } else if (state.durationMinutes === 30) {
    startSleepTimer(60);
  } else {
    cancelSleepTimer();
  }
}

export function subscribeSleepTimer(listener: SleepListener): () => void {
  listeners.add(listener);
  listener(getSleepTimerState());
  return () => {
    listeners.delete(listener);
  };
}

export function formatSleepRemaining(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}
