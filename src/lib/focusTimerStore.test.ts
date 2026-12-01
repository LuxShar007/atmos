import { beforeEach, describe, expect, it } from "vitest";
import {
  getFocusTimerSnapshot,
  resetFocusTimer,
  setFocusTimerDurationMinutes,
  toggleFocusTimer,
} from "./focusTimerStore";

describe("focusTimerStore", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("starts paused at 25:00, toggles, updates duration, and resets cleanly", () => {
    const initial = getFocusTimerSnapshot();
    expect(initial.durationSecs).toBe(1500);
    expect(initial.remainingSecs).toBe(1500);
    expect(initial.running).toBe(false);

    toggleFocusTimer();
    const started = getFocusTimerSnapshot();
    expect(started.running).toBe(true);

    toggleFocusTimer();
    const paused = getFocusTimerSnapshot();
    expect(paused.running).toBe(false);

    setFocusTimerDurationMinutes(15);
    const updated = getFocusTimerSnapshot();
    expect(updated.durationSecs).toBe(900);
    expect(updated.remainingSecs).toBe(900);

    resetFocusTimer(20);
    const reset = getFocusTimerSnapshot();
    expect(reset.durationSecs).toBe(1200);
    expect(reset.remainingSecs).toBe(1200);
    expect(reset.running).toBe(false);
  });
});
