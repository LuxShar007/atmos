import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { App } from "./App";
import {
  clearReleaseMetadataCache,
  fetchLatestStableRelease,
  parseGitHubReleasePayload,
  parseReleasesList,
} from "./services/releaseService";

function clickPrimaryGetAtmosButton() {
  const primaryButton = screen
    .getAllByRole("button", { name: "Get Atmos" })
    .find((button) => button.classList.contains("home-button-primary"));

  expect(primaryButton).toBeDefined();
  fireEvent.click(primaryButton!);
}

describe("Atmos Website & Release Service", () => {
  beforeEach(() => {
    clearReleaseMetadataCache();
    window.history.pushState({}, "", "/");
    vi.restoreAllMocks();
  });

  it("ignores draft and prerelease payloads and flags missing installer assets without fallback URL", () => {
    expect(
      parseGitHubReleasePayload({ tag_name: "v0.1.1", draft: true, prerelease: false }),
    ).toBeNull();
    expect(
      parseGitHubReleasePayload({ tag_name: "v0.1.1-rc.1", draft: false, prerelease: true }),
    ).toBeNull();

    const missingAsset = parseGitHubReleasePayload({
      tag_name: "v0.1.0",
      draft: false,
      prerelease: false,
      assets: [],
    });
    expect(missingAsset?.installerAvailable).toBe(false);
    expect(missingAsset?.installerUrl).toBeNull();
    expect(missingAsset?.checksumsAvailable).toBe(false);
    expect(missingAsset?.updaterManifestAvailable).toBe(false);
  });

  it("separates stable changelog from beta releases and handles invalid API responses", () => {
    expect(parseReleasesList("not-an-array").latestStable).toBeNull();

    const parsed = parseReleasesList([
      { tag_name: "v0.1.2-draft", draft: true, prerelease: false },
      { tag_name: "v0.1.1-rc.1", draft: false, prerelease: true, published_at: "2026-12-02T00:00:00Z" },
      {
        tag_name: "v0.1.0",
        draft: false,
        prerelease: false,
        published_at: "2026-12-01T00:00:00Z",
        assets: [
          {
            name: "Atmos-Setup.exe",
            size: 13_406_960,
            browser_download_url:
              "https://github.com/LuxShar007/atmos-releases/releases/download/v0.1.0/Atmos-Setup.exe",
          },
          {
            name: "SHA256SUMS.txt",
            size: 83,
            browser_download_url:
              "https://github.com/LuxShar007/atmos-releases/releases/download/v0.1.0/SHA256SUMS.txt",
          },
          {
            name: "latest.json",
            size: 1200,
            browser_download_url:
              "https://github.com/LuxShar007/atmos-releases/releases/download/v0.1.0/latest.json",
          },
        ],
      },
    ]);

    expect(parsed.latestStable?.version).toBe("0.1.0");
    expect(parsed.latestStable?.installerAvailable).toBe(true);
    expect(parsed.latestStable?.updaterManifestAvailable).toBe(true);
    expect(parsed.latestPrerelease?.version).toBe("0.1.1-rc.1");
    expect(parsed.stableChangelog).toHaveLength(1);
    expect(parsed.betaChangelog).toHaveLength(1);
    expect(parsed.betaChangelog[0]?.version).toBe("0.1.1-rc.1");
  });

  it("caches live release metadata and returns unavailable state on network failure", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify([
          {
            tag_name: "v0.1.0",
            draft: false,
            prerelease: false,
            assets: [
              {
                name: "Atmos-Setup.exe",
                size: 13_406_960,
                browser_download_url:
                  "https://github.com/LuxShar007/atmos-releases/releases/download/v0.1.0/Atmos-Setup.exe",
              },
            ],
          },
        ]),
        { status: 200 },
      ),
    );

    const first = await fetchLatestStableRelease();
    const second = await fetchLatestStableRelease();
    expect(first.status).toBe("live");
    expect(second.status).toBe("live");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    clearReleaseMetadataCache();
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new Error("Offline"));
    const failed = await fetchLatestStableRelease(true);
    expect(failed.status).toBe("unavailable");
    expect(failed.release.installerAvailable).toBe(false);
    expect(failed.release.installerUrl).toBeNull();
  });

  it("renders unavailable state on Download page when network fails and navigates cleanly", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Offline"));

    render(<App />);
    expect(screen.getByText(/A NEW FEELING FOR YOUR DESKTOP/i)).toBeInTheDocument();

    clickPrimaryGetAtmosButton();
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /Download Atmos for Windows/i })).toBeInTheDocument();
      expect(screen.getByRole("status")).toHaveTextContent(/Live release metadata unavailable/i);
      expect(screen.getByText("Installer unavailable")).toBeInTheDocument();
    });

    const primaryNavigation = screen.getByRole("navigation", { name: "Primary" });
    fireEvent.click(within(primaryNavigation).getByRole("button", { name: "Features" }));
    expect(await screen.findByRole("heading", { name: /Not just a/i })).toBeInTheDocument();
  });

  it("renders separate Stable and Preview / Release Candidate sections on Download page", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify([
          {
            tag_name: "v0.1.1-rc.2",
            draft: false,
            prerelease: true,
            published_at: "2026-12-02T12:00:00Z",
            html_url: "https://github.com/LuxShar007/atmos-releases/releases/tag/v0.1.1-rc.2",
            assets: [
              {
                name: "Atmos-Setup.exe",
                size: 14_000_000,
                browser_download_url:
                  "https://github.com/LuxShar007/atmos-releases/releases/download/v0.1.1-rc.2/Atmos-Setup.exe",
              },
              {
                name: "latest-beta.json",
                size: 1100,
                browser_download_url:
                  "https://github.com/LuxShar007/atmos-releases/releases/download/v0.1.1-rc.2/latest-beta.json",
              },
            ],
          },
          {
            tag_name: "v0.1.0",
            draft: false,
            prerelease: false,
            published_at: "2026-12-01T12:00:00Z",
            html_url: "https://github.com/LuxShar007/atmos-releases/releases/tag/v0.1.0",
            assets: [
              {
                name: "Atmos-Setup.exe",
                size: 13_406_960,
                browser_download_url:
                  "https://github.com/LuxShar007/atmos-releases/releases/download/v0.1.0/Atmos-Setup.exe",
              },
            ],
          },
        ]),
        { status: 200 },
      ),
    );

    render(<App />);
    clickPrimaryGetAtmosButton();

    await waitFor(() => {
      expect(screen.getByText(/Latest Published Stable Release · v0\.1\.0/i)).toBeInTheDocument();
      expect(screen.getByText(/Preview \/ Release Candidate · v0\.1\.1-rc\.2/i)).toBeInTheDocument();
      expect(screen.getByText("Prerelease")).toBeInTheDocument();
    });

    const stableLink = screen.getByRole("link", { name: /Download Atmos-Setup\.exe/i });
    const betaLink = screen.getByRole("link", { name: /Download Test Build \(v0\.1\.1-rc\.2\)/i });
    expect(stableLink).toHaveAttribute(
      "href",
      "https://github.com/LuxShar007/atmos-releases/releases/download/v0.1.0/Atmos-Setup.exe",
    );
    expect(betaLink).toHaveAttribute(
      "href",
      "https://github.com/LuxShar007/atmos-releases/releases/download/v0.1.1-rc.2/Atmos-Setup.exe",
    );
  });
});
