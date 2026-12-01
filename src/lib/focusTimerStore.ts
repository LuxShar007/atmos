const STORAGE_KEY = "atmos.focus-timer.v1";

export interface FocusTimerSnapshot {
  durationSecs: number;
  remainingSecs: number;
  running: boolean;
  completed: boolean;
}

interface StoredFocusTimer {
  durationSecs: number;
  remainingAtAnchorSecs: number;
  running: boolean;
  anchorMs: number;
}

type FocusListener = (snapshot: FocusTimerSnapshot) => void;

const listeners = new Set<FocusListener>();
let tickIntervalId: number | null = null;
let storageBound = false;

function readStored(): StoredFocusTimer {
  const fallback: StoredFocusTimer = {
    durationSecs: 25 * 60,
    remainingAtAnchorSecs: 25 * 60,
    running: false,
    anchorMs: Date.now(),
  };

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<StoredFocusTimer>;
    const durationSecs = Math.max(60, Math.min(90 * 60, Number(parsed.durationSecs) || 25 * 60));
    const parsedRemaining =
      typeof parsed.remainingAtAnchorSecs === "number" && Number.isFinite(parsed.remainingAtAnchorSecs)
        ? parsed.remainingAtAnchorSecs
        : durationSecs;
    const remainingAtAnchorSecs = Math.max(0, Math.min(durationSecs, parsedRemaining));
    return {
      durationSecs,
      remainingAtAnchorSecs,
      running: Boolean(parsed.running),
      anchorMs: Number(parsed.anchorMs) || Date.now(),
    };
  } catch {
    return fallback;
  }
}

function computeSnapshot(stored: StoredFocusTimer, nowMs = Date.now()): FocusTimerSnapshot {
  if (!stored.running) {
    return {
      durationSecs: stored.durationSecs,
      remainingSecs: Math.round(stored.remainingAtAnchorSecs),
      running: false,
      completed: stored.remainingAtAnchorSecs <= 0,
    };
  }
  const elapsedSecs = Math.max(0, (nowMs - stored.anchorMs) / 1000);
  const remaining = Math.max(0, stored.remainingAtAnchorSecs - elapsedSecs);
  const running = remaining > 0;
  return {
    durationSecs: stored.durationSecs,
    remainingSecs: Math.ceil(remaining),
    running,
    completed: !running,
  };
}

function writeStored(next: StoredFocusTimer): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

function notifyAll(): void {
  const current = computeSnapshot(readStored());
  if (!current.running && tickIntervalId !== null) {
    window.clearInterval(tickIntervalId);
    tickIntervalId = null;
  }
  for (const listener of listeners) {
    listener(current);
  }
}

function ensureTicker(running: boolean): void {
  if (typeof window === "undefined") return;
  if (!storageBound) {
    storageBound = true;
    window.addEventListener("storage", (event) => {
      if (event.key === STORAGE_KEY) {
        notifyAll();
      }
    });
  }
  if (running && tickIntervalId === null) {
    tickIntervalId = window.setInterval(notifyAll, 500);
  }
}

export function getFocusTimerSnapshot(): FocusTimerSnapshot {
  const stored = readStored();
  ensureTicker(stored.running);
  return computeSnapshot(stored);
}

export function subscribeFocusTimer(listener: FocusListener): () => void {
  listeners.add(listener);
  const snap = getFocusTimerSnapshot();
  ensureTicker(snap.running);

  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && tickIntervalId !== null) {
      window.clearInterval(tickIntervalId);
      tickIntervalId = null;
    }
  };
}

export function toggleFocusTimer(): void {
  const now = Date.now();
  const stored = readStored();
  const snap = computeSnapshot(stored, now);

  if (snap.running) {
    writeStored({
      durationSecs: snap.durationSecs,
      remainingAtAnchorSecs: snap.remainingSecs,
      running: false,
      anchorMs: now,
    });
  } else {
    const startFrom = snap.remainingSecs <= 0 ? snap.durationSecs : snap.remainingSecs;
    writeStored({
      durationSecs: snap.durationSecs,
      remainingAtAnchorSecs: startFrom,
      running: true,
      anchorMs: now,
    });
    ensureTicker(true);
  }
  notifyAll();
}

export function resetFocusTimer(newDurationMinutes?: number): void {
  const now = Date.now();
  const stored = readStored();
  const durationSecs =
    newDurationMinutes !== undefined
      ? Math.max(1, Math.min(90, Math.round(newDurationMinutes))) * 60
      : stored.durationSecs;

  writeStored({
    durationSecs,
    remainingAtAnchorSecs: durationSecs,
    running: false,
    anchorMs: now,
  });
  notifyAll();
}

export function setFocusTimerDurationMinutes(minutes: number): void {
  if (!Number.isFinite(minutes)) return;
  const clamped = Math.max(1, Math.min(90, Math.round(minutes))) * 60;
  const stored = readStored();
  if (stored.durationSecs === clamped && !stored.running) return;
  writeStored({
    durationSecs: clamped,
    remainingAtAnchorSecs: stored.running ? stored.remainingAtAnchorSecs : clamped,
    running: stored.running,
    anchorMs: stored.anchorMs,
  });
  notifyAll();
}
