import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { SignatureIntro } from "@/components/SignatureIntro";
import { REPO_URL } from "@/config/release";
import { DownloadPage } from "@/pages/DownloadPage";
import { FeaturesPage } from "@/pages/FeaturesPage";
import { GalleryPage } from "@/pages/GalleryPage";
import { HomePage, type WebsiteRoute } from "@/pages/HomePage";
import {
  ChangelogPage,
  DocumentationPage,
  OpenSourcePage,
  PrivacyPage,
} from "@/pages/SecondaryPages";

const NAV_ITEMS: Array<{ id: WebsiteRoute; label: string; path: string }> = [
  { id: "home", label: "Home", path: "/" },
  { id: "features", label: "Features", path: "/features" },
  { id: "gallery", label: "Gallery", path: "/gallery" },
  { id: "download", label: "Download", path: "/download" },
  { id: "changelog", label: "Changelog", path: "/changelog" },
  { id: "docs", label: "Docs", path: "/docs" },
  { id: "privacy", label: "Privacy", path: "/privacy" },
  { id: "opensource", label: "Open Source", path: "/open-source" },
];

function routeFromPathname(pathname: string): WebsiteRoute {
  const clean = pathname.replace(/\/+$/, "") || "/";
  const found = NAV_ITEMS.find((item) => item.path === clean);
  return found?.id ?? "home";
}

export function App() {
  const [route, setRoute] = useState<WebsiteRoute>(() =>
    typeof window !== "undefined" ? routeFromPathname(window.location.pathname) : "home",
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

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
    const target = NAV_ITEMS.find((i) => i.id === next)?.path ?? "/";
    if (window.location.pathname !== target) {
      window.history.pushState({}, "", target);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="min-h-screen flex flex-col text-[#F5F5F7]">
      <SignatureIntro />

      <header className="sticky top-0 z-30 pt-3 sm:pt-4">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex h-14 items-center justify-between rounded-2xl border border-white/10 bg-[#0D0D12]/80 px-4 shadow-[0_16px_40px_-16px_rgba(0,0,0,0.85)] backdrop-blur-2xl">
            <button
              type="button"
              onClick={() => navigate("home")}
              className="flex items-center gap-2.5 text-left"
            >
              <img src="/atmos-icon.png" alt="Atmos" className="h-7 w-7 rounded-lg" />
              <span className="text-sm font-semibold tracking-[0.16em] text-white">ATMOS</span>
            </button>

            <nav className="hidden items-center gap-1 md:flex" aria-label="Primary">
              {NAV_ITEMS.map((item) => {
                const active = route === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    aria-current={active ? "page" : undefined}
                    className={`relative rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                      active ? "text-white" : "text-white/60 hover:text-white"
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

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigate("download")}
                className="hidden rounded-xl bg-[#7C5CFF] px-3.5 py-1.5 text-xs font-semibold text-white shadow-[0_6px_20px_-4px_rgba(124,92,255,0.6)] transition hover:brightness-110 sm:inline-flex"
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
            <div className="mt-2 rounded-2xl border border-white/10 bg-[#0D0D12]/95 p-3 backdrop-blur-xl md:hidden">
              <div className="grid grid-cols-2 gap-1.5">
                {NAV_ITEMS.map((item) => (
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

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-12 sm:px-6">
        <AnimatePresence mode="wait">
          <motion.div
            key={route}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          >
            {route === "home" && <HomePage onNavigate={navigate} />}
            {route === "features" && <FeaturesPage />}
            {route === "gallery" && <GalleryPage />}
            {route === "download" && <DownloadPage />}
            {route === "changelog" && <ChangelogPage />}
            {route === "docs" && <DocumentationPage />}
            {route === "privacy" && <PrivacyPage />}
            {route === "opensource" && <OpenSourcePage />}
          </motion.div>
        </AnimatePresence>
      </main>

      <footer className="border-t border-white/8 py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 text-xs text-white/50 sm:flex-row sm:px-6">
          <span>Atmos · MPL-2.0 Open Source</span>
          <div className="flex items-center gap-5">
            <button type="button" onClick={() => navigate("privacy")} className="hover:text-white">
              Privacy
            </button>
            <button type="button" onClick={() => navigate("docs")} className="hover:text-white">
              Documentation
            </button>
            <a href={REPO_URL} target="_blank" rel="noreferrer" className="hover:text-white">
              GitHub
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
