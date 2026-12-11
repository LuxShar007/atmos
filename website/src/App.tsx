import { useEffect, useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { Analytics } from "@vercel/analytics/react";
import { AtmosMark } from "@/components/AtmosMark";
import { SignatureIntro } from "@/components/SignatureIntro";
import {
  CHANGELOG,
  STABLE_FALLBACK_RELEASE,
  STUDIO_NAME,
  type ChangelogEntry,
  type PublishedReleaseInfo,
} from "@/config/release";
import { DownloadPage } from "@/pages/DownloadPage";
import { FeaturesPage } from "@/pages/FeaturesPage";
import { GalleryPage } from "@/pages/GalleryPage";
import { HomePage, type WebsiteRoute } from "@/pages/HomePage";
import { ManageLicensePage } from "@/pages/ManageLicensePage";
import { PeachPage } from "@/pages/PeachPage";
import {
  ChangelogPage,
  ContactPage,
  DocumentationPage,
  PrivacyPage,
  RefundsPage,
  TermsPage,
  WelcomePage,
} from "@/pages/SecondaryPages";
import {
  fetchLatestStableRelease,
  type ReleaseMetadataStatus,
} from "@/services/releaseService";

const NAV_ITEMS: Array<{ id: WebsiteRoute; label: string; path: string }> = [
  { id: "features", label: "Features", path: "/features" },
  { id: "peach", label: "Editions", path: "/peach" },
  { id: "gallery", label: "Gallery", path: "/gallery" },
  { id: "changelog", label: "Changelog", path: "/changelog" },
  { id: "docs", label: "Documentation", path: "/docs" },
];

const ALL_ROUTES: Array<{ id: WebsiteRoute; path: string }> = [
  { id: "home", path: "/" },
  { id: "features", path: "/features" },
  { id: "peach", path: "/peach" },
  { id: "manage", path: "/manage" },
  { id: "welcome", path: "/welcome" },
  { id: "gallery", path: "/gallery" },
  { id: "download", path: "/download" },
  { id: "changelog", path: "/changelog" },
  { id: "docs", path: "/docs" },
  { id: "privacy", path: "/privacy" },
  { id: "terms", path: "/terms" },
  { id: "refunds", path: "/refunds" },
  { id: "contact", path: "/contact" },
];

const pageVariants = {
  enter: (direction: number) => ({
    opacity: 0, x: direction * 34, y: 16, scale: 0.986, filter: "blur(10px)",
  }),
  center: { opacity: 1, x: 0, y: 0, scale: 1, filter: "blur(0px)" },
  exit: (direction: number) => ({
    opacity: 0, x: direction * -28, y: -10, scale: 1.012, filter: "blur(9px)",
  }),
};

function resetWindowScroll() {
  const root = document.documentElement;
  const previousBehavior = root.style.scrollBehavior;
  root.style.scrollBehavior = "auto";
  window.scrollTo(0, 0);
  root.style.scrollBehavior = previousBehavior;
}

function routeFromPathname(pathname: string): WebsiteRoute {
  const clean = pathname.replace(/\/+$/, "") || "/";
  return ALL_ROUTES.find((item) => item.path === clean)?.id ?? "home";
}

export function App() {
  const [route, setRoute] = useState<WebsiteRoute>(() =>
    typeof window !== "undefined" ? routeFromPathname(window.location.pathname) : "home",
  );
  const routeRef = useRef(route);
  const [routeDirection, setRouteDirection] = useState(1);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [release, setRelease] = useState<PublishedReleaseInfo>(STABLE_FALLBACK_RELEASE);
  const [prerelease, setPrerelease] = useState<PublishedReleaseInfo | null>(null);
  const [stableChangelog, setStableChangelog] = useState<ChangelogEntry[]>(CHANGELOG);
  const [betaChangelog, setBetaChangelog] = useState<ChangelogEntry[]>([]);
  const [metadataStatus, setMetadataStatus] = useState<ReleaseMetadataStatus>("loading");
  const [metadataError, setMetadataError] = useState<string | null>(null);

  const loadMetadata = async (force = false) => {
    setMetadataStatus("loading");
    const res = await fetchLatestStableRelease(force);
    setRelease(res.release);
    setPrerelease(res.prerelease);
    setStableChangelog(res.stableChangelog);
    setBetaChangelog(res.betaChangelog);
    setMetadataStatus(res.status);
    setMetadataError(res.errorMessage);
  };

  useEffect(() => {
    void loadMetadata(false);
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const next = routeFromPathname(window.location.pathname);
      const currentIndex = ALL_ROUTES.findIndex((item) => item.id === routeRef.current);
      const nextIndex = ALL_ROUTES.findIndex((item) => item.id === next);
      setRouteDirection(nextIndex >= currentIndex ? 1 : -1);
      routeRef.current = next;
      setRoute(next);
      setMobileMenuOpen(false);
      resetWindowScroll();
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigate = (next: WebsiteRoute) => {
    if (next === routeRef.current) {
      setMobileMenuOpen(false);
      return;
    }
    const currentIndex = ALL_ROUTES.findIndex((item) => item.id === routeRef.current);
    const nextIndex = ALL_ROUTES.findIndex((item) => item.id === next);
    setRouteDirection(nextIndex >= currentIndex ? 1 : -1);
    routeRef.current = next;
    setRoute(next);
    setMobileMenuOpen(false);
    const target = ALL_ROUTES.find((item) => item.id === next)?.path ?? "/";
    if (window.location.pathname !== target) {
      window.history.pushState({}, "", target);
    }
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  };

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("atmos-home-scroll", route === "home");
    return () => root.classList.remove("atmos-home-scroll");
  }, [route]);

  useEffect(() => {
    const main = document.getElementById("main-content");
    if (!main) return;

    let activePage: HTMLElement | null = null;
    let revealObserver: IntersectionObserver | null = null;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const attachReveals = () => {
      const page = main.querySelector<HTMLElement>(`.site-page[data-motion-route="${route}"]`);
      if (!page) return;

      if (page !== activePage) {
        revealObserver?.disconnect();
        revealObserver = null;
        activePage = page;

        if (!reducedMotion && typeof IntersectionObserver !== "undefined") {
          revealObserver = new IntersectionObserver((entries, observer) => {
            entries.forEach((entry) => {
              if (!entry.isIntersecting) return;
              entry.target.classList.add("is-visible");
              observer.unobserve(entry.target);
            });
          }, { threshold: 0.12, rootMargin: "0px 0px -7% 0px" });
        }
      }

      const selector = [
        "h1", "h2", "h3", "p", "figure", "img",
        ".atmos-stage", ".features-v3-row", ".gallery-v3-card",
        ".peach-tier-card", "[data-motion-reveal]",
      ].join(",");
      const targets = Array.from(page.querySelectorAll<HTMLElement>(selector)).filter((element) => {
        if (element.closest("[data-motion-skip]")) return false;
        if (element.classList.contains("atmos-scroll-reveal")) return false;
        return element.style.opacity === "" && element.style.transform === "";
      });

      targets.forEach((element, index) => {
        element.classList.add("atmos-scroll-reveal");
        element.style.setProperty("--atmos-reveal-order", String(index % 5));
        if (reducedMotion || !revealObserver) {
          element.classList.add("is-visible");
        } else {
          revealObserver.observe(element);
        }
      });
    };

    attachReveals();
    const mutationObserver = new MutationObserver(attachReveals);
    mutationObserver.observe(main, { childList: true, subtree: true });
    return () => {
      mutationObserver.disconnect();
      revealObserver?.disconnect();
    };
  }, [route]);

  return (
    <>
      <Analytics />
      <MotionConfig reducedMotion="user">
      <div className="flex min-h-screen flex-col text-[#F5F5F7]">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-[#7C5CFF] focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-white"
        >
          Skip to content
        </a>

        <SignatureIntro />

        <header className="site-header sticky top-0 z-30 pt-3 sm:pt-4">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="site-nav-shell flex h-14 items-center justify-between rounded-2xl border border-white/10 bg-[#0C0C11]/85 px-4 shadow-[0_16px_40px_-16px_rgba(0,0,0,0.85)] backdrop-blur-xl">
              <span className="nav-glass-glint" aria-hidden="true" />
              <button
                type="button"
                onClick={() => navigate("home")}
                aria-current={route === "home" ? "page" : undefined}
                className="site-nav-brand flex items-center gap-2.5 rounded-lg text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B8A9FF]"
              >
                <AtmosMark className="h-6 w-6 shrink-0" />
                <span className="text-sm font-semibold tracking-[0.16em] text-white">ATMOS</span>
              </button>

              <nav className="site-nav-links hidden items-center gap-1 md:flex" aria-label="Primary">
                {NAV_ITEMS.map((item) => {
                  const active = route === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigate(item.id)}
                      aria-current={active ? "page" : undefined}
                      className={`relative rounded-xl px-3 py-1.5 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B8A9FF] ${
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
                    </button>
                  );
                })}
              </nav>

              <div className="site-nav-actions flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigate("download")}
                  aria-current={route === "download" ? "page" : undefined}
                  className="hidden rounded-xl bg-[#7C5CFF] px-3.5 py-1.5 text-xs font-semibold text-white shadow-[0_6px_20px_-4px_rgba(124,92,255,0.6)] transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B8A9FF] sm:inline-flex"
                >
                  Download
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

            <AnimatePresence initial={false}>
              {mobileMenuOpen && (
                <motion.div
                  key="mobile-navigation"
                  initial={{ opacity: 0, y: -8, scale: 0.985 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.99 }}
                  transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                  className="mt-2 rounded-2xl border border-white/10 bg-[#0C0C11]/95 p-3 backdrop-blur-xl md:hidden"
                >
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      { id: "home" as const, label: "Home" },
                      ...NAV_ITEMS,
                      { id: "download" as const, label: "Download" },
                      { id: "manage" as const, label: "Manage Devices" },
                      { id: "terms" as const, label: "Terms" },
                      { id: "privacy" as const, label: "Privacy" },
                      { id: "refunds" as const, label: "Refunds" },
                      { id: "contact" as const, label: "Contact" },
                    ].map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => navigate(item.id)}
                        aria-current={route === item.id ? "page" : undefined}
                        className={`rounded-xl px-3 py-2 text-left text-xs font-medium ${
                          route === item.id ? "bg-white/10 text-white" : "text-white/70"
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </header>

        <main id="main-content" className="site-main mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
          <AnimatePresence mode="wait" custom={routeDirection}>
            <motion.div
              className="site-page"
              data-motion-route={route}
              key={route}
              custom={routeDirection}
              variants={pageVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
            >
              {route === "home" && <HomePage release={release} onNavigate={navigate} />}
              {route === "features" && <FeaturesPage />}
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
                />
              )}
              {route === "changelog" && (
                <ChangelogPage stableEntries={stableChangelog} betaEntries={betaChangelog} />
              )}
              {route === "docs" && <DocumentationPage />}
              {route === "privacy" && <PrivacyPage />}
              {route === "terms" && <TermsPage />}
              {route === "refunds" && <RefundsPage />}
              {route === "contact" && <ContactPage onNavigate={navigate} />}
            </motion.div>
          </AnimatePresence>
        </main>

        {route !== "home" && <footer className="site-footer border-t border-white/8 py-8">
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 text-xs text-white/55 sm:flex-row sm:px-6">
            <span className="inline-flex items-center gap-2">
              <AtmosMark className="h-4 w-4 shrink-0" />
              <span>Atmos · {STUDIO_NAME}</span>
            </span>
            <div className="flex flex-wrap items-center gap-5">
              <button type="button" onClick={() => navigate("download")} className="hover:text-white">
                Releases &amp; Checksums
              </button>
              <button type="button" onClick={() => navigate("peach")} className="hover:text-white">
                Atmos Peach
              </button>
              <button type="button" onClick={() => navigate("manage")} className="hover:text-white">
                Manage License
              </button>
              <button type="button" onClick={() => navigate("terms")} className="hover:text-white">
                Terms
              </button>
              <button type="button" onClick={() => navigate("privacy")} className="hover:text-white">
                Privacy
              </button>
              <button type="button" onClick={() => navigate("refunds")} className="hover:text-white">
                Refunds
              </button>
              <button type="button" onClick={() => navigate("contact")} className="hover:text-white">
                Contact
              </button>
            </div>
          </div>
        </footer>}
      </div>
      </MotionConfig>
    </>
  );
}
