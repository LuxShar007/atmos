import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { App } from "./App";
import { clearReleaseMetadataCache, parseGitHubReleasePayload } from "./services/releaseService";

describe("Atmos Website", () => {
  beforeEach(() => {
    clearReleaseMetadataCache();
    window.history.pushState({}, "", "/");
    vi.restoreAllMocks();
  });

  it("ignores draft and prerelease payloads so only published stable releases appear", () => {
    expect(
      parseGitHubReleasePayload({ tag_name: "v0.1.1", draft: true, prerelease: false }),
    ).toBeNull();
    expect(
      parseGitHubReleasePayload({ tag_name: "v0.1.1-rc.1", draft: false, prerelease: true }),
    ).toBeNull();

    const valid = parseGitHubReleasePayload({
      tag_name: "v0.1.0",
      draft: false,
      prerelease: false,
      published_at: "2026-12-01T10:00:00Z",
      assets: [
        {
          name: "Atmos-Setup.exe",
          size: 13_406_960,
          browser_download_url:
            "https://github.com/LuxShar007/atmos-releases/releases/download/v0.1.0/Atmos-Setup.exe",
        },
      ],
    });
    expect(valid?.version).toBe("0.1.0");
    expect(valid?.installerSizeLabel).toBe("12.79 MB");
  });

  it("renders Home with stable Windows download link, navigates across pages, and handles unavailable metadata", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Offline"));

    render(<App />);
    expect(screen.getByText(/Your desktop, in tune with your world/i)).toBeInTheDocument();

    const dlLink = screen.getByRole("link", { name: /Download for Windows/i });
    expect(dlLink).toHaveAttribute(
      "href",
      "https://github.com/LuxShar007/atmos-releases/releases/latest/download/Atmos-Setup.exe",
    );

    fireEvent.click(screen.getByRole("button", { name: "Download" }));
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /Download Atmos for Windows/i })).toBeInTheDocument();
      expect(screen.getByRole("status")).toHaveTextContent(/Live release metadata unavailable/i);
    });

    fireEvent.click(screen.getByRole("button", { name: "Features" }));
    expect(await screen.findByRole("heading", { name: "Features" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Gallery" }));
    expect(await screen.findByRole("heading", { name: "Gallery" })).toBeInTheDocument();
  });
});
