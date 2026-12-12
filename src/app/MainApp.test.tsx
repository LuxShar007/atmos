import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MainApp } from "@/app/MainApp";

describe("MainApp vertical slice", () => {
  it("renders clean unavailable states in non-Tauri preview and supports scene/tab navigation", async () => {
    render(<MainApp />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Drift" })).toBeInTheDocument();
    });

    // Must not fabricate media metadata in preview mode
    expect(screen.getByText(/Requires Windows desktop app/i)).toBeInTheDocument();

    // Aurora is a Peach-only scene in the current entitlement model.
    expect(screen.getByRole("button", { name: /Aurora, Atmos Peach required/i })).toBeDisabled();

    // Switch to Still, which is included in the free edition.
    fireEvent.click(screen.getByRole("button", { name: "Still" }));
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Still" })).toBeInTheDocument();
    });

    const nav = within(screen.getByRole("navigation", { name: "Primary" }));
    expect(nav.queryByRole("button", { name: "Atmos AI" })).not.toBeInTheDocument();

    // Navigate to Pulse and confirm audio capture is unavailable rather than faked
    fireEvent.click(nav.getByRole("button", { name: "Pulse" }));
    await waitFor(
      () => {
        expect(screen.getByRole("heading", { name: "Pulse" })).toBeInTheDocument();
      },
      { timeout: 3500 },
    );
    expect(screen.getByText(/Requires Windows desktop app/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Unlock advanced EQ with Peach/i }));
    expect(screen.getByRole("dialog", { name: "Upgrade to Atmos Peach" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close upgrade dialog" }));

    // Navigate to Lyrics and verify all motion presets render cleanly
    fireEvent.click(nav.getByRole("button", { name: "Lyrics" }));
    await waitFor(
      () => {
        expect(screen.getByRole("heading", { name: "Lyrics" })).toBeInTheDocument();
      },
      { timeout: 3500 },
    );
    expect(screen.getByRole("button", { name: "Karaoke Glide" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Spring Wave" })).toBeInTheDocument();

    // Navigate to Settings and verify Lyrics displays Unavailable/mode status cleanly
    fireEvent.click(nav.getByRole("button", { name: "Settings" }));
    await waitFor(
      () => {
        expect(screen.getByRole("heading", { name: "Settings" })).toBeInTheDocument();
      },
      { timeout: 3500 },
    );
    expect(screen.getByText("Software Updates")).toBeInTheDocument();
    expect(screen.getByText("A5mos Studio")).toBeInTheDocument();
  }, 15_000);
});
