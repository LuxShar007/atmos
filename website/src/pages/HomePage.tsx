import { useState } from "react";
import { ArrowRight, Code2, Download } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import {
  CONTRIBUTING_URL,
  INSTALLER_FILENAME,
  ISSUES_URL,
  REPO_URL,
  type PublishedReleaseInfo,
} from "@/config/release";

export type WebsiteRoute =
  | "home"
  | "features"
  | "gallery"
  | "peach"
  | "manage"
  | "welcome"
  | "download"
  | "changelog"
  | "docs"
  | "privacy"
  | "terms"
  | "refunds"
  | "opensource";

interface HomePageProps {
  release: PublishedReleaseInfo;
  onNavigate: (route: WebsiteRoute) => void;
}

const PRODUCT_SURFACES = [
  {
    id: "home",
    label: "Home",
    src: "/screenshots/home.png",
    alt: "Atmos Home dashboard showing Drift scene and active media controls",
  },
  {
    id: "orb",
    label: "Crystal Orb",
    src: "/screenshots/companion.png",
    alt: "Atmos Crystal Orb floating companion controller",
  },
  {
    id: "atmosphere",
    label: "Atmosphere",
    src: "/screenshots/atmosphere.png",
    alt: "Atmos Atmosphere tab with WebGL2 scenes and quality profiles",
  },
  {
    id: "pulse",
    label: "Pulse",
    src: "/screenshots/pulse.png",
    alt: "Atmos Pulse WASAPI loopback audio reactivity settings",
  },
  {
    id: "lyrics",
    label: "Synced Lyrics",
    src: "/screenshots/lyrics.png",
    alt: "Atmos Synced Lyrics stage and offset editor",
  },
  {
    id: "widgets",
    label: "Widgets",
    src: "/screenshots/widgets.png",
    alt: "Atmos desktop widgets configuration",
  },
];

const ATMOSPHERE_SCENES = [
  { id: "drift", name: "Drift", primary: "#7C5CFF", secondary: "#211645" },
  { id: "aurora", name: "Aurora", primary: "#36D1B7", secondary: "#173348" },
  { id: "still", name: "Still", primary: "#6C7899", secondary: "#181C26" },
  { id: "pulse", name: "Pulse", primary: "#E85D90", secondary: "#3E1630" },
  { id: "focus", name: "Focus", primary: "#D8A85B", secondary: "#2B2214" },
];

