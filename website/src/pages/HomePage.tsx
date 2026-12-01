import { useState } from "react";
import { ArrowRight, Code2, Download, Keyboard, Monitor, Music2, Sparkles, Waves } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { CURRENT_RELEASE, INSTALLER_FILENAME, LATEST_INSTALLER_URL, REPO_URL } from "@/config/release";

export type WebsiteRoute =
  | "home"
  | "features"
  | "gallery"
  | "download"
  | "changelog"
  | "docs"
  | "privacy"
  | "opensource";

interface HomePageProps {
  onNavigate: (route: WebsiteRoute) => void;
}

const HERO_VIEWS = [
  {
    id: "home",
    label: "Home",
    src: "/screenshots/home.png",
    alt: "Atmos Home dashboard with live Drift scene and media controls",
  },
  {
    id: "atmosphere",
    label: "Atmosphere",
    src: "/screenshots/atmosphere.png",
    alt: "Atmos Atmosphere tab with WebGL2 scenes and quality controls",
  },
  {
    id: "pulse",
    label: "Pulse",
    src: "/screenshots/pulse.png",
    alt: "Atmos Pulse WASAPI audio reactivity and frequency band sliders",
  },
  {
    id: "lyrics",
    label: "Lyrics",
    src: "/screenshots/lyrics.png",
    alt: "Atmos Synced Lyrics engine with 20 motion presets and LRC editor",
  },
  {
    id: "companion",
    label: "Atmos Orb",
    src: "/screenshots/companion.png",
    alt: "Atmos Orb translucent floating companion controller",
  },
];

const SCENE_SWATCHES = [
  { name: "Drift", from: "#7C5CFF", to: "#2B1B5A" },
  { name: "Aurora", from: "#36D1B7", to: "#1C3D52" },
  { name: "Still", from: "#5C688A", to: "#1A1D28" },
  { name: "Pulse", from: "#FF5C8D", to: "#471836" },
  { name: "Focus", from: "#D8A85B", to: "#2F2516" },
];

