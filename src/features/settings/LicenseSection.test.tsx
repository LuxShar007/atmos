import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LicenseSection } from "./LicenseSection";
import * as tauriBridge from "@/services/tauriBridge";
import type { LicenseState } from "@/types/contracts";

const FREE_LICENSE: LicenseState = {
  edition: "free",
  tier: null,
  status: "free",
  licenseKeyMasked: null,
  entitlements: [],
  activatedDevicesCount: 0,
  maxDevices: 0,
  currentDevice: {
    id: "local",
    name: "Workstation",
    fingerprintShort: "abcd1234ef56",
    platform: "Windows",
    isCurrent: true,
    activatedAt: "",
  },
  devices: [],
  offlineGraceRemainingDays: null,
  lastValidatedAt: null,
  lastError: null,
};

const PEACH_LICENSE: LicenseState = {
  edition: "peach",
  tier: "PEACH_3_DEVICES",
  status: "activated",
  licenseKeyMasked: "PEAC-****-****-0001",
  entitlements: ["peach.premium_scenes", "peach.theme_studio"],
  activatedDevicesCount: 2,
  maxDevices: 3,
  currentDevice: FREE_LICENSE.currentDevice,
  devices: [
    FREE_LICENSE.currentDevice,
    {
      id: "m-2",
      name: "Laptop-PC",
      fingerprintShort: "998877665544",
      platform: "Windows",
      isCurrent: false,
      activatedAt: "2026-12-01T00:00:00Z",
    },
  ],
  offlineGraceRemainingDays: 30,
  lastValidatedAt: 1700000000,
  lastError: null,
};

describe("LicenseSection", () => {
  it("adopts a newer license snapshot supplied by the app", () => {
    const { rerender } = render(<LicenseSection license={FREE_LICENSE} />);
    expect(screen.getByText("Atmos Free")).toBeInTheDocument();

    rerender(<LicenseSection license={PEACH_LICENSE} />);
    expect(screen.getByText("Atmos Peach — Activated")).toBeInTheDocument();
    expect(screen.getByText("Tier: 3 Devices")).toBeInTheDocument();
  });

  it("renders Atmos Free state and handles activation success and errors", async () => {
    const activateSpy = vi
      .spyOn(tauriBridge, "activatePeachLicense")
      .mockRejectedValueOnce(new Error("Device limit reached (2 of 2)."))
      .mockResolvedValueOnce(PEACH_LICENSE);

    render(<LicenseSection license={FREE_LICENSE} />);

    expect(screen.getByText("Atmos Free")).toBeInTheDocument();
    expect(screen.getByText("Free forever.")).toBeInTheDocument();
    expect(screen.getByText("Explore Atmos Peach")).toBeInTheDocument();

    const input = screen.getByLabelText("Atmos Peach license key");
    fireEvent.change(input, { target: { value: "PEACH-TEST-KEY" } });
    fireEvent.click(screen.getByRole("button", { name: "Activate" }));

    await waitFor(() => {
      expect(screen.getByText("Device limit reached (2 of 2).")).toBeInTheDocument();
    });

    fireEvent.change(input, { target: { value: "PEACH-VALID-0001" } });
    fireEvent.click(screen.getByRole("button", { name: "Activate" }));

    await waitFor(() => {
      expect(screen.getByText("Atmos Peach — Activated")).toBeInTheDocument();
      expect(screen.getByText("Tier: 3 Devices")).toBeInTheDocument();
      expect(screen.getByText("2 of 3 devices")).toBeInTheDocument();
      expect(screen.getByText(/Laptop-PC/)).toBeInTheDocument();
    });

    activateSpy.mockRestore();
  });

  it("supports deactivating the current device", async () => {
    const deactivateSpy = vi
      .spyOn(tauriBridge, "deactivatePeachDevice")
      .mockResolvedValueOnce(FREE_LICENSE);

    render(<LicenseSection license={PEACH_LICENSE} />);
    expect(screen.getByText("Atmos Peach — Activated")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Deactivate this device" }));

    await waitFor(() => {
      expect(screen.getByText("Free forever.")).toBeInTheDocument();
    });

    deactivateSpy.mockRestore();
  });
});
