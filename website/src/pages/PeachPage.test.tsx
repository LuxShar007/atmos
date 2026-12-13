import { describe, expect, it } from "vitest";
import { getInitialPeachTier, isPeachCheckoutAvailable } from "./PeachPage";

describe("Peach purchase plan selection", () => {
  it("defaults to the recommended three-device plan", () => {
    expect(getInitialPeachTier("")).toBe("PEACH_3_DEVICES");
  });

  it("accepts each known device tier from the URL", () => {
    expect(getInitialPeachTier("?tier=PEACH_1_DEVICE")).toBe("PEACH_1_DEVICE");
    expect(getInitialPeachTier("?tier=PEACH_3_DEVICES")).toBe("PEACH_3_DEVICES");
    expect(getInitialPeachTier("?tier=PEACH_5_DEVICES")).toBe("PEACH_5_DEVICES");
  });

  it("rejects unknown tier values and falls back safely", () => {
    expect(getInitialPeachTier("?tier=PEACH_UNLIMITED")).toBe("PEACH_3_DEVICES");
    expect(getInitialPeachTier("?tier=not-a-plan")).toBe("PEACH_3_DEVICES");
  });

  it("requires the server checkout-ready flag as well as a configured selected tier", () => {
    expect(isPeachCheckoutAvailable({ checkoutEnabled: true }, { configured: true })).toBe(true);
    expect(isPeachCheckoutAvailable({ checkoutEnabled: false }, { configured: true })).toBe(false);
    expect(isPeachCheckoutAvailable({ checkoutEnabled: true }, { configured: false })).toBe(false);
    expect(isPeachCheckoutAvailable(null, { configured: true })).toBe(false);
  });
});