export function HomePage({ onNavigate }: HomePageProps) {
  const [activeView, setActiveView] = useState(HERO_VIEWS[0]);
  const [activeScene, setActiveScene] = useState(SCENE_SWATCHES[0]);

  return (
    <div className="space-y-24">
      <section className="relative pt-6 sm:pt-10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-1/2 -z-10 h-80 w-[min(92vw,760px)] -translate-x-1/2 rounded-full bg-[#7C5CFF]/18 blur-[120px]"
        />

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto max-w-3xl text-center"
        >
          <p className="text-xs font-medium tracking-[0.22em] text-[#B8A9FF] uppercase">
            Windows x64 · v{CURRENT_RELEASE.version}
          </p>
          <h1 className="mt-4 bg-gradient-to-b from-white via-white to-white/65 bg-clip-text text-4xl font-semibold tracking-[-0.03em] text-transparent sm:text-6xl">
            Your desktop, alive with sound and light.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-white/60 sm:text-lg">
            Real-time WebGL2 shaders, native WASAPI audio reactivity, synced lyrics, and a
            translucent companion orb for Windows.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <a
              href={LATEST_INSTALLER_URL}
              download={INSTALLER_FILENAME}
              className="inline-flex items-center gap-2 rounded-xl bg-[#7C5CFF] px-5 py-3 text-sm font-semibold text-white shadow-[0_12px_32px_-8px_rgba(124,92,255,0.75)] transition hover:brightness-110"
            >
              <Download className="h-4 w-4" />
              Download for Windows
            </a>
            <button
              type="button"
              onClick={() => onNavigate("download")}
              className="inline-flex items-center gap-2 rounded-xl border border-white/12 bg-white/5 px-5 py-3 text-sm font-medium text-white/85 transition hover:bg-white/10"
            >
              Release Notes
              <ArrowRight className="h-4 w-4" />
            </button>
            <a
              href={REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 px-4 py-3 text-sm font-medium text-white/65 transition hover:border-white/20 hover:text-white"
            >
              <Code2 className="h-4 w-4" />
              GitHub
            </a>
          </div>
        </motion.div>

        <div className="mt-12 space-y-4">
          <div className="flex flex-wrap items-center justify-center gap-1.5" role="tablist" aria-label="Application views">
            {HERO_VIEWS.map((view) => {
              const selected = activeView.id === view.id;
              return (
                <button
                  key={view.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveView(view)}
                  className={`rounded-xl px-3.5 py-1.5 text-xs font-medium transition ${
                    selected
                      ? "border border-white/15 bg-white/12 text-white"
                      : "border border-transparent text-white/55 hover:text-white"
                  }`}
                >
                  {view.label}
                </button>
              );
            })}
          </div>

          <div className="atmos-glass relative overflow-hidden rounded-3xl p-2 sm:p-3">
            <AnimatePresence mode="wait">
              <motion.img
                key={activeView.id}
                src={activeView.src}
                alt={activeView.alt}
                initial={{ opacity: 0, scale: 0.992 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="aspect-video w-full rounded-2xl object-cover"
              />
            </AnimatePresence>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="atmos-glass relative overflow-hidden rounded-3xl p-7 lg:col-span-7">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-16 -right-16 h-64 w-64 rounded-full opacity-35 blur-3xl transition-colors duration-500"
            style={{ background: `radial-gradient(circle, ${activeScene.from}, ${activeScene.to})` }}
          />
          <Sparkles className="h-5 w-5 text-[#B8A9FF]" />
          <h2 className="mt-4 text-xl font-semibold text-white">Five Living Shaders</h2>
          <p className="mt-2 max-w-lg text-sm leading-relaxed text-white/60">
            Persistent WebGL2 rendering with Canvas 2D fallback, adaptive quality profiles, and
            display sync up to 144+ Hz.
          </p>

          <div className="mt-6 flex flex-wrap gap-2">
            {SCENE_SWATCHES.map((scene) => {
              const selected = activeScene.name === scene.name;
              return (
                <button
                  key={scene.name}
                  type="button"
                  onClick={() => setActiveScene(scene)}
                  className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                    selected
                      ? "border-white/25 bg-white/12 text-white"
                      : "border-white/8 bg-white/[0.03] text-white/65 hover:text-white"
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ background: scene.from }}
                  />
                  {scene.name}
                </button>
              );
            })}
          </div>
        </div>

        <div className="atmos-glass flex flex-col justify-between rounded-3xl p-7 lg:col-span-5">
          <div>
            <Waves className="h-5 w-5 text-[#B8A9FF]" />
            <h2 className="mt-4 text-xl font-semibold text-white">WASAPI Pulse Engine</h2>
            <p className="mt-2 text-sm leading-relaxed text-white/60">
              Opt-in Windows loopback capture splits Bass, Mid, and High bands in Rust to drive
              shaders, lyrics, and Beat Orbit edge lighting.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("features")}
            className="mt-6 inline-flex items-center gap-1.5 text-xs font-medium text-[#B8A9FF] hover:underline"
          >
            Explore all features
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="atmos-glass overflow-hidden rounded-3xl p-7 lg:col-span-6">
          <Music2 className="h-5 w-5 text-[#B8A9FF]" />
          <h2 className="mt-4 text-xl font-semibold text-white">20 Synced Lyrics Motions</h2>
          <p className="mt-2 text-sm leading-relaxed text-white/60">
            Timeline-locked playback with seek detection, playback-rate scaling, local `.lrc`
            scanning, and a tap-to-sync offset editor.
          </p>
          <img
            src="/screenshots/lyrics.png"
            alt="Atmos synced lyrics view"
            loading="lazy"
            className="mt-5 aspect-video w-full rounded-2xl border border-white/8 object-cover"
          />
        </div>

        <div className="atmos-glass overflow-hidden rounded-3xl p-7 lg:col-span-6">
          <Monitor className="h-5 w-5 text-[#B8A9FF]" />
          <h2 className="mt-4 text-xl font-semibold text-white">Atmos Orb & Widgets</h2>
          <p className="mt-2 text-sm leading-relaxed text-white/60">
            Floating companion orb with playback progress ring, drag-and-drop cover tinting,
            modular desktop widgets, and Home Display wallpaper mode.
          </p>
          <img
            src="/screenshots/companion.png"
            alt="Atmos Orb floating companion"
            loading="lazy"
            className="mt-5 aspect-video w-full rounded-2xl border border-white/8 object-cover"
          />
        </div>
      </section>

      <section className="atmos-glass flex flex-col items-start justify-between gap-6 rounded-3xl p-7 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3.5">
          <Keyboard className="mt-0.5 h-5 w-5 shrink-0 text-[#B8A9FF]" />
          <div>
            <h2 className="text-base font-semibold text-white">Instant Global Hotkeys</h2>
            <p className="mt-1 text-sm text-white/60">
              Summon the Atmos Orb, Home Display, or Lock Screen stage from anywhere in Windows.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3 text-xs text-white/70">
          <span className="flex items-center gap-1.5">
            <kbd className="atmos-kbd">Ctrl+Alt+O</kbd> Orb
          </span>
          <span className="flex items-center gap-1.5">
            <kbd className="atmos-kbd">Ctrl+Alt+W</kbd> Wallpaper
          </span>
          <span className="flex items-center gap-1.5">
            <kbd className="atmos-kbd">Ctrl+Alt+L</kbd> Lock Stage
          </span>
        </div>
      </section>
    </div>
  );
}
