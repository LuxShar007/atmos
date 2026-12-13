import { describe, expect, it } from "vitest";
import { normalizePeachLicenseKey } from "./peachLicenseKey";

describe("normalizePeachLicenseKey", () => {
  it("trims whitespace and removes line breaks copied from email or PDF", () => {
    expect(normalizePeachLicenseKey("  ATMOS-1234-\n  ABCD-5678  ")).toBe("ATMOS-1234-ABCD-5678");
  });

  it("leaves a clean key unchanged", () => {
    expect(normalizePeachLicenseKey("ATMOS-1234-ABCD-5678")).toBe("ATMOS-1234-ABCD-5678");
  });
});
