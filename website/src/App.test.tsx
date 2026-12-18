import { StrictMode } from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { Analytics } from "@vercel/analytics/react";

const { initializePaddleMock, getPaddleInstanceMock } = vi.hoisted(() => ({
  initializePaddleMock: vi.fn(),
  getPaddleInstanceMock: vi.fn(),
}));

vi.mock("@paddle/paddle-js", () => ({
  initializePaddle: (...args: unknown[]) => initializePaddleMock(...args),
  getPaddleInstance: (...args: unknown[]) => getPaddleInstanceMock(...args),
}));

import { App, PRERENDER_ROUTES } from "./App";
import { renderRoute } from "./entry-prerender";
import { paddlePageNavigation } from "./pages/PeachPage";
import * as viewportHooks from "./hooks/useViewportMotion";
import {
  clearReleaseMetadataCache,
  fetchLatestStableRelease,
  parseGitHubReleasePayload,
  parseReleasesList,
} from "./services/releaseService";

function clickPrimaryInstallButton() {
  const primaryButton = screen
    .getAllByRole("button", { name: /Install on Windows/i })[0];

  expect(primaryButton).toBeDefined();
  fireEvent.click(primaryButton!);
}

if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

describe("Atmos Website & Release Service", () => {
  beforeEach(() => {
    clearReleaseMetadataCache();
    window.history.pushState({}, "", "/");
    vi.restoreAllMocks();
    initializePaddleMock.mockReset();
    initializePaddleMock.mockResolvedValue(undefined);
    getPaddleInstanceMock.mockReset();
    getPaddleInstanceMock.mockReturnValue(undefined);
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

  it("navigates to internal Coming Soon Windows Download page without exposing GitHub Releases", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Offline"));

    render(<App />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      /Your desktop\.\s*More alive\./i,
    );

    clickPrimaryInstallButton();
    await waitFor(() => {
      expect(window.location.pathname).toBe("/download");
      expect(screen.getAllByText(/Atmos for Windows/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/Coming Soon/i).length).toBeGreaterThan(0);
    });

    const releaseLinks = screen
      .queryAllByRole("link")
      .filter((a) => a.getAttribute("href")?.includes("github.com"));
    expect(releaseLinks).toHaveLength(0);

    const primaryNavigation = screen.getByRole("navigation", { name: "Primary" });
    fireEvent.click(within(primaryNavigation).getByRole("link", { name: "Features" }));
    expect(await screen.findByText(/Designed for how Windows feels\./i)).toBeInTheDocument();
  });

  it("navigates to Editions (Atmos Peach) and Gallery routes cleanly", async () => {
    initializePaddleMock.mockResolvedValue({
      PricePreview: vi.fn().mockResolvedValue({
        data: {
          currencyCode: "INR",
          details: { lineItems: [] },
        },
      }),
      Checkout: { open: vi.fn() },
    });
    vi.spyOn(globalThis, "fetch").mockImplementation(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            edition: "peach",
            environment: "sandbox",
            paddleClientToken: "test_token",
            deliveryConfigured: true,
            checkoutEnabled: true,
            countryCode: "IN",
            tiers: [
              { tier: "PEACH_1_DEVICE", label: "1 Device", maxDevices: 1, subtitle: "1 PC", configured: true, priceId: "pri_1" },
              { tier: "PEACH_3_DEVICES", label: "3 Devices", maxDevices: 3, subtitle: "3 PCs", configured: true, priceId: "pri_3" },
              { tier: "PEACH_5_DEVICES", label: "5 Devices", maxDevices: 5, subtitle: "5 PCs", configured: true, priceId: "pri_5" },
            ],
          }),
          { status: 200 },
        ),
      ),
    );

    render(<App />);
    const primaryNavigation = screen.getByRole("navigation", { name: "Primary" });

    fireEvent.click(within(primaryNavigation).getByRole("link", { name: "Editions" }));
    expect(await screen.findByText(/Atmos Free & Atmos Peach\./i)).toBeInTheDocument();
    expect(
      await screen.findByRole("button", { name: /Buy Atmos Peach — 3 Devices/i }),
    ).toBeInTheDocument();

    fireEvent.click(within(primaryNavigation).getByRole("link", { name: "Gallery" }));
    expect(await screen.findByText(/Atmos in focus\./i)).toBeInTheDocument();
  });

  it("renders India DPDP privacy policy, cookie consent panel, and data deletion option", async () => {
    window.localStorage.clear();
    render(<App />);

    expect(screen.getByRole("dialog", { name: /Cookie and privacy consent/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Essential Only" }));
    expect(window.localStorage.getItem("atmos_cookie_consent_v1")).toBe("essential");

    fireEvent.click(screen.getByRole("link", { name: /Privacy policy/i }));
    expect(
      await screen.findByRole(
        "heading",
        { name: /Privacy Policy \(India DPDP Act, 2023\)/i },
        { timeout: 5000 },
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/Request deletion/i, { exact: false })).toBeInTheDocument();
  });

  it("renders a 404 Page not found view for unknown routes", async () => {
    window.history.pushState({}, "", "/nonexistent-route-check");
    render(<App />);
    expect(await screen.findByRole("heading", { name: /Page not found/i })).toBeInTheDocument();
  });

  it("applies lazy/async attributes and non-looping PNG fallback on HomePage screenshots", () => {
    const inViewSpy = vi.spyOn(viewportHooks, "useInViewport").mockReturnValue(false);
    try {
      render(<App />);
      const matches = screen.getAllByAltText(
        /Atmos desktop home workspace with live atmospheric backdrop and glass controls/i,
      ) as HTMLImageElement[];
      const showcaseImg = matches.find(
        (img) => img.getAttribute("loading") === "lazy" && img.className.includes("aspect-video"),
      );
      expect(showcaseImg).toBeDefined();
      expect(showcaseImg!.getAttribute("loading")).toBe("lazy");
      expect(showcaseImg!.getAttribute("decoding")).toBe("async");
      expect(showcaseImg!.getAttribute("src")).toBe("/screenshots/home.webp");

      fireEvent.error(showcaseImg!);
      expect(showcaseImg!.getAttribute("src")).toBe("/screenshots/home.png");
      expect(showcaseImg!.dataset.fallbackApplied).toBe("true");

      // Second error must not trigger another fallback assignment loop
      showcaseImg!.setAttribute("src", "/screenshots/home.png");
      fireEvent.error(showcaseImg!);
      expect(showcaseImg!.getAttribute("src")).toBe("/screenshots/home.png");

      // Interactive Playground and Hero DepthField must stay removed
      expect(screen.queryByText(/Interactive Playground/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/Shape Physics/i)).not.toBeInTheDocument();
      expect(document.querySelector('section[aria-label="Atmos Hero"] .depth-field')).toBeNull();
      expect(document.querySelectorAll('section[aria-label="Atmos Hero"] img')).toHaveLength(0);
    } finally {
      inViewSpy.mockRestore();
    }
  });

  it("renders curated duplicate-free GalleryPage with category filters, full-size viewer, and keeps Peach/legal pages clean", async () => {
    window.history.pushState({}, "", "/gallery");
    render(<App />);

    expect(await screen.findByText(/Atmos in focus\./i)).toBeInTheDocument();
    expect(screen.getByText(/3 verified 16:9 captures/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Companion" }));
    expect(screen.getByText(/1 verified 16:9 capture/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Open Crystal Orb Companion full-size preview/i }));
    const dialog = screen.getByRole("dialog", { name: /Crystal Orb Companion full-size screenshot viewer/i });
    expect(dialog).toBeInTheDocument();

    const modalImg = within(dialog).getByAltText(/Crystal Orb media companion/i) as HTMLImageElement;
    expect(modalImg.getAttribute("src")).toBe("/screenshots/companion.webp");
    fireEvent.error(modalImg);
    expect(modalImg.getAttribute("src")).toBe("/screenshots/companion.png");

    fireEvent.click(screen.getByRole("button", { name: /Close full-size viewer/i }));
    expect(screen.queryByRole("dialog", { name: /Crystal Orb Companion full-size screenshot viewer/i })).not.toBeInTheDocument();

    const primaryNavigation = screen.getByRole("navigation", { name: "Primary" });
    fireEvent.click(within(primaryNavigation).getByRole("link", { name: "Editions" }));
    expect(await screen.findByText(/Atmos Free & Atmos Peach\./i)).toBeInTheDocument();
    const mainEl = document.querySelector("main");
    expect(mainEl?.querySelectorAll('img[src*="/screenshots/"]')).toHaveLength(0);
  });

  it("handles trailing-slash routes, direct navigation to public routes, and route SEO metadata", async () => {
    const ensureHeadTag = (selector: string, tag: "meta" | "link", attrs: Record<string, string>) => {
      if (!document.head.querySelector(selector)) {
        const el = document.createElement(tag);
        for (const [k, v] of Object.entries(attrs)) {
          el.setAttribute(k, v);
        }
        document.head.appendChild(el);
      }
    };
    ensureHeadTag('link[rel="canonical"]', "link", { rel: "canonical", href: "" });
    ensureHeadTag('meta[name="description"]', "meta", { name: "description", content: "" });
    ensureHeadTag('meta[name="robots"]', "meta", { name: "robots", content: "" });
    ensureHeadTag('meta[property="og:url"]', "meta", { property: "og:url", content: "" });

    const cases: Array<{ path: string; heading: RegExp; title: RegExp; canonical: string; robots: string }> = [
      {
        path: "/features/",
        heading: /Designed for how Windows feels\./i,
        title: /Features — Atmos Scenes/i,
        canonical: "https://a5mos.studio/features",
        robots: "index, follow",
      },
      {
        path: "/docs/",
        heading: /^Documentation$/i,
        title: /Documentation & Licensing Guide/i,
        canonical: "https://a5mos.studio/docs",
        robots: "index, follow",
      },
      {
        path: "/privacy",
        heading: /Privacy Policy \(India DPDP Act, 2023\)/i,
        title: /Privacy Policy — A5mos Studio/i,
        canonical: "https://a5mos.studio/privacy",
        robots: "index, follow",
      },
      {
        path: "/terms/",
        heading: /Terms of Service/i,
        title: /Terms of Service — A5mos Studio/i,
        canonical: "https://a5mos.studio/terms",
        robots: "index, follow",
      },
      {
        path: "/refunds",
        heading: /Refund Policy/i,
        title: /14-Day Refund Policy — A5mos Studio/i,
        canonical: "https://a5mos.studio/refunds",
        robots: "index, follow",
      },
      {
        path: "/cookies/",
        heading: /Cookie Policy/i,
        title: /Cookie Policy — A5mos Studio/i,
        canonical: "https://a5mos.studio/cookies",
        robots: "index, follow",
      },
      {
        path: "/contact",
        heading: /Contact & Business Details/i,
        title: /Contact & Support — A5mos Studio/i,
        canonical: "https://a5mos.studio/contact",
        robots: "index, follow",
      },
      {
        path: "/manage",
        heading: /Manage/i,
        title: /Manage Activated Devices/i,
        canonical: "https://a5mos.studio/manage",
        robots: "noindex, nofollow",
      },
    ];

    for (const item of cases) {
      window.history.pushState({}, "", item.path);
      const { unmount } = render(<App />);
      expect(await screen.findByRole("heading", { level: 1, name: item.heading })).toBeInTheDocument();
      expect(document.title).toMatch(item.title);
      expect(document.querySelector('meta[name="description"]')?.getAttribute("content")?.length).toBeGreaterThan(20);
      expect(document.querySelector('meta[name="robots"]')?.getAttribute("content")).toBe(item.robots);
      expect(document.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(item.canonical);
      unmount();
    }
  });

  it("supports mobile navigation drawer and browser back/forward popstate transitions", async () => {
    render(<App />);
    const toggle = screen.getByRole("button", { name: /Toggle navigation/i });
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");

    const mobileDocsLinks = screen.getAllByRole("link", { name: "Documentation" });
    fireEvent.click(mobileDocsLinks[mobileDocsLinks.length - 1]!);
    expect(await screen.findByRole("heading", { level: 1, name: /^Documentation$/i })).toBeInTheDocument();
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    const primaryNavigation = screen.getByRole("navigation", { name: "Primary" });
    fireEvent.click(within(primaryNavigation).getByRole("link", { name: "Gallery" }));
    expect(await screen.findByText(/Atmos in focus\./i)).toBeInTheDocument();

    // Simulate browser Back to /docs, then Forward to /gallery
    window.history.pushState({}, "", "/docs");
    fireEvent(window, new PopStateEvent("popstate"));
    expect(await screen.findByRole("heading", { level: 1, name: /^Documentation$/i })).toBeInTheDocument();

    window.history.pushState({}, "", "/gallery");
    fireEvent(window, new PopStateEvent("popstate"));
    expect(await screen.findByText(/Atmos in focus\./i)).toBeInTheDocument();
  });

  it("hydrates prerendered HTML for all 11 public routes with Analytics and matchMedia without hydration mismatches", async () => {
    const origMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }));

    try {
      for (const pathname of PRERENDER_ROUTES) {
        window.history.pushState({}, "", pathname);
        const rendered = renderRoute(pathname);
        const container = document.createElement("div");
        container.innerHTML = rendered.html;
        document.body.appendChild(container);

        const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
        let root: ReturnType<typeof hydrateRoot> | null = null;
        try {
          await act(async () => {
            root = hydrateRoot(
              container,
              <StrictMode>
                <App />
                <Analytics />
              </StrictMode>,
            );
          });
          const hydrationErrors = errorSpy.mock.calls.filter((call) =>
            String(call[0]).toLowerCase().includes("hydrat") || String(call[0]).includes("418"),
          );
          expect(hydrationErrors).toHaveLength(0);
          expect(container.querySelectorAll("h1")).toHaveLength(1);
          expect(container.textContent?.trim().length).toBeGreaterThan(100);
        } finally {
          await act(async () => {
            root?.unmount();
          });
          errorSpy.mockRestore();
          container.remove();
        }
      }
      const analyticsScripts = document.head.querySelectorAll('script[src*="va.vercel-scripts.com"], script[src*="/_vercel/insights/script.js"]');
      expect(analyticsScripts.length).toBeLessThanOrEqual(1);
    } finally {
      window.matchMedia = origMatchMedia;
    }
  });

  it("omits unavailable fallbacks from /peach SSR HTML and displays configured Paddle prices after hydration", async () => {
    const rendered = renderRoute("/peach");
    expect(rendered.html).not.toContain("Unavailable");
    expect(rendered.html).not.toContain("Price pending");
    expect(rendered.html).not.toContain("Checkout unavailable");
    expect(rendered.html).toContain("Loading live pricing");

    const pricePreviewMock = vi.fn().mockResolvedValue({
      data: {
        currencyCode: "INR",
        details: {
          lineItems: [
            { price: { id: "pri_1" }, formattedTotals: { total: "₹149.00" } },
            { price: { id: "pri_3" }, formattedTotals: { total: "₹299.00" } },
            { price: { id: "pri_5" }, formattedTotals: { total: "₹449.00" } },
          ],
        },
      },
    });
    initializePaddleMock.mockResolvedValue({
      PricePreview: pricePreviewMock,
      Checkout: { open: vi.fn() },
    });

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/peach/config")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              edition: "Atmos Peach",
              environment: "production",
              paddleClientToken: "live_test_token",
              deliveryConfigured: true,
              checkoutEnabled: true,
              countryCode: "IN",
              tiers: [
                { tier: "PEACH_1_DEVICE", label: "Atmos Peach — 1 Device", maxDevices: 1, subtitle: "1 PC", configured: true, priceId: "pri_1" },
                { tier: "PEACH_3_DEVICES", label: "Atmos Peach — 3 Devices", maxDevices: 3, subtitle: "3 PCs", configured: true, priceId: "pri_3" },
                { tier: "PEACH_5_DEVICES", label: "Atmos Peach — 5 Devices", maxDevices: 5, subtitle: "5 PCs", configured: true, priceId: "pri_5" },
              ],
            }),
            { status: 200 },
          ),
        );
      }
      return Promise.reject(new Error("Unexpected fetch in test"));
    });

    const origMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }));

    window.history.pushState({}, "", "/peach");
    const container = document.createElement("div");
    container.innerHTML = rendered.html;
    document.body.appendChild(container);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    let root: ReturnType<typeof hydrateRoot> | null = null;

    try {
      await act(async () => {
        root = hydrateRoot(
          container,
          <StrictMode>
            <App />
            <Analytics />
          </StrictMode>,
        );
      });

      const hydrationErrors = errorSpy.mock.calls.filter((call) =>
        String(call[0]).toLowerCase().includes("hydrat") || String(call[0]).includes("418"),
      );
      expect(hydrationErrors).toHaveLength(0);

      expect(await within(container).findByText("₹149.00 · One-time lifetime")).toBeInTheDocument();
      expect(within(container).getByText("₹299.00 · One-time lifetime")).toBeInTheDocument();
      expect(within(container).getByText("₹449.00 · One-time lifetime")).toBeInTheDocument();
      expect(within(container).getByText("₹299.00 (INR)")).toBeInTheDocument();

      const buyButton = within(container).getByRole("button", { name: /Buy Atmos Peach — 3 Devices/i });
      expect(buyButton).toBeEnabled();
      expect(within(container).queryByText("Unavailable")).not.toBeInTheDocument();
      expect(within(container).queryByText("Price pending")).not.toBeInTheDocument();
      expect(within(container).queryByText("Checkout unavailable")).not.toBeInTheDocument();
      expect(within(container).queryByLabelText("Billing country")).not.toBeInTheDocument();

      expect(fetchSpy).toHaveBeenCalledWith("/api/peach/config");
      expect(getPaddleInstanceMock).toHaveBeenCalled();
      expect(initializePaddleMock).toHaveBeenCalledTimes(1);
      expect(initializePaddleMock).toHaveBeenCalledWith(
        expect.objectContaining({
          environment: "production",
          token: "live_test_token",
          eventCallback: expect.any(Function),
        }),
      );
      expect(pricePreviewMock).toHaveBeenCalledTimes(1);
      expect(pricePreviewMock).toHaveBeenCalledWith({
        items: [
          { priceId: "pri_1", quantity: 1 },
          { priceId: "pri_3", quantity: 1 },
          { priceId: "pri_5", quantity: 1 },
        ],
        address: { countryCode: "IN" },
      });
    } finally {
      await act(async () => {
        root?.unmount();
      });
      errorSpy.mockRestore();
      container.remove();
      window.matchMedia = origMatchMedia;
    }
  });

  it("exits Peach loading state cleanly if /api/peach/config returns an HTTP error", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/peach/config")) {
        return Promise.resolve(new Response(JSON.stringify({ error: "Origin not allowed." }), { status: 403 }));
      }
      return Promise.reject(new Error("Offline"));
    });

    window.history.pushState({}, "", "/peach");
    render(<App />);
    expect(await screen.findByRole("button", { name: /Checkout unavailable/i })).toBeDisabled();
    expect(screen.getAllByText("Unavailable")).toHaveLength(3);
    expect(screen.getByText("Price pending")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Retry pricing config/i })).toBeInTheDocument();
    expect(initializePaddleMock).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalledWith("/api/peach/checkout", expect.anything());
  });

  it("keeps the Buy button disabled while Paddle SDK is loading after config succeeds and enables once ready", async () => {
    let resolvePaddle!: (value: unknown) => void;
    initializePaddleMock.mockReturnValue(
      new Promise((resolve) => {
        resolvePaddle = resolve;
      }),
    );

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/peach/config")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              edition: "Atmos Peach",
              environment: "production",
              paddleClientToken: "live_test_token",
              deliveryConfigured: true,
              checkoutEnabled: true,
              countryCode: "IN",
              tiers: [
                { tier: "PEACH_1_DEVICE", label: "Atmos Peach — 1 Device", maxDevices: 1, subtitle: "1 PC", configured: true, priceId: "pri_1" },
                { tier: "PEACH_3_DEVICES", label: "Atmos Peach — 3 Devices", maxDevices: 3, subtitle: "3 PCs", configured: true, priceId: "pri_3" },
                { tier: "PEACH_5_DEVICES", label: "Atmos Peach — 5 Devices", maxDevices: 5, subtitle: "5 PCs", configured: true, priceId: "pri_5" },
              ],
            }),
            { status: 200 },
          ),
        );
      }
      return Promise.reject(new Error("Unexpected fetch"));
    });

    window.history.pushState({}, "", "/peach");
    render(<App />);

    // Server config has resolved with configured: true, but Paddle SDK is still pending
    await waitFor(() => expect(initializePaddleMock).toHaveBeenCalledTimes(1));
    const loadingBtn = screen.getByRole("button", { name: /Loading checkout/i });
    expect(loadingBtn).toBeDisabled();
    expect(screen.getAllByText("Loading live pricing… · Lifetime")).toHaveLength(3);
    expect(screen.getByText("Loading price…")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Buy Atmos Peach/i })).not.toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalledWith("/api/peach/checkout", expect.anything());

    // Simulate CDN Paddle.js finishing after React mounted
    const pricePreviewMock = vi.fn().mockResolvedValue({
      data: {
        currencyCode: "INR",
        details: {
          lineItems: [
            { price: { id: "pri_1" }, formattedTotals: { total: "₹149.00" } },
            { price: { id: "pri_3" }, formattedTotals: { total: "₹299.00" } },
            { price: { id: "pri_5" }, formattedTotals: { total: "₹449.00" } },
          ],
        },
      },
    });
    await act(async () => {
      resolvePaddle({
        PricePreview: pricePreviewMock,
        Checkout: { open: vi.fn() },
      });
    });

    expect(await screen.findByText("₹299.00 (INR)")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Buy Atmos Peach — 3 Devices/i })).toBeEnabled();
    expect(fetchSpy).not.toHaveBeenCalledWith("/api/peach/checkout", expect.anything());
  });

  it("disables Buy button on Paddle initialization failure and uses full-page reload on retry without duplicate SDK init or checkout transactions", async () => {
    const reloadSpy = vi.spyOn(paddlePageNavigation, "reloadPage").mockImplementation(() => {});
    initializePaddleMock.mockRejectedValueOnce(new Error("Failed to load Paddle.js - v1"));

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/peach/config")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              edition: "Atmos Peach",
              environment: "production",
              paddleClientToken: "live_test_token",
              deliveryConfigured: true,
              checkoutEnabled: true,
              countryCode: "IN",
              tiers: [
                { tier: "PEACH_1_DEVICE", label: "Atmos Peach — 1 Device", maxDevices: 1, subtitle: "1 PC", configured: true, priceId: "pri_1" },
                { tier: "PEACH_3_DEVICES", label: "Atmos Peach — 3 Devices", maxDevices: 3, subtitle: "3 PCs", configured: true, priceId: "pri_3" },
                { tier: "PEACH_5_DEVICES", label: "5 Devices", maxDevices: 5, subtitle: "5 PCs", configured: true, priceId: "pri_5" },
              ],
            }),
            { status: 200 },
          ),
        );
      }
      return Promise.reject(new Error("Unexpected fetch"));
    });

    window.history.pushState({}, "", "/peach");
    render(<App />);

    expect(
      await screen.findByText(/Unable to initialize Paddle Checkout right now/i),
    ).toBeInTheDocument();
    expect(screen.getByText("Checkout initialization failed")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Checkout unavailable/i })).toBeDisabled();
    expect(screen.queryByRole("button", { name: /Buy Atmos Peach/i })).not.toBeInTheDocument();
    const getPeachConfigCalls = () =>
      fetchSpy.mock.calls.filter(([input]) => String(input).includes("/api/peach/config"));
    expect(getPeachConfigCalls()).toHaveLength(1);
    expect(initializePaddleMock).toHaveBeenCalledTimes(1);
    expect(initializePaddleMock).toHaveBeenCalledWith(
      expect.objectContaining({
        environment: "production",
        token: "live_test_token",
        eventCallback: expect.any(Function),
      }),
    );
    expect(fetchSpy).not.toHaveBeenCalledWith("/api/peach/checkout", expect.anything());

    const retryBtn = screen.getByRole("button", { name: /Reload to retry checkout/i });
    fireEvent.click(retryBtn);

    expect(reloadSpy).toHaveBeenCalledTimes(1);
    expect(initializePaddleMock).toHaveBeenCalledTimes(1);
    expect(getPeachConfigCalls()).toHaveLength(1);
    expect(document.querySelectorAll('script[src*="paddle.js"]')).toHaveLength(0);
    expect(fetchSpy).not.toHaveBeenCalledWith("/api/peach/checkout", expect.anything());
  });

  it("treats undefined initializePaddle return as initialization failure and triggers safe reload retry without transactions", async () => {
    const reloadSpy = vi.spyOn(paddlePageNavigation, "reloadPage").mockImplementation(() => {});
    initializePaddleMock.mockResolvedValueOnce(undefined);

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/peach/config")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              edition: "Atmos Peach",
              environment: "production",
              paddleClientToken: "live_test_token",
              deliveryConfigured: true,
              checkoutEnabled: true,
              countryCode: "US",
              tiers: [
                { tier: "PEACH_1_DEVICE", label: "Atmos Peach — 1 Device", maxDevices: 1, subtitle: "1 PC", configured: true, priceId: "pri_1" },
                { tier: "PEACH_3_DEVICES", label: "Atmos Peach — 3 Devices", maxDevices: 3, subtitle: "3 PCs", configured: true, priceId: "pri_3" },
                { tier: "PEACH_5_DEVICES", label: "Atmos Peach — 5 Devices", maxDevices: 5, subtitle: "5 PCs", configured: true, priceId: "pri_5" },
              ],
            }),
            { status: 200 },
          ),
        );
      }
      return Promise.reject(new Error("Unexpected fetch"));
    });

    window.history.pushState({}, "", "/peach");
    render(<App />);

    expect(await screen.findByText("Checkout initialization failed")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Checkout unavailable/i })).toBeDisabled();
    expect(screen.queryByRole("button", { name: /Buy Atmos Peach/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Reload to retry checkout/i }));

    expect(reloadSpy).toHaveBeenCalledTimes(1);
    expect(initializePaddleMock).toHaveBeenCalledTimes(1);
    expect(document.querySelectorAll('script[src*="paddle.js"]')).toHaveLength(0);
    expect(fetchSpy).not.toHaveBeenCalledWith("/api/peach/checkout", expect.anything());
  });

  it("reuses an already-initialized getPaddleInstance SDK instance without calling initializePaddle twice", async () => {
    const pricePreviewMock = vi.fn().mockResolvedValue({
      data: {
        currencyCode: "USD",
        details: {
          lineItems: [
            { price: { id: "pri_1" }, formattedTotals: { total: "$1.61" } },
            { price: { id: "pri_3" }, formattedTotals: { total: "$3.24" } },
            { price: { id: "pri_5" }, formattedTotals: { total: "$4.86" } },
          ],
        },
      },
    });
    getPaddleInstanceMock.mockReturnValue({
      Initialized: true,
      PricePreview: pricePreviewMock,
      Checkout: { open: vi.fn() },
    });

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/peach/config")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              edition: "Atmos Peach",
              environment: "production",
              paddleClientToken: "live_test_token",
              deliveryConfigured: true,
              checkoutEnabled: true,
              countryCode: "US",
              tiers: [
                { tier: "PEACH_1_DEVICE", label: "Atmos Peach — 1 Device", maxDevices: 1, subtitle: "1 PC", configured: true, priceId: "pri_1" },
                { tier: "PEACH_3_DEVICES", label: "Atmos Peach — 3 Devices", maxDevices: 3, subtitle: "3 PCs", configured: true, priceId: "pri_3" },
                { tier: "PEACH_5_DEVICES", label: "Atmos Peach — 5 Devices", maxDevices: 5, subtitle: "5 PCs", configured: true, priceId: "pri_5" },
              ],
            }),
            { status: 200 },
          ),
        );
      }
      return Promise.reject(new Error("Unexpected fetch"));
    });

    window.history.pushState({}, "", "/peach");
    render(<App />);

    expect(await screen.findByText("$3.24 (USD)")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Buy Atmos Peach — 3 Devices/i })).toBeEnabled();
    expect(getPaddleInstanceMock).toHaveBeenCalled();
    expect(initializePaddleMock).not.toHaveBeenCalled();
    expect(document.querySelectorAll('script[src*="paddle.js"]')).toHaveLength(0);
    expect(fetchSpy).not.toHaveBeenCalledWith("/api/peach/checkout", expect.anything());
  });

  it("keeps Buy button enabled without fabricated prices when PricePreview fails after Paddle initialization", async () => {
    const pricePreviewMock = vi.fn().mockRejectedValue(new Error("Preview timeout"));
    initializePaddleMock.mockResolvedValue({
      PricePreview: pricePreviewMock,
      Checkout: { open: vi.fn() },
    });

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/peach/config")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              edition: "Atmos Peach",
              environment: "production",
              paddleClientToken: "live_test_token",
              deliveryConfigured: true,
              checkoutEnabled: true,
              countryCode: "IN",
              tiers: [
                { tier: "PEACH_1_DEVICE", label: "Atmos Peach — 1 Device", maxDevices: 1, subtitle: "1 PC", configured: true, priceId: "pri_1" },
                { tier: "PEACH_3_DEVICES", label: "Atmos Peach — 3 Devices", maxDevices: 3, subtitle: "3 PCs", configured: true, priceId: "pri_3" },
                { tier: "PEACH_5_DEVICES", label: "Atmos Peach — 5 Devices", maxDevices: 5, subtitle: "5 PCs", configured: true, priceId: "pri_5" },
              ],
            }),
            { status: 200 },
          ),
        );
      }
      return Promise.reject(new Error("Unexpected fetch"));
    });

    window.history.pushState({}, "", "/peach");
    render(<App />);

    expect(await screen.findByText("Calculated in Paddle Checkout")).toBeInTheDocument();
    expect(screen.getAllByText("Price shown in checkout · Lifetime")).toHaveLength(3);
    expect(
      screen.getByText(/Live local price preview could not be fetched right now/i),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Buy Atmos Peach — 3 Devices/i })).toBeEnabled();

    // Must not show init error, server-unconfigured fallbacks, or fabricated currency numbers
    expect(screen.queryByText(/Unable to initialize Paddle Checkout right now/i)).not.toBeInTheDocument();
    expect(screen.queryByText("Unavailable")).not.toBeInTheDocument();
    expect(screen.queryByText("Price pending")).not.toBeInTheDocument();
    expect(screen.queryByText(/[₹$€£]\s*\d/)).not.toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalledWith("/api/peach/checkout", expect.anything());
  });

  it("displays live PricePreview pricing while keeping Buy disabled and showing pause message when checkoutEnabled is false", async () => {
    const pricePreviewMock = vi.fn().mockResolvedValue({
      data: {
        currencyCode: "INR",
        details: {
          lineItems: [
            { price: { id: "pri_1" }, formattedTotals: { total: "₹149.00" } },
            { price: { id: "pri_3" }, formattedTotals: { total: "₹299.00" } },
            { price: { id: "pri_5" }, formattedTotals: { total: "₹449.00" } },
          ],
        },
      },
    });
    initializePaddleMock.mockResolvedValue({
      PricePreview: pricePreviewMock,
      Checkout: { open: vi.fn() },
    });

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/peach/config")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              edition: "Atmos Peach",
              environment: "production",
              paddleClientToken: "live_test_token",
              deliveryConfigured: true,
              checkoutEnabled: false,
              countryCode: "IN",
              tiers: [
                { tier: "PEACH_1_DEVICE", label: "Atmos Peach — 1 Device", maxDevices: 1, subtitle: "1 PC", configured: true, priceId: "pri_1" },
                { tier: "PEACH_3_DEVICES", label: "Atmos Peach — 3 Devices", maxDevices: 3, subtitle: "3 PCs", configured: true, priceId: "pri_3" },
                { tier: "PEACH_5_DEVICES", label: "Atmos Peach — 5 Devices", maxDevices: 5, subtitle: "5 PCs", configured: true, priceId: "pri_5" },
              ],
            }),
            { status: 200 },
          ),
        );
      }
      return Promise.reject(new Error("Unexpected fetch"));
    });

    window.history.pushState({}, "", "/peach");
    render(<App />);

    expect(await screen.findByText("₹149.00 · One-time lifetime")).toBeInTheDocument();
    expect(screen.getByText("₹299.00 · One-time lifetime")).toBeInTheDocument();
    expect(screen.getByText("₹449.00 · One-time lifetime")).toBeInTheDocument();
    expect(screen.getByText("₹299.00 (INR)")).toBeInTheDocument();
    expect(
      screen.getByText("Purchases temporarily paused while we complete launch preparation."),
    ).toBeInTheDocument();

    const pausedBtn = screen.getByRole("button", { name: /Purchases paused/i });
    expect(pausedBtn).toBeDisabled();
    expect(screen.queryByRole("button", { name: /Buy Atmos Peach/i })).not.toBeInTheDocument();
    expect(screen.queryByText("Paddle Checkout")).not.toBeInTheDocument();
    expect(screen.queryByText("Unavailable")).not.toBeInTheDocument();
    expect(pricePreviewMock).toHaveBeenCalledTimes(1);
    expect(fetchSpy).not.toHaveBeenCalledWith("/api/peach/checkout", expect.anything());
  });

  it("scales down heavy WebGL effects to lite mode when hardware/reduced-motion/save-data indicates a constrained device", () => {
    const origMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("prefers-reduced-motion"),
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }));
    try {
      expect(viewportHooks.detectDevicePerformanceTier()).toBe("lite");
    } finally {
      window.matchMedia = origMatchMedia;
    }
  });
});
