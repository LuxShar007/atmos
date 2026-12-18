import { Suspense, lazy, useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import { Menu, Moon, Sun, X } from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { AtmosMark } from "@/components/AtmosMark";
import { AtmosOrbCursor } from "@/components/AtmosOrbCursor";
import { AtmosRouteGlassSlab } from "@/components/AtmosUI";
import { useDevicePerformanceTier } from "@/hooks/useViewportMotion";
import {
  CookieConsentBanner,
  readStoredCookieConsent,
  saveCookieConsent,
  type CookieConsentChoice,
} from "@/components/CookieConsentBanner";
import { TopographicTerrain } from "@/components/reactdrops/topographic-terrain";
import { SignatureIntro } from "@/components/SignatureIntro";
import { WINDOWS_INSTALL_CONFIG } from "@/config/atmosMedia";
import {
  STABLE_FALLBACK_RELEASE,
  STUDIO_NAME,
  type PublishedReleaseInfo,
} from "@/config/release";
import { HomePage, type WebsiteRoute } from "@/pages/HomePage";
import {
  fetchLatestStableRelease,
  type ReleaseMetadataStatus,
} from "@/services/releaseService";

import { DownloadPage } from "@/pages/DownloadPage";
import { FeaturesPage } from "@/pages/FeaturesPage";
import { GalleryPage } from "@/pages/GalleryPage";
import { PeachPage } from "@/pages/PeachPage";
import {
  ContactPage,
  CookiesPage,
  DocumentationPage,
  PrivacyPage,
  RefundsPage,
  TermsPage,
} from "@/pages/SecondaryPages";

const ManageLicensePage = lazy(() =>
  import("@/pages/ManageLicensePage").then((m) => ({ default: m.ManageLicensePage })),
);
const WelcomePage = lazy(() =>
  import("@/pages/SecondaryPages").then((m) => ({ default: m.WelcomePage })),
);

const NAV_ITEMS: Array<{ id: WebsiteRoute; label: string; path: string }> = [
  { id: "features", label: "Features", path: "/features" },
  { id: "peach", label: "Editions", path: "/peach" },
  { id: "gallery", label: "Gallery", path: "/gallery" },
  { id: "docs", label: "Documentation", path: "/docs" },
];

export const ALL_ROUTES: Array<{ id: WebsiteRoute; path: string }> = [
  { id: "home", path: "/" },
  { id: "features", path: "/features" },
  { id: "peach", path: "/peach" },
  { id: "manage", path: "/manage" },
  { id: "welcome", path: "/welcome" },
  { id: "gallery", path: "/gallery" },
  { id: "download", path: "/download" },
  { id: "docs", path: "/docs" },
  { id: "privacy", path: "/privacy" },
  { id: "cookies", path: "/cookies" },
  { id: "terms", path: "/terms" },
  { id: "refunds", path: "/refunds" },
  { id: "contact", path: "/contact" },
];

export const PRERENDER_ROUTES = [
  "/",
  "/features",
  "/peach",
  "/gallery",
  "/download",
  "/docs",
  "/contact",
  "/privacy",
  "/terms",
  "/refunds",
  "/cookies",
] as const;

export function routeFromPathname(pathname: string): WebsiteRoute {
  const clean = pathname.replace(/\/+$/, "") || "/";
  return ALL_ROUTES.find((item) => item.path === clean)?.id ?? "not-found";
}

export function routePath(id: WebsiteRoute): string {
  return ALL_ROUTES.find((item) => item.id === id)?.path ?? "/";
}

export const SITE_ORIGIN = "https://a5mos.studio";

export const ROUTE_SEO: Record<
  WebsiteRoute,
  { title: string; description: string; robots?: string }
> = {
  home: {
    title: "Atmos by A5mos Studio — Audio-Reactive Desktop & Lyrics Engine for Windows",
    description:
      "Transform your Windows 10/11 desktop with GPU atmospheric scenes, synced kinetic lyrics, WASAPI audio reactivity, screen edge lighting, and glass widgets.",
  },
  features: {
    title: "Features — Atmos Scenes, Synced Lyrics, Edge Light & Widgets",
    description:
      "Explore Drift, Aurora, and Pulse shaders, 21 synced .lrc lyric presets, Beat-Orbit screen edge light, Theme Studio, and multi-monitor Windows support.",
  },
  peach: {
    title: "Atmos Free vs Atmos Peach — Lifetime Windows Editions & Pricing",
    description:
      "Start free forever with Atmos Free or upgrade once to Atmos Peach (1, 3, or 5 Windows PCs) for Aurora & Pulse scenes, Beat-Orbit edge light, and Theme Studio.",
  },
  gallery: {
    title: "Gallery — Atmos Windows Desktop Screenshots & Visuals",
    description:
      "See Atmos running on Windows 10 and 11: living wallpapers, synced lyrics stages, Atmos Orb companion, Theme Studio, and liquid-glass widgets.",
  },
  download: {
    title: "Download Atmos for Windows 10 & 11 (64-bit) — A5mos Studio",
    description:
      "Check system requirements, release channel status, and installation details for Atmos for Windows 10 and 11 (64-bit).",
  },
  docs: {
    title: "Documentation & Licensing Guide — Atmos for Windows",
    description:
      "Shortcuts, local SQLite themes, update integrity, and the complete Atmos Peach email-verification, Recovery Code, and device-transfer guide.",
  },
  manage: {
    title: "Manage Activated Devices & Key Recovery — Atmos Peach",
    description:
      "View activated Windows PCs, deactivate old devices, transfer your Atmos Peach licence, or replace a compromised key.",
    robots: "noindex, nofollow",
  },
  welcome: {
    title: "Welcome to Atmos Peach — A5mos Studio",
    description: "Your Atmos Peach upgrade confirmation and activation instructions for Windows.",
    robots: "noindex, nofollow",
  },
  contact: {
    title: "Contact & Support — A5mos Studio",
    description: "Reach A5mos Studio support for Atmos for Windows and Atmos Peach licensing help.",
  },
  privacy: {
    title: "Privacy Policy — A5mos Studio",
    description: "Atmos and Atmos Peach privacy policy in compliance with India's DPDP Act, 2023.",
  },
  cookies: {
    title: "Cookie Policy — A5mos Studio",
    description: "How Atmos uses essential browser storage and optional cookie preferences.",
  },
  terms: {
    title: "Terms of Service — A5mos Studio",
    description: "Software license and terms of service for Atmos Free and Atmos Peach.",
  },
  refunds: {
    title: "14-Day Refund Policy — A5mos Studio",
    description: "Refund eligibility and request instructions for Atmos Peach lifetime licenses.",
  },
  "not-found": {
    title: "Page Not Found — Atmos by A5mos Studio",
    description: "The requested Atmos page could not be found.",
    robots: "noindex, nofollow",
  },
};

const EMPTY_GRADIENT_COLORS = [] as unknown as NonNullable<
  React.ComponentProps<typeof TopographicTerrain>["gradientColors"]
>;

export function App({ initialPathname }: { initialPathname?: string } = {}) {
  const [route, setRoute] = useState<WebsiteRoute>(() =>
    routeFromPathname(
      initialPathname ?? (typeof window !== "undefined" ? window.location.pathname : "/"),
    ),
  );
  const [themeMode, setThemeMode] = useState<"dark" | "light">("dark");
  const [introActive, setIntroActive] = useState<boolean>(false);
  const perfTier = useDevicePerformanceTier();
  const [tabSwitching, setTabSwitching] = useState(false);
  const terrainHostRef = useRef<HTMLDivElement>(null);
  const terrainPointerRafRef = useRef<number>(0);
  const tabTimerRef = useRef<number | null>(null);
  const handleIntroComplete = useCallback(() => setIntroActive(false), []);
  const [, setCookieConsent] = useState<CookieConsentChoice | null>(null);

  useEffect(() => {
    return () => {
      if (terrainPointerRafRef.current !== 0) {
        window.cancelAnimationFrame(terrainPointerRafRef.current);
        terrainPointerRafRef.current = 0;
      }
    };
  }, []);
  const [showCookieBanner, setShowCookieBanner] = useState<boolean>(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const themeHydratedRef = useRef(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("atmos_theme_mode_v1");
      if (saved === "light") {
        setThemeMode("light");
      }
    } catch {
      // Ignore storage errors
    } finally {
      themeHydratedRef.current = true;
    }
    if (
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setIntroActive(true);
    }
    const storedConsent = readStoredCookieConsent();
    setCookieConsent(storedConsent);
    if (storedConsent === null) {
      setShowCookieBanner(true);
    }
  }, []);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.dataset.theme = themeMode;
    }
    if (!themeHydratedRef.current) return;
    try {
      window.localStorage.setItem("atmos_theme_mode_v1", themeMode);
    } catch {
      // Ignore storage errors
    }
  }, [themeMode]);
  const [release, setRelease] = useState<PublishedReleaseInfo>(STABLE_FALLBACK_RELEASE);
  const [prerelease, setPrerelease] = useState<PublishedReleaseInfo | null>(null);
  const [metadataStatus, setMetadataStatus] = useState<ReleaseMetadataStatus>("loading");
  const [metadataError, setMetadataError] = useState<string | null>(null);

  const loadMetadata = async (force = false) => {
    setMetadataStatus("loading");
    const res = await fetchLatestStableRelease(force);
    setRelease(res.release);
    setPrerelease(res.prerelease);
    setMetadataStatus(res.status);
    setMetadataError(res.errorMessage);
  };

  useEffect(() => {
    if ((WINDOWS_INSTALL_CONFIG.status as string) !== "coming-soon") {
      void loadMetadata(false);
    } else {
      setMetadataStatus("unavailable");
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setRoute(routeFromPathname(window.location.pathname));
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigate = (next: WebsiteRoute) => {
    setMobileMenuOpen(false);
    const reduced =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (next !== route && !reduced) {
      if (tabTimerRef.current !== null) {
        window.clearTimeout(tabTimerRef.current);
      }
      setTabSwitching(true);
      tabTimerRef.current = window.setTimeout(() => setTabSwitching(false), 1550);
    }
    setRoute(next);
    const target = ALL_ROUTES.find((i) => i.id === next)?.path ?? "/";
    if (window.location.pathname !== target) {
      window.history.pushState({}, "", target);
    }
    window.scrollTo({ top: 0, behavior: "auto" });
  };

  const handleRouteLinkClick = (
    e: MouseEvent<HTMLAnchorElement>,
    next: WebsiteRoute,
  ) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    e.preventDefault();
    navigate(next);
  };

  useEffect(() => {
    if (typeof document === "undefined") return;
    const seo = ROUTE_SEO[route] ?? ROUTE_SEO.home;
    const canonicalPath = route === "not-found" ? window.location.pathname : routePath(route);
    const canonicalUrl = `${SITE_ORIGIN}${canonicalPath}`;

    document.title = seo.title;
    const setMeta = (selector: string, content: string) => {
      const el = document.querySelector(selector);
      if (el) el.setAttribute("content", content);
    };
    setMeta('meta[name="description"]', seo.description);
    setMeta('meta[name="robots"]', seo.robots ?? "index, follow");
    setMeta('meta[property="og:title"]', seo.title);
    setMeta('meta[property="og:description"]', seo.description);
    setMeta('meta[property="og:url"]', canonicalUrl);
    const canonicalEl = document.querySelector('link[rel="canonical"]');
    if (canonicalEl) canonicalEl.setAttribute("href", canonicalUrl);
  }, [route]);

  const toggleThemeWithIris = (e: MouseEvent<HTMLButtonElement>) => {
    const next = themeMode === "dark" ? "light" : "dark";
    const reduced =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { ready: Promise<void> };
    };

    if (!doc.startViewTransition || reduced) {
      setThemeMode(next);
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y),
    );

    const transition = doc.startViewTransition(() => {
      flushSync(() => {
        document.documentElement.dataset.theme = next;
        setThemeMode(next);
      });
    });

    void transition.ready.then(() => {
      document.documentElement.animate(
        {
          clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${endRadius}px at ${x}px ${y}px)`],
        },
        {
          duration: 560,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          pseudoElement: "::view-transition-new(root)",
        },
      );
    });
  };

  return (
    <>
      <AtmosOrbCursor theme={themeMode} disabled={introActive} />
      <MotionConfig reducedMotion="user">
      <div
        className="relative min-h-screen text-[var(--atmos-text)]"
        onPointerMove={(e) => {
          if (terrainPointerRafRef.current !== 0) return;
          const clientX = e.clientX;
          const clientY = e.clientY;
          terrainPointerRafRef.current = window.requestAnimationFrame(() => {
            terrainPointerRafRef.current = 0;
            const terrainEl = terrainHostRef.current?.querySelector(".topographic-terrain");
            if (terrainEl) {
              terrainEl.dispatchEvent(
                new PointerEvent("pointermove", {
                  clientX,
                  clientY,
                  bubbles: false,
                }),
              );
            }
          });
        }}
      >
        <div ref={terrainHostRef} className="pointer-events-none fixed inset-0 z-0 h-screen w-full" aria-hidden="true">
          <TopographicTerrain
            key={themeMode}
            animateEntrance={true}
            scale={400}
            density={6}
            speed={1.5}
            distortion={2.4}
            lineWidth={0.5}
            opacity={0}
            seed={42}
            gradientDiffusion={0}
            surfaceColor={themeMode === "light" ? "#ffffff" : "#000000"}
            shadowColor={themeMode === "light" ? "#737373" : "#df77ee"}
            shadowAnimation="none"
            shadowCycleDuration={6}
            elevation={160}
            cameraTilt={38}
            cameraRotation={-20}
            cameraZoom={1}
            terraceSoftness={0.6}
            lightingBlend={0}
            lightDirection={315}
            lightIntensity={1}
            hover={0.45}
            hoverRadius={200}
            hoverFollow={0.16}
            hoverFade={0.8}
            grain={0.2}
            paused={introActive || tabSwitching || perfTier === "lite"}
            backgroundColor={themeMode === "light" ? "#ffffff" : "#07060c"}
            backgroundImage="none"
            gradientColors={EMPTY_GRADIENT_COLORS}
            lineColor="#000000"
            accentColor="#000000"
            height="100vh"
          />
        </div>

        <div className="relative z-20 flex min-h-screen flex-col">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-[#7C5CFF] focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-white"
        >
          Skip to content
        </a>

        <SignatureIntro onComplete={handleIntroComplete} />

        <header className="sticky top-0 z-30 pt-3 sm:pt-4">
          <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8">
            <div
              className={`flex h-14 items-center justify-between rounded-2xl border px-4 shadow-[0_16px_40px_-16px_rgba(0,0,0,0.45)] ${
                themeMode === "light"
                  ? "border-black/10 bg-white/95"
                  : "border-white/10 bg-[#0B0A12]/94"
              }`}
            >
              <a
                href={routePath("home")}
                onClick={(e) => handleRouteLinkClick(e, "home")}
                aria-current={route === "home" ? "page" : undefined}
                className="flex items-center gap-2.5 rounded-lg text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D5CAFF]"
              >
                <AtmosMark className="h-6 w-6 shrink-0" />
                <span className="text-xs font-semibold tracking-[0.18em] text-white">ATMOS</span>
              </a>

              <nav className="hidden items-center gap-1 md:flex" aria-label="Primary">
                {NAV_ITEMS.map((item) => {
                  const active = route === item.id;
                  return (
                    <a
                      key={item.id}
                      href={item.path}
                      onClick={(e) => handleRouteLinkClick(e, item.id)}
                      aria-current={active ? "page" : undefined}
                      className={`relative rounded-xl px-3 py-1.5 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D5CAFF] ${
                        active ? "text-white" : "text-white/65 hover:text-white"
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="atmos-nav-pill"
                          transition={{ type: "spring", stiffness: 420, damping: 34 }}
                          className="absolute inset-0 rounded-xl border border-white/10 bg-white/10"
                        />
                      )}
                      <span className="relative z-10">{item.label}</span>
                    </a>
                  );
                })}
              </nav>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleThemeWithIris}
                  aria-label={themeMode === "dark" ? "Switch to bright mode" : "Switch to dark mode"}
                  title={themeMode === "dark" ? "Switch to bright mode" : "Switch to dark mode"}
                  className={`rounded-xl border p-2 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D5CAFF] ${
                    themeMode === "light"
                      ? "border-black/12 bg-black/5 text-[#100e18] hover:bg-black/10"
                      : "border-white/12 bg-white/5 text-white/80 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {themeMode === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => navigate(WINDOWS_INSTALL_CONFIG.route)}
                  aria-current={route === "download" ? "page" : undefined}
                  className="hidden rounded-full bg-[#6848F5] px-4 py-1.5 text-xs font-semibold !text-white shadow-[0_6px_20px_-4px_rgba(104,72,245,0.55)] transition hover:bg-[#7C5CFF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D5CAFF] sm:inline-flex"
                >
                  {WINDOWS_INSTALL_CONFIG.ctaLabel}
                </button>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen((v) => !v)}
                  className="rounded-lg p-2 text-white/75 hover:bg-white/8 md:hidden"
                  aria-label="Toggle navigation"
                  aria-expanded={mobileMenuOpen}
                >
                  {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
                </button>
              </div>
            </div>

            {mobileMenuOpen && (
              <div className="mt-2 rounded-2xl border border-white/10 bg-[#0B0A12]/95 p-3 md:hidden">
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { id: "home" as const, label: "Home" },
                    ...NAV_ITEMS,
                    { id: "download" as const, label: WINDOWS_INSTALL_CONFIG.ctaLabel },
                    { id: "manage" as const, label: "Manage Devices" },
                    { id: "terms" as const, label: "Terms" },
                    { id: "privacy" as const, label: "Privacy" },
                    { id: "cookies" as const, label: "Cookies" },
                    { id: "refunds" as const, label: "Refunds" },
                    { id: "contact" as const, label: "Contact" },
                  ].map((item) => (
                    <a
                      key={item.id}
                      href={routePath(item.id)}
                      onClick={(e) => handleRouteLinkClick(e, item.id)}
                      aria-current={route === item.id ? "page" : undefined}
                      className={`rounded-xl px-3 py-2 text-left text-xs font-medium ${
                        route === item.id ? "bg-white/10 text-white" : "text-white/70"
                      }`}
                    >
                      {item.label}
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        </header>

        <main id="main-content" className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
          <AnimatePresence>
            {tabSwitching && (
              <motion.div
                key="tab-glass-slab"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className={`pointer-events-none fixed inset-0 z-40 flex items-center justify-center ${
                  themeMode === "light" ? "bg-[#f5f4fa]/88" : "bg-[#07060C]/85"
                }`}
                aria-hidden="true"
              >
                <AtmosRouteGlassSlab height={260} theme={themeMode} />
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence mode="wait">
            <motion.div
              key={route}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            >
              <Suspense fallback={null}>
                {route === "home" && <HomePage release={release} onNavigate={navigate} />}
                {route === "features" && <FeaturesPage onNavigate={navigate} />}
                {route === "peach" && <PeachPage onNavigate={navigate} />}
                {route === "manage" && <ManageLicensePage />}
                {route === "welcome" && <WelcomePage onNavigate={navigate} />}
                {route === "gallery" && <GalleryPage />}
                {route === "download" && (
                  <DownloadPage
                    release={release}
                    prerelease={prerelease}
                    metadataStatus={metadataStatus}
                    metadataError={metadataError}
                    onRefreshMetadata={() => void loadMetadata(true)}
                    onNavigate={navigate}
                  />
                )}
                {route === "docs" && <DocumentationPage />}
                {route === "privacy" && <PrivacyPage />}
                {route === "cookies" && <CookiesPage />}
                {route === "terms" && <TermsPage />}
                {route === "refunds" && <RefundsPage />}
                {route === "contact" && <ContactPage onNavigate={navigate} />}
                {route === "not-found" && (
                  <div className="atmos-panel mx-auto max-w-xl rounded-3xl p-8 text-center">
                    <h1 className="text-2xl font-semibold text-white">Page not found</h1>
                    <p className="mt-2 text-sm text-white/65">
                      The Atmos page you requested does not exist.
                    </p>
                    <a
                      href="/"
                      onClick={(e) => handleRouteLinkClick(e, "home")}
                      className="mt-5 inline-flex rounded-full bg-[#6848F5] px-5 py-2 text-xs font-semibold !text-white hover:bg-[#7C5CFF]"
                    >
                      Back to Home
                    </a>
                  </div>
                )}
              </Suspense>
            </motion.div>
          </AnimatePresence>
        </main>

        <footer
          className={`border-t ${
            themeMode === "light"
              ? "border-black/10 bg-white/92"
              : "border-white/10 bg-[#07060C]/90"
          }`}
        >
          <div className="mx-auto max-w-[1360px] px-4 py-12 sm:px-6 lg:px-8">
            <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
              <div className="space-y-3">
                <div className="flex items-center gap-2.5">
                  <AtmosMark className="h-6 w-6" />
                  <span className="text-xs font-semibold tracking-[0.18em] text-white">ATMOS</span>
                </div>
                <p className="max-w-xs text-xs leading-relaxed text-white/60">
                  A personal layer for Windows. Environments, sound, lyrics, and the details that
                  make a desktop yours.
                </p>
                <p className="text-[11px] tracking-wider text-white/40 uppercase">
                  {STUDIO_NAME} · 2026
                </p>
              </div>
              <div className="flex flex-col items-start gap-2.5 text-xs">
                <span className="text-[10px] font-semibold tracking-[0.16em] text-white/45 uppercase">Explore</span>
                <a href="/features" onClick={(e) => handleRouteLinkClick(e, "features")} className="text-white/70 hover:text-white">Features</a>
                <a href="/gallery" onClick={(e) => handleRouteLinkClick(e, "gallery")} className="text-white/70 hover:text-white">Gallery</a>
                <a href="/docs" onClick={(e) => handleRouteLinkClick(e, "docs")} className="text-white/70 hover:text-white">Documentation</a>
              </div>
              <div className="flex flex-col items-start gap-2.5 text-xs">
                <span className="text-[10px] font-semibold tracking-[0.16em] text-white/45 uppercase">Product</span>
                <a href="/download" onClick={(e) => handleRouteLinkClick(e, "download")} className="text-white/70 hover:text-white">{WINDOWS_INSTALL_CONFIG.ctaLabel}</a>
                <a href="/peach" onClick={(e) => handleRouteLinkClick(e, "peach")} className="text-white/70 hover:text-white">Atmos Peach</a>
                <a href="/manage" onClick={(e) => handleRouteLinkClick(e, "manage")} className="text-white/70 hover:text-white">Manage devices</a>
              </div>
              <div className="flex flex-col items-start gap-2.5 text-xs">
                <span className="text-[10px] font-semibold tracking-[0.16em] text-white/45 uppercase">Support &amp; Legal</span>
                <a href="/contact" onClick={(e) => handleRouteLinkClick(e, "contact")} className="text-white/70 hover:text-white">Contact &amp; support</a>
                <a href="/privacy" onClick={(e) => handleRouteLinkClick(e, "privacy")} className="text-white/70 hover:text-white">Privacy policy</a>
                <a href="/cookies" onClick={(e) => handleRouteLinkClick(e, "cookies")} className="text-white/70 hover:text-white">Cookie policy</a>
                <a href="/terms" onClick={(e) => handleRouteLinkClick(e, "terms")} className="text-white/70 hover:text-white">Terms of service</a>
                <a href="/refunds" onClick={(e) => handleRouteLinkClick(e, "refunds")} className="text-white/70 hover:text-white">Refund policy</a>
                <button type="button" onClick={() => setShowCookieBanner(true)} className="text-white/70 hover:text-white">Cookie preferences</button>
              </div>
            </div>
            <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-6 text-[11px] tracking-wider text-white/40 uppercase">
              <span>Built for Windows 10 &amp; 11</span>
              <span>Atmos · {STUDIO_NAME}</span>
            </div>
          </div>
        </footer>
        </div>
      </div>
      <CookieConsentBanner
        visible={showCookieBanner}
        onChoose={(choice) => {
          saveCookieConsent(choice);
          setCookieConsent(choice);
          setShowCookieBanner(false);
        }}
        onNavigate={(next) => {
          setShowCookieBanner(false);
          navigate(next);
        }}
      />
      </MotionConfig>
    </>
  );
}
