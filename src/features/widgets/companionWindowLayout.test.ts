import { describe, expect, it } from "vitest";
import { getCompanionWindowSize } from "./companionWindowLayout";

describe("companion native window layout", () => {
  it("keeps the collapsed orb in a compact square hit-test window", () => {
    expect(getCompanionWindowSize(false, false)).toEqual({ width: 88, height: 88 });
  });

  it("keeps the mini dot in a compact square hit-test window", () => {
    expect(getCompanionWindowSize(false, true)).toEqual({ width: 40, height: 40 });
  });

  it("reserves the measured panel height and a full-width control surface when expanded", () => {
    expect(getCompanionWindowSize(true, false, 412)).toEqual({ width: 424, height: 508 });
  });

  it("uses a safe minimum when the panel has not reported its layout height yet", () => {
    expect(getCompanionWindowSize(true, false, 0)).toEqual({ width: 424, height: 396 });
  });
});
