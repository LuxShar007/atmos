import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PeachUpgradeModal } from "./PeachUpgradeModal";
import * as tauriBridge from "@/services/tauriBridge";

describe("PeachUpgradeModal plan handoff", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("opens the website with the selected device tier preselected", () => {
    const openExternalSpy = vi
      .spyOn(tauriBridge, "openExternalUrl")
      .mockResolvedValue(undefined);

    render(<PeachUpgradeModal open onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: "Choose 1 device plan" }));
    expect(screen.getByRole("button", { name: "Choose 1 device plan" })).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(screen.getByRole("button", { name: "Explore 1-device plan" }));

    expect(openExternalSpy).toHaveBeenCalledWith(
      "https://a5mos.vercel.app/peach?tier=PEACH_1_DEVICE",
    );
  });
});
