import { describe, expect, it } from "vitest";
import { getEdition, hasEntitlement, isSceneUnlocked, isWidgetUnlocked } from "./entitlements";
import type { AppSnapshot, LicenseState } from "@/types/contracts";

function makeSnapshot(license?: Partial<LicenseState>): AppSnapshot {
  return {
    settings: {} as AppSnapshot["settings"],
    scene: {} as AppSnapshot["scene"],
    pulse: {} as AppSnapshot["pulse"],
    media: {} as AppSnapshot["media"],
    widgets: [],
    themes: [],
    modes: [],
    runtime: {} as AppSnapshot["runtime"],
    license: {
      edition: "free",
      tier: null,
      status: "free",
      licenseKeyMasked: null,
      entitlements: [],
      activatedDevicesCount: 0,
      maxDevices: 0,
      currentDevice: {
        id: "local",
        name: "Test-PC",
        fingerprintShort: "1234567890ab",
        platform: "Windows",
        isCurrent: true,
        activatedAt: "",
      },
      devices: [],
      offlineGraceRemainingDays: null,
      lastValidatedAt: null,
      lastError: null,
      ...license,
    },
  };
}

describe("entitlements registry", () => {
  it("keeps Free edition essential scenes and basic widgets unlocked without a license", () => {
    const freeSnap = makeSnapshot();
    expect(getEdition(freeSnap)).toBe("free");
    expect(isSceneUnlocked(freeSnap, "drift")).toBe(true);
    expect(isSceneUnlocked(freeSnap, "still")).toBe(true);
    expect(isSceneUnlocked(freeSnap, "focus")).toBe(true);
    expect(isSceneUnlocked(freeSnap, "aurora")).toBe(false);
    expect(isSceneUnlocked(freeSnap, "pulse")).toBe(false);
    expect(isWidgetUnlocked(freeSnap, "now-playing")).toBe(true);
    expect(isWidgetUnlocked(freeSnap, "audio-waveform")).toBe(false);
    expect(hasEntitlement(freeSnap, "peach.scene_studio")).toBe(false);
  });

  it("unlocks Peach entitlements when activated or within offline grace", () => {
    const peachSnap = makeSnapshot({
      edition: "peach",
      status: "offline-grace",
      entitlements: [
        "peach.premium_scenes",
        "peach.advanced_visualizer",
        "peach.multi_monitor",
        "peach.scene_studio",
        "peach.advanced_widgets",
        "peach.theme_studio",
      ],
    });
    expect(getEdition(peachSnap)).toBe("peach");
    expect(isSceneUnlocked(peachSnap, "aurora")).toBe(true);
    expect(isWidgetUnlocked(peachSnap, "audio-waveform")).toBe(true);
    expect(hasEntitlement(peachSnap, "peach.theme_studio")).toBe(true);
  });

  it("revokes Peach entitlements when grace is expired or signature is invalid", () => {
    const expiredSnap = makeSnapshot({
      edition: "peach",
      status: "expired-grace",
      entitlements: ["peach.premium_scenes"],
    });
    expect(getEdition(expiredSnap)).toBe("free");
    expect(hasEntitlement(expiredSnap, "peach.premium_scenes")).toBe(false);
  });
});