export function HomePage({ release, onNavigate }: HomePageProps) {
  const [surface, setSurface] = useState(PRODUCT_SURFACES[0]);
  const [scene, setScene] = useState(ATMOSPHERE_SCENES[0]);
  const [orbMode, setOrbMode] = useState<"expanded" | "mini-dot">("expanded");

  return (
    <div className="space-y-28 pb-12">
      {/* 1. Cinematic Hero */}
      <section className="relative pt-8 sm:pt-14">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-12 left-1/2 -z-10 h-96 w-[min(94vw,860px)] -translate-x-1/2 rounded-full opacity-75 blur-[130px]"
          style={{
            background: "radial-gradient(circle, rgba(124,92,255,0.28), rgba(54,209,183,0.08) 65%, transparent)",
          }}
        />

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto max-w-4xl text-center"
        >
          <p className="text-xs font-medium tracking-[0.26em] text-[#B8A9FF] uppercase">
            Atmos · Windows x64 · v{release.version}
          </p>
          <h1 className="mt-5 bg-gradient-to-b from-white via-white to-white/60 bg-clip-text text-5xl font-semibold tracking-[-0.035em] text-transparent sm:text-7xl">
            Your desktop, in tune with your world.
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-white/65 sm:text-lg">
            Real-time WebGL2 scenes, local WASAPI audio reactivity, synced lyrics, and a translucent
            floating companion for Windows.
          </p>

          <div className="mt-9 flex flex-wrap items-center justify-center gap-3.5">
            {release.installerAvailable && release.installerUrl ? (
              <a
                href={release.installerUrl}
                download={INSTALLER_FILENAME}
                className="inline-flex items-center gap-2 rounded-xl bg-[#7C5CFF] px-6 py-3.5 text-sm font-semibold text-white shadow-[0_14px_34px_-8px_rgba(124,92,255,0.8)] transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B8A9FF]"
              >
                <Download className="h-4 w-4" />
                Download for Windows
              </a>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate("download")}
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/8 px-6 py-3.5 text-sm font-semibold text-white/85 transition hover:bg-white/12"
              >
                <Download className="h-4 w-4" />
                Download Details
              </button>
            )}
            <a
              href={REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-xl border border-white/12 bg-white/[0.04] px-5 py-3.5 text-sm font-medium text-white/85 transition hover:border-white/25 hover:bg-white/[0.08] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <Code2 className="h-4 w-4" />
              GitHub
            </a>
          </div>
        </motion.div>

        {/* 2. Interactive Product Showcase */}
        <div className="mt-14 space-y-4">
          <div
            className="flex flex-wrap items-center justify-center gap-1.5"
            role="tablist"
            aria-label="Atmos surfaces"
          >
            {PRODUCT_SURFACES.map((item) => {
              const selected = surface.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setSurface(item)}
                  className={`rounded-xl px-3.5 py-1.5 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B8A9FF] ${
                    selected
                      ? "border border-white/15 bg-white/12 text-white"
                      : "border border-transparent text-white/55 hover:text-white"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="atmos-stage overflow-hidden rounded-3xl p-2 sm:p-3">
            <AnimatePresence mode="wait">
              <motion.img
                key={surface.id}
                src={surface.src}
                alt={surface.alt}
                initial={{ opacity: 0, scale: 0.994 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="aspect-video w-full rounded-2xl object-cover"
              />
            </AnimatePresence>
          </div>
        </div>
      </section>

      {/* 3. Atmosphere Showcase */}
      <motion.section
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="atmos-stage relative overflow-hidden rounded-3xl p-6 sm:p-10"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full opacity-40 blur-[100px] transition-colors duration-500"
          style={{ background: `radial-gradient(circle, ${scene.primary}, ${scene.secondary})` }}
        />

        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-5">
            <h2 className="text-3xl font-semibold tracking-tight text-white">Atmosphere</h2>
            <p className="text-sm leading-relaxed text-white/65">
              Five real-time WebGL2 shaders with Canvas 2D fallback, album-art color extraction, and
              adaptive quality up to 144+ Hz.
            </p>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Atmosphere scene presets">
              {ATMOSPHERE_SCENES.map((item) => {
                const active = scene.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setScene(item)}
                    className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                      active
                        ? "border-white/25 bg-white/12 text-white"
                        : "border-white/10 bg-white/[0.03] text-white/65 hover:text-white"
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: item.primary }}
                    />
                    {item.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-7">
            <img
              src="/screenshots/atmosphere.png"
              alt="Atmos Atmosphere scene engine"
              loading="lazy"
              className="aspect-video w-full rounded-2xl border border-white/10 object-cover"
            />
          </div>
        </div>
      </motion.section>

      {/* 4. Crystal Orb Showcase */}
      <motion.section
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12"
      >
        <div className="lg:col-span-7">
          <div className="atmos-stage overflow-hidden rounded-3xl p-2">
            <img
              src="/screenshots/companion.png"
              alt="Atmos Crystal Orb floating companion controls"
              loading="lazy"
              className="aspect-video w-full rounded-2xl object-cover"
            />
          </div>
        </div>

        <div className="space-y-5 lg:col-span-5">
          <h2 className="text-3xl font-semibold tracking-tight text-white">Crystal Orb</h2>
          <p className="text-sm leading-relaxed text-white/65">
            A translucent floating controller with playback progress ring, drag-and-drop artwork
            tinting, sleep timer, and Mini Dot collapse.
          </p>

          <div className="atmos-stage rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-white/75">Orb Preview State</span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setOrbMode("expanded")}
                  className={`rounded-lg px-2.5 py-1 text-xs ${
                    orbMode === "expanded" ? "bg-[#7C5CFF] text-white" : "bg-white/5 text-white/60"
                  }`}
                >
                  Expanded
                </button>
                <button
                  type="button"
                  onClick={() => setOrbMode("mini-dot")}
                  className={`rounded-lg px-2.5 py-1 text-xs ${
                    orbMode === "mini-dot" ? "bg-[#7C5CFF] text-white" : "bg-white/5 text-white/60"
                  }`}
                >
                  Mini Dot
                </button>
              </div>
            </div>

            <div className="mt-4 flex h-20 items-center justify-center rounded-xl bg-black/40">
              {orbMode === "expanded" ? (
                <div className="flex items-center gap-3 rounded-2xl border border-white/15 bg-[#16161E]/95 px-4 py-2 text-xs text-white/85">
                  <span className="h-3 w-3 rounded-full bg-[#7C5CFF]" />
                  <span>Scene · Transport · Sleep · Wall</span>
                </div>
              ) : (
                <div className="flex h-9 w-9 items-center justify-center rounded-full border border-[#B8A9FF]/50 bg-[#7C5CFF]/25">
                  <span className="h-3 w-3 rounded-full bg-[#B8A9FF]" />
                </div>
              )}
            </div>
          </div>
        </div>
      </motion.section>

      {/* 5. Pulse & Synced Lyrics */}
      <motion.section
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="grid grid-cols-1 gap-6 lg:grid-cols-2"
      >
        <div className="atmos-stage overflow-hidden rounded-3xl p-6">
          <h2 className="text-2xl font-semibold text-white">Pulse</h2>
          <p className="mt-2 text-sm leading-relaxed text-white/65">
            Opt-in Windows WASAPI loopback processes Bass, Mid, and High bands locally in memory—no
            raw audio is ever saved or transmitted.
          </p>
          <img
            src="/screenshots/pulse.png"
            alt="Atmos Pulse WASAPI frequency controls"
            loading="lazy"
            className="mt-5 aspect-video w-full rounded-2xl border border-white/10 object-cover"
          />
        </div>

        <div className="atmos-stage overflow-hidden rounded-3xl p-6">
          <h2 className="text-2xl font-semibold text-white">Synced Lyrics</h2>
          <p className="mt-2 text-sm leading-relaxed text-white/65">
            Line-level `.lrc` sync, enhanced word-tag timing when present, offset studio, and 21
            motion presets including Star Nodes and Fisheye Lens.
          </p>
          <img
            src="/screenshots/lyrics.png"
            alt="Atmos Synced Lyrics engine"
            loading="lazy"
            className="mt-5 aspect-video w-full rounded-2xl border border-white/10 object-cover"
          />
        </div>
      </motion.section>

      {/* 6. Customization Showcase */}
      <motion.section
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="grid grid-cols-1 gap-6 lg:grid-cols-2"
      >
        <div className="atmos-stage overflow-hidden rounded-3xl p-6">
          <h2 className="text-2xl font-semibold text-white">Theme Studio</h2>
          <p className="mt-2 text-sm leading-relaxed text-white/65">
            Schema-validated `.atmos.json` themes with custom palette tokens, typography, and glass
            opacity.
          </p>
          <img
            src="/screenshots/studio.png"
            alt="Atmos Theme Studio"
            loading="lazy"
            className="mt-5 aspect-video w-full rounded-2xl border border-white/10 object-cover"
          />
        </div>

        <div className="atmos-stage overflow-hidden rounded-3xl p-6">
          <h2 className="text-2xl font-semibold text-white">Widgets & Modes</h2>
          <p className="mt-2 text-sm leading-relaxed text-white/65">
            Eight configurable desktop widgets and Personal Modes linking scenes, themes, and
            layouts.
          </p>
          <img
            src="/screenshots/widgets.png"
            alt="Atmos Widgets and Personal Modes"
            loading="lazy"
            className="mt-5 aspect-video w-full rounded-2xl border border-white/10 object-cover"
          />
        </div>
      </motion.section>

      {/* 7. Community & Download Action */}
      <section className="atmos-stage flex flex-col items-start justify-between gap-6 rounded-3xl p-8 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-semibold text-white">Atmos v{release.version} for Windows</h2>
          <p className="mt-1.5 text-sm text-white/65">
            {release.architecture} · {release.installerSizeLabel} · MPL-2.0 Open Source
          </p>
          <div className="mt-4 flex flex-wrap gap-4 text-xs font-medium text-[#B8A9FF]">
            <a href={REPO_URL} target="_blank" rel="noreferrer" className="hover:underline">
              Repository
            </a>
            <a href={CONTRIBUTING_URL} target="_blank" rel="noreferrer" className="hover:underline">
              Contributing
            </a>
            <button type="button" onClick={() => onNavigate("docs")} className="hover:underline">
              Documentation
            </button>
            <a href={ISSUES_URL} target="_blank" rel="noreferrer" className="hover:underline">
              Issues
            </a>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => onNavigate("download")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-white/5 px-4 py-2.5 text-xs font-medium text-white/85 hover:bg-white/10"
          >
            Checksums & Notes
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
          {release.installerAvailable && release.installerUrl && (
            <a
              href={release.installerUrl}
              download={INSTALLER_FILENAME}
              className="inline-flex items-center gap-2 rounded-xl bg-[#7C5CFF] px-5 py-2.5 text-xs font-semibold text-white hover:brightness-110"
            >
              <Download className="h-3.5 w-3.5" />
              Download {INSTALLER_FILENAME}
            </a>
          )}
        </div>
      </section>
    </div>
  );
}
