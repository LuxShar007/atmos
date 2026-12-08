import { useState } from "react";
import { ArrowRight, Check, ChevronDown, Download, Sparkles } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { AtmosMark } from "@/components/AtmosMark";
import { SuperlocalOrbToken } from "@/components/SuperlocalOrbToken";
import {
  INSTALLER_FILENAME,
  STUDIO_NAME,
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
  | "contact"
  | "login"
  | "signup"
  | "verify-email"
  | "forgot-password"
  | "account";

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
  const [openAccordion, setOpenAccordion] = useState<string>("01");

  return (
    <div className="space-y-28 pb-12">
      {/* 1. Cinematic Hero (Superlocal 2026 Dot-Matrix & 3D Token Inspired) */}
      <section className="relative pt-8 sm:pt-14">
        <div
          aria-hidden="true"
          className="atmos-grain pointer-events-none absolute -inset-x-6 -top-8 bottom-0 -z-20 opacity-45 [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_78%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-12 left-1/2 -z-10 h-72 w-[min(90vw,760px)] -translate-x-1/2 rounded-full opacity-35 blur-[110px]"
          style={{
            background: "radial-gradient(circle, rgba(124,92,255,0.34), transparent 70%)",
          }}
        />

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto max-w-4xl text-center"
        >
          <p className="inline-flex items-center justify-center gap-2 text-xs font-medium tracking-[0.26em] text-[#B8A9FF] uppercase">
            <AtmosMark className="h-3.5 w-3.5 shrink-0" />
            <span>Atmos · {STUDIO_NAME} · Windows x64 · v{release.version}</span>
          </p>
          <h1 className="mt-5 text-5xl font-semibold tracking-[-0.035em] text-white sm:text-7xl">
            Your desktop. Your atmosphere.
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-white/65 sm:text-lg">
            Alive animated album artwork, real-time WebGL2 scenes, synced lyrics,
            twelve desktop widgets, and the floating Crystal Orb for Windows.
          </p>

          <div className="mt-9 flex flex-wrap items-center justify-center gap-3.5">
            {release.installerAvailable && release.installerUrl ? (
              <a
                href={release.installerUrl}
                download={INSTALLER_FILENAME}
                className="inline-flex items-center gap-2 rounded-xl bg-[#7C5CFF] px-6 py-3.5 text-sm font-semibold text-white transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B8A9FF]"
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
            <button
              type="button"
              onClick={() => onNavigate("peach")}
              className="inline-flex items-center gap-2 rounded-xl border border-white/14 bg-white/[0.04] px-5 py-3.5 text-sm font-medium text-white/90 transition hover:border-[#B8A9FF]/50 hover:bg-white/[0.08] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <Sparkles className="h-4 w-4 text-[#B8A9FF]" />
              Explore Atmos Peach
            </button>
          </div>

          {/* Interactive 3D Dot-Matrix Atmos Token */}
          <div className="mt-8">
            <SuperlocalOrbToken />
          </div>

          {/* Portfolio-inspired numbered quick-browse chips */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            {(
              [
                { num: "01", label: "Features", route: "features" },
                { num: "02", label: "Download", route: "download" },
                { num: "03", label: "Docs", route: "docs" },
                { num: "04", label: "Atmos Peach", route: "peach" },
              ] as const
            ).map((chip) => (
              <button
                key={chip.num}
                type="button"
                onClick={() => onNavigate(chip.route)}
                className="browse-chip cursor-pointer"
              >
                <span className="font-mono text-[11px] text-[#06b6d4]">{chip.num}</span>
                <span>{chip.label}</span>
                <ArrowRight className="h-3 w-3 opacity-60" />
              </button>
            ))}
          </div>
        </motion.div>

        {/* Superlocal-inspired Interactive System Accordion */}
        <div className="mx-auto mt-14 max-w-4xl">
          <div className="mb-3 flex items-center justify-between px-1 font-mono text-[11px] uppercase tracking-[0.22em] text-white/45">
            <span>System Index · v{release.version}</span>
            <span>Interactive Spec</span>
          </div>
          <div className="divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10 bg-[#08080c]/80 backdrop-blur-xl">
            {(
              [
                {
                  id: "01",
                  title: "Fluid Edge Light & Orb Bypass",
                  tag: "CLOCKWISE · RGB · BEAT",
                  detail:
                    "A beat-reactive liquid perimeter line that flows clockwise or anticlockwise in custom RGB or spectrum, and smoothly curves around the Atmos Orb in a semicircle wherever it sits on screen.",
                },
                {
                  id: "02",
                  title: "Water-Ripple Analog Clock",
                  tag: "LIQUID GLASS DIAL",
                  detail:
                    "Replaces static digital timestamps with a concentric water-rippling analog dial, rotating liquid caustics, and luminous hands.",
                },
                {
                  id: "03",
                  title: "4K Desktop Wallpapers & Dock",
                  tag: "4K UHD · REPOSITIONABLE",
                  detail:
                    "Categorized 4K UHD desktop wallpapers (Abstract, Nature, Minimal, Space, Cyber) paired with a scalable, draggable frosted-glass control dock.",
                },
                {
                  id: "04",
                  title: "Kinetic & Apple-Style Lyrics",
                  tag: "26 MOTION MODES",
                  detail:
                    "Dual flagship lyrics experiences with word-timed kinetic typography, Fisheye Lens, Spotlight, and live Atmos Orb preset cycling.",
                },
              ] as const
            ).map((row) => {
              const isOpen = openAccordion === row.id;
              return (
                <div key={row.id} className="transition-colors hover:bg-white/[0.02]">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenAccordion(isOpen ? "" : row.id)}
                    className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left"
                  >
                    <div className="flex items-center gap-4">
                      <span className="font-mono text-xs text-[#06b6d4]">{row.id}</span>
                      <span className="text-sm font-medium text-white sm:text-base">
                        {row.title}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="hidden rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 font-mono text-[10px] text-white/60 sm:inline">
                        {row.tag}
                      </span>
                      <ChevronDown
                        className={`h-4 w-4 text-white/50 transition-transform duration-200 ${
                          isOpen ? "rotate-180 text-[#B8A9FF]" : ""
                        }`}
                      />
                    </div>
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                        className="overflow-hidden"
                      >
                        <p className="px-5 pb-4 pl-12 text-xs leading-relaxed text-white/65 sm:text-sm">
                          {row.detail}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>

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

          <div className="atmos-stage overflow-hidden rounded-3xl p-2 transition-transform duration-300 hover:-translate-y-0.5 sm:p-3">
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

      {/* 3. Alive Motion Artwork Signature Experience */}
      <motion.section
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="atmos-stage rounded-3xl p-6 sm:p-10"
      >
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-6">
            <div className="text-xs font-medium tracking-wider text-[#B8A9FF] uppercase">
              Signature Experience · Alive Motion Artwork
            </div>
            <h2 className="text-3xl font-semibold tracking-tight text-white">
              Album art that breathes across your entire display.
            </h2>
            <p className="text-sm leading-relaxed text-white/65">
              Alive fills the 1920×1080 surface edge-to-edge without stretching or black bars,
              supporting authorized native motion assets, Atmos’s edge-preserving GPU depth-parallax
              engine for static covers, and custom looping videos.
            </p>
            <div className="grid grid-cols-1 gap-2.5 pt-1 text-xs text-white/75 sm:grid-cols-3">
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                <div className="font-semibold text-white">Native Motion</div>
                <div className="mt-1 text-white/55">Plays authorized motion loops when exposed.</div>
              </div>
              <div className="rounded-xl border border-[#7C5CFF]/35 bg-[#7C5CFF]/10 p-3">
                <div className="font-semibold text-white">Atmos Engine</div>
                <div className="mt-1 text-white/65">Edge-safe depth parallax &amp; ambient light.</div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                <div className="font-semibold text-white">Custom Loop</div>
                <div className="mt-1 text-white/55">Bring your own .mp4 or .webm loop.</div>
              </div>
            </div>
          </div>
          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-2xl border border-white/12 bg-black/40 p-2">
              <img
                src="/screenshots/atmosphere.png"
                alt="Atmos Alive Motion Artwork full-bleed desktop showcase"
                loading="lazy"
                className="aspect-video w-full rounded-xl object-cover"
              />
            </div>
          </div>
        </div>
      </motion.section>

      {/* 4. Atmosphere Showcase */}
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
            Line-level .lrc sync, enhanced word-tag timing when present, offset studio, and 21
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
            Schema-validated .atmos.json themes with custom palette tokens, typography, and glass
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
            Twelve configurable desktop widgets and Personal Modes linking scenes, themes, and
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

      {/* 7. Atmos Peach Premium Edition Preview */}
      <motion.section
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="atmos-stage rounded-3xl p-7 sm:p-10"
      >
        <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-center">
          <div className="max-w-xl space-y-3">
            <div className="text-xs font-medium tracking-wider text-[#B8A9FF] uppercase">
              Atmos Peach · One-Time Lifetime License
            </div>
            <h2 className="text-3xl font-semibold tracking-tight text-white">
              Unlock the full Atmos studio.
            </h2>
            <p className="text-sm leading-relaxed text-white/65">
              Start free with Atmos Free forever, or upgrade once to Atmos Peach for Aurora &amp;
              Pulse scenes, Volumetric Beat-Orbit edge lighting, multi-monitor wallpapers, Bass/Mid/High
              EQ, advanced widgets, and full Theme Studio import/export.
            </p>
            <div className="grid grid-cols-1 gap-2 pt-2 text-xs text-white/80 sm:grid-cols-2">
              {[
                "One-time payment — no subscription",
                "Same 6 Peach features on every tier",
                "₹149 (1 PC) · ₹299 (3 PCs) · ₹449 (5 PCs)",
                "Deactivate & transfer PCs anytime",
              ].map((pt) => (
                <div key={pt} className="flex items-center gap-2">
                  <Check className="h-3.5 w-3.5 shrink-0 text-[#36D1B7]" />
                  <span>{pt}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="flex shrink-0 flex-col gap-3 sm:flex-row lg:flex-col">
            <button
              type="button"
              onClick={() => onNavigate("peach")}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#7C5CFF] px-6 py-3 text-sm font-semibold text-white shadow-[0_12px_30px_-10px_rgba(124,92,255,0.75)] transition hover:brightness-110"
            >
              <Sparkles className="h-4 w-4" />
              View Atmos Peach Plans
            </button>
            <button
              type="button"
              onClick={() => onNavigate("manage")}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/14 bg-white/[0.04] px-5 py-2.5 text-xs font-medium text-white/85 hover:bg-white/[0.08]"
            >
              Manage Existing License
            </button>
          </div>
        </div>
      </motion.section>

      {/* 8. System Requirements & FAQ */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="atmos-stage rounded-3xl p-6 sm:p-7">
          <h2 className="text-xl font-semibold text-white">System Requirements</h2>
          <ul className="mt-4 space-y-2 text-sm text-white/70">
            {release.requirements.map((req) => (
              <li key={req} className="flex items-start gap-2.5">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#7C5CFF]" />
                <span>{req}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="atmos-stage rounded-3xl p-6 sm:p-7">
          <h2 className="text-xl font-semibold text-white">Frequently Asked</h2>
          <div className="mt-4 space-y-3 text-xs leading-relaxed text-white/70">
            <div>
              <div className="font-semibold text-white">Is Atmos Peach a subscription?</div>
              <div>No. Every Atmos Peach plan is a one-time lifetime purchase.</div>
            </div>
            <div>
              <div className="font-semibold text-white">Can I move my license to a new PC?</div>
              <div>Yes. Deactivate an old PC in Settings or Manage License to free up a slot.</div>
            </div>
            <div>
              <div className="font-semibold text-white">Will upgrading preserve my settings?</div>
              <div>Yes. Atmos installs over previous versions without losing themes or lyrics.</div>
            </div>
          </div>
        </div>
      </section>

      {/* 9. Media & Press Kit */}
      <section className="atmos-stage rounded-3xl p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-xl space-y-2">
            <div className="text-xs font-medium tracking-wider text-[#B8A9FF] uppercase">
              Press &amp; Creator Kit · {STUDIO_NAME}
            </div>
            <h2 className="text-2xl font-semibold tracking-tight text-white">
              Approved Atmos logos &amp; product captures
            </h2>
            <p className="text-xs leading-relaxed text-white/65">
              Ready-to-use brand icons and 16:9 Windows captures for editorial coverage, creator
              spotlights, and our Reels launch campaign.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 text-xs font-medium">
            <a
              href="/atmos-icon.svg"
              download="atmos-ribbon.svg"
              className="rounded-xl border border-white/12 bg-white/[0.04] px-3.5 py-2 text-white/85 transition hover:bg-white/[0.08]"
            >
              Atmos Logo (SVG)
            </a>
            <a
              href="/atmos-icon.png"
              download="atmos-ribbon.png"
              className="rounded-xl border border-white/12 bg-white/[0.04] px-3.5 py-2 text-white/85 transition hover:bg-white/[0.08]"
            >
              Atmos Logo (PNG)
            </a>
            <a
              href="/screenshots/home.png"
              download="atmos-home-screenshot.png"
              className="rounded-xl border border-white/12 bg-white/[0.04] px-3.5 py-2 text-white/85 transition hover:bg-white/[0.08]"
            >
              Home Capture
            </a>
            <a
              href="/screenshots/lyrics.png"
              download="atmos-lyrics-screenshot.png"
              className="rounded-xl border border-white/12 bg-white/[0.04] px-3.5 py-2 text-white/85 transition hover:bg-white/[0.08]"
            >
              Lyrics Capture
            </a>
            <button
              type="button"
              onClick={() => onNavigate("gallery")}
              className="rounded-xl border border-[#7C5CFF]/40 bg-[#7C5CFF]/15 px-3.5 py-2 text-[#B8A9FF] transition hover:bg-[#7C5CFF]/25"
            >
              Open Full Gallery
            </button>
          </div>
        </div>
      </section>

      {/* 10. Final Download & Studio Action */}
      <section className="atmos-stage flex flex-col items-start justify-between gap-6 rounded-3xl p-8 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-semibold text-white">Atmos v{release.version} for Windows</h2>
          <p className="mt-1.5 text-sm text-white/65">
            {release.architecture} · {release.installerSizeLabel} · {STUDIO_NAME}
          </p>
          <div className="mt-4 flex flex-wrap gap-4 text-xs font-medium text-[#B8A9FF]">
            <button type="button" onClick={() => onNavigate("docs")} className="hover:underline">
              Documentation
            </button>
            <button type="button" onClick={() => onNavigate("changelog")} className="hover:underline">
              Release Notes
            </button>
            <button type="button" onClick={() => onNavigate("contact")} className="hover:underline">
              Contact &amp; Support
            </button>
            <button type="button" onClick={() => onNavigate("terms")} className="hover:underline">
              Terms
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => onNavigate("download")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-white/5 px-4 py-2.5 text-xs font-medium text-white/85 hover:bg-white/10"
          >
            Checksums &amp; Notes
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
