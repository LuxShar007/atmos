import { useEffect, useState } from "react";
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

function routeFromPathname(pathname: string): WebsiteRoute {
  const clean = pathname.replace(/\/+$/, "") || "/";
  return ALL_ROUTES.find((item) => item.path === clean)?.id ?? "home";
}

export function App() {
  const [route, setRoute] = useState<WebsiteRoute>(() =>
    typeof window !== "undefined" ? routeFromPathname(window.location.pathname) : "home",
  );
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
      setRoute(routeFromPathname(window.location.pathname));
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigate = (next: WebsiteRoute) => {
    setRoute(next);
    setMobileMenuOpen(false);
    const target = ALL_ROUTES.find((i) => i.id === next)?.path ?? "/";
    if (window.location.pathname !== target) {
      window.history.pushState({}, "", target);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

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
            <div className="site-meta-strip">
              <span>ATMOS / A PERSONAL LAYER FOR WINDOWS</span>
              <span>{release.tag} <i /> {release.installerAvailable ? "STABLE INSTALLER AVAILABLE" : "CHECK RELEASE AVAILABILITY"}</span>
            </div>
            <div className="site-nav-shell flex h-14 items-center justify-between rounded-2xl border border-white/10 bg-[#0C0C11]/85 px-4 shadow-[0_16px_40px_-16px_rgba(0,0,0,0.85)] backdrop-blur-xl">
              <span className="nav-glass-glint" aria-hidden="true" />
              <button
                type="button"
                onClick={() => navigate("home")}
                aria-current={route === "home" ? "page" : undefined}
                className="site-nav-brand flex items-center gap-2.5 rounded-lg text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B8A9FF]"
              >
                <AtmosMark className="h-6 w-6 shrink-0" />
                <span className="site-nav-wordmark"><b>ATMOS</b><small>DESKTOP, REIMAGINED</small></span>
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
                  className="atmos-chromatic-action hidden rounded-xl bg-[#7C5CFF] px-3.5 py-1.5 text-xs font-semibold text-white shadow-[0_6px_20px_-4px_rgba(124,92,255,0.6)] transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B8A9FF] sm:inline-flex"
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

            {mobileMenuOpen && (
              <div className="mt-2 rounded-2xl border border-white/10 bg-[#0C0C11]/95 p-3 backdrop-blur-xl md:hidden">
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
              </div>
            )}
          </div>
        </header>

        <main id="main-content" className="site-main mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
          <AnimatePresence mode="wait">
            <motion.div
              className={`site-page-frame site-page-frame-${route}`}
              key={route}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="site-atmosphere-field" aria-hidden="true">
                <span className="site-atmosphere-orbit site-atmosphere-orbit-one" />
                <span className="site-atmosphere-orbit site-atmosphere-orbit-two" />
                <span className="site-atmosphere-glow site-atmosphere-glow-one" />
                <span className="site-atmosphere-glow site-atmosphere-glow-two" />
                <span className="site-atmosphere-grain" />
              </div>
              <div className={`site-page site-page-${route}`}>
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
              </div>
            </motion.div>
          </AnimatePresence>
        </main>

        <footer className="site-footer site-footer-v2">
          <div className="site-footer-cta">
            <div>
              <span>MAKE SPACE FOR SOMETHING DIFFERENT</span>
              <h2>Your desktop.<br /><em>Your atmosphere.</em></h2>
            </div>
            <button type="button" className="atmos-chromatic-action" onClick={() => navigate("download")}>
              Get Atmos <span>↗</span>
            </button>
          </div>
          <div className="site-footer-grid">
            <div className="site-footer-brand">
              <span className="site-footer-mark"><AtmosMark className="h-6 w-6" /></span>
              <strong>ATMOS</strong>
              <p>A personal layer for Windows. Environments, sound and the details that make a desktop yours.</p>
              <span className="site-footer-studio">{STUDIO_NAME} · 2026</span>
            </div>
            <div className="site-footer-column">
              <span>EXPLORE</span>
              <button type="button" onClick={() => navigate("features")}>Features</button>
              <button type="button" onClick={() => navigate("gallery")}>Visual archive</button>
              <button type="button" onClick={() => navigate("changelog")}>What's new</button>
              <button type="button" onClick={() => navigate("docs")}>Documentation</button>
            </div>
            <div className="site-footer-column">
              <span>THE PRODUCT</span>
              <button type="button" onClick={() => navigate("download")}>Download Atmos</button>
              <button type="button" onClick={() => navigate("peach")}>Atmos Peach</button>
              <button type="button" onClick={() => navigate("manage")}>Manage devices</button>
              <a href={release.releaseUrl} target="_blank" rel="noreferrer">Latest release ↗</a>
            </div>
            <div className="site-footer-column">
              <span>SUPPORT &amp; LEGAL</span>
              <button type="button" onClick={() => navigate("contact")}>Contact &amp; support</button>
              <button type="button" onClick={() => navigate("privacy")}>Privacy</button>
              <button type="button" onClick={() => navigate("terms")}>Terms of license</button>
              <button type="button" onClick={() => navigate("refunds")}>Refund policy</button>
            </div>
          </div>
          <div className="site-footer-bottom">
            <span>DESIGNED FOR THE EVERYDAY. BUILT FOR WINDOWS.</span>
            <span>ATMOS / A5MOS STUDIO</span>
            <span>MADE WITH INTENTION ✳</span>
          </div>
        </footer>
      </div>
      </MotionConfig>
    </>
  );
}
