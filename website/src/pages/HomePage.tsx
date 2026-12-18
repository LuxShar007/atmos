import { Suspense, lazy, memo, useEffect, useRef, useState, type RefObject } from "react";
import { motion, useMotionValueEvent, useScroll, useTransform } from "motion/react";
import { ArrowRight, Check, Layers, Music2, Sliders, Sparkles, Type } from "lucide-react";
import {
  AtmosBrandGlassMark,
  AtmosBubbleButton,
  AtmosChromaticCta,
  AtmosScreenshotImage,
  AtmosStatusBadge,
  AtmosWindowsGlassMark,
} from "@/components/AtmosUI";
import { FanGallery } from "@/components/reactdrops/fan-gallery";
import {
  ATMOS_SCREENSHOTS,
  WINDOWS_INSTALL_CONFIG,
} from "@/config/atmosMedia";
import type { PublishedReleaseInfo } from "@/config/release";
import {
  useInViewport,
  useReducedMotionPreference,
  useViewportTier,
} from "@/hooks/useViewportMotion";

const LazyTopographicFlow = lazy(() =>
  import("@/components/reactdrops/topographic-flow").then((m) => ({
    default: m.TopographicFlow,
  })),
);
const LazyFractalGlass = lazy(() =>
  import("@/components/reactdrops/fractal-glass").then((m) => ({
    default: m.FractalGlass,
  })),
);
const LazyLiquidGlassOrb = lazy(() =>
  import("@/components/reactdrops/liquid-glass-orb").then((m) => ({
    default: m.LiquidGlassOrb,
  })),
);

export type WebsiteRoute =
  | "home"
  | "features"
  | "peach"
  | "manage"
  | "welcome"
  | "gallery"
  | "download"
  | "docs"
  | "privacy"
  | "cookies"
  | "terms"
  | "refunds"
  | "contact"
  | "not-found";

interface HomePageProps {
  release: PublishedReleaseInfo;
  onNavigate: (route: WebsiteRoute) => void;
}

const EXPERIENCE_PILLARS = [
  {
    icon: Layers,
    title: "Dynamic desktop environments",
    body: "GPU-rendered atmospheric shaders sit behind your icons and windows without getting in the way.",
  },
  {
    icon: Music2,
    title: "Music-aware visual experiences",
    body: "Opt-in Windows WASAPI audio capture and GSMTC media sync drive subtle light and beat motion.",
  },
  {
    icon: Type,
    title: "Lyrics and motion effects",
    body: "21 kinetic .lrc typography presets react cleanly to the track currently playing on your PC.",
  },
  {
    icon: Sparkles,
    title: "Widgets and personalisation",
    body: "Translucent liquid-glass clocks, media cards, and the compact Crystal Orb companion.",
  },
  {
    icon: Sliders,
    title: "Desktop setup customisation",
    body: "Tune refraction, placement, scale, and per-monitor pinning from Theme Studio.",
  },
];

const FAN_GALLERY_ITEMS = ATMOS_SCREENSHOTS.map((s) => ({
  src: s.src,
  fallbackSrc: s.fallbackSrc,
  alt: s.alt,
}));
const ORB_STYLE = { width: 168, height: 168 } as const;

function AtmosScrollRuler({ enabled }: { enabled: boolean }) {
  const { scrollYProgress } = useScroll();
  const indicatorTop = useTransform(scrollYProgress, [0, 1], ["0%", "100%"]);

  if (!enabled) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed right-3.5 top-1/2 z-40 hidden -translate-y-1/2 flex-col items-end gap-[7px] lg:flex"
    >
      <div className="relative flex flex-col items-end gap-[7px] py-1">
        {Array.from({ length: 25 }).map((_, i) => {
          const isMajor = i % 4 === 0;
          return (
            <span
              key={i}
              className={
                isMajor
                  ? "h-px w-3.5 bg-[#D5CAFF]/55"
                  : "h-px w-1.5 bg-white/20"
              }
            />
          );
        })}
        <motion.span
          style={{ top: indicatorTop }}
          className="absolute -right-1 h-2 w-2 -translate-y-1/2 rounded-full bg-[#8065FF] shadow-[0_0_12px_rgba(128,101,255,0.95)]"
        />
      </div>
    </div>
  );
}

const ExperiencePillarTrack = memo(function ExperiencePillarTrack({
  experienceRef,
  enableScrollFX,
}: {
  experienceRef: RefObject<HTMLElement | null>;
  enableScrollFX: boolean;
}) {
  const [activePillarIndex, setActivePillarIndex] = useState(0);
  const { scrollYProgress: expScroll } = useScroll({
    target: experienceRef,
    offset: ["start start", "end end"],
  });

  useMotionValueEvent(expScroll, "change", (latest) => {
    if (!enableScrollFX) return;
    const idx = Math.min(
      EXPERIENCE_PILLARS.length - 1,
      Math.max(0, Math.floor(latest * EXPERIENCE_PILLARS.length)),
    );
    setActivePillarIndex((prev) => (prev === idx ? prev : idx));
  });

  return (
    <div className="divide-y divide-white/10 border-y border-white/10 lg:py-10">
      {EXPERIENCE_PILLARS.map((item, idx) => {
        const Icon = item.icon;
        const distance = Math.abs(idx - activePillarIndex);
        const isActive = !enableScrollFX || distance === 0;
        const pillarOpacity = !enableScrollFX ? 1 : Math.max(0.38, 1 - distance * 0.24);
        return (
          <motion.div
            key={item.title}
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            animate={{ opacity: pillarOpacity, x: isActive && enableScrollFX ? 6 : 0 }}
            transition={{
              duration: 0.36,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="flex items-start gap-4 py-8"
          >
            <span
              className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors duration-300 ${
                isActive
                  ? "bg-[#8065FF]/25 text-[#D5CAFF] ring-1 ring-[#8065FF]/45"
                  : "bg-[#8065FF]/10 text-[#D5CAFF]/60"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="flex-1">
              <div className="flex items-center gap-2">
                {isActive && enableScrollFX && (
                  <ArrowRight className="h-4 w-4 shrink-0 text-[#8065FF]" aria-hidden="true" />
                )}
                <h3 className="text-base font-semibold text-white">{item.title}</h3>
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-white/65">{item.body}</p>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
});

export function HomePage({ onNavigate }: HomePageProps) {
  const viewportTier = useViewportTier();
  const reducedMotion = useReducedMotionPreference();
  const enableScrollFX = !reducedMotion && viewportTier !== "mobile";

  const heroRef = useRef<HTMLElement>(null);
  const experienceRef = useRef<HTMLElement>(null);
  const showcaseRef = useRef<HTMLElement>(null);
  const editionsRef = useRef<HTMLElement>(null);
  const windowsRef = useRef<HTMLElement>(null);
  const closingRef = useRef<HTMLElement>(null);

  const experienceInView = useInViewport(experienceRef, "80px 0px");
  const showcaseInView = useInViewport(showcaseRef, "80px 0px");
  const [experienceEntered, setExperienceEntered] = useState(false);
  const [showcaseEntered, setShowcaseEntered] = useState(false);

  useEffect(() => {
    if (experienceInView) setExperienceEntered(true);
  }, [experienceInView]);

  useEffect(() => {
    if (showcaseInView) setShowcaseEntered(true);
  }, [showcaseInView]);

  useEffect(() => {
    if (import.meta.env.MODE === "test") return;
    let cancelled = false;
    const timers: number[] = [];
    const warm = () => {
      if (cancelled) return;
      timers.push(
        globalThis.setTimeout(() => {
          if (cancelled) return;
          void import("@/components/reactdrops/topographic-flow").catch(() => {});
          void import("@/components/reactdrops/fractal-glass").catch(() => {});
        }, 420) as unknown as number,
      );
      timers.push(
        globalThis.setTimeout(() => {
          if (cancelled) return;
          void import("@/components/reactdrops/liquid-glass-orb").catch(() => {});
        }, 900) as unknown as number,
      );
    };
    if (typeof window !== "undefined" && "requestIdleCallback" in window) {
      const id = (window as Window & { requestIdleCallback: (cb: () => void) => number }).requestIdleCallback(warm);
      return () => {
        cancelled = true;
        timers.forEach((t) => globalThis.clearTimeout(t));
        (window as Window & { cancelIdleCallback: (id: number) => void }).cancelIdleCallback(id);
      };
    }
    const timer = globalThis.setTimeout(warm, 220);
    return () => {
      cancelled = true;
      timers.forEach((t) => globalThis.clearTimeout(t));
      globalThis.clearTimeout(timer);
    };
  }, []);

  const [activeScreenshot, setActiveScreenshot] = useState(ATMOS_SCREENSHOTS[0]);
  const [peachSummaryPrices, setPeachSummaryPrices] = useState<string | null>(null);

  // Scroll-scrubbed timelines (Premotio-inspired sticky & parallax choreography)
  const { scrollYProgress: heroScroll } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });
  const heroTextY = useTransform(heroScroll, [0, 1], [0, enableScrollFX ? -54 : 0]);
  const heroTextOpacity = useTransform(heroScroll, [0, 0.72, 1], [1, 0.9, enableScrollFX ? 0.16 : 1]);

  const { scrollYProgress: expScroll } = useScroll({
    target: experienceRef,
    offset: ["start start", "end end"],
  });
  const orbScale = useTransform(expScroll, [0, 0.5, 1], [enableScrollFX ? 0.94 : 1, 1.04, 1]);

  const { scrollYProgress: showcaseScroll } = useScroll({
    target: showcaseRef,
    offset: ["start end", "center center"],
  });
  const showcaseScale = useTransform(showcaseScroll, [0, 1], [enableScrollFX ? 0.93 : 1, 1]);
  const showcaseY = useTransform(showcaseScroll, [0, 1], [enableScrollFX ? 36 : 0, 0]);
  const fanX = useTransform(showcaseScroll, [0, 1], [enableScrollFX ? 28 : 0, 0]);

  const { scrollYProgress: editionsScroll } = useScroll({
    target: editionsRef,
    offset: ["start end", "center center"],
  });
  const freeCardY = useTransform(editionsScroll, [0, 1], [enableScrollFX ? 36 : 0, 0]);
  const peachCardY = useTransform(editionsScroll, [0, 1], [enableScrollFX ? 58 : 0, 0]);
  const editionsScale = useTransform(editionsScroll, [0, 1], [enableScrollFX ? 0.96 : 1, 1]);

  const { scrollYProgress: windowsScroll } = useScroll({
    target: windowsRef,
    offset: ["start end", "center center"],
  });
  const winLogoX = useTransform(windowsScroll, [0, 1], [enableScrollFX ? -28 : 0, 0]);
  const winLogoScale = useTransform(windowsScroll, [0, 1], [enableScrollFX ? 0.92 : 1, 1]);
  const winCopyX = useTransform(windowsScroll, [0, 1], [enableScrollFX ? 28 : 0, 0]);

  const { scrollYProgress: closingScroll } = useScroll({
    target: closingRef,
    offset: ["start end", "center center"],
  });
  const closingScale = useTransform(closingScroll, [0, 1], [enableScrollFX ? 0.88 : 1, 1]);
  const closingY = useTransform(closingScroll, [0, 1], [enableScrollFX ? 32 : 0, 0]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/peach/config")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data?.tiers?.length) return;
        const count = data.tiers.filter((t: { configured: boolean }) => t.configured).length;
        if (count > 0) {
          setPeachSummaryPrices(`${count} lifetime device tiers available`);
        }
      })
      .catch(() => {
        // Non-blocking summary fetch; PeachPage handles full pricing & Paddle PricePreview.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="space-y-24 pb-16 sm:space-y-32">
      <AtmosScrollRuler enabled={enableScrollFX} />

      {/* SECTION 01 — HERO (Parallax Typography over Global Terrain) */}
      <section
        ref={heroRef}
        aria-label="Atmos Hero"
        className="relative min-h-[560px] lg:min-h-[92vh]"
      >
        <div className="relative flex min-h-[560px] items-center justify-center overflow-hidden py-10 sm:min-h-[640px] lg:sticky lg:top-16 lg:min-h-[calc(100vh-5rem)]">
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(circle at 50% 50%, var(--atmos-hero-scrim) 0%, var(--atmos-hero-scrim-mid) 52%, transparent 80%)",
            }}
            aria-hidden="true"
          />

          <motion.div
            style={{ y: heroTextY, opacity: heroTextOpacity }}
            className="relative z-10 mx-auto flex w-full max-w-3xl flex-col items-center px-4 text-center"
          >
            <AtmosStatusBadge label="Windows 10 & 11 · Coming Soon" finish="silver" />

            <h1 className="mt-7 text-[clamp(2.75rem,6vw,5.25rem)] font-semibold tracking-[-0.045em] leading-[0.95] text-white">
              Your desktop.
              <br />
              More alive.
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-white/75 sm:text-lg">
              An environment shaped by music, visuals and the details that make your desktop yours.
            </p>

            <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
              <AtmosChromaticCta
                onClick={() => onNavigate(WINDOWS_INSTALL_CONFIG.route)}
                className="px-7 py-3.5 text-sm"
              >
                {WINDOWS_INSTALL_CONFIG.ctaLabel}
              </AtmosChromaticCta>

              <AtmosBubbleButton
                type="button"
                onClick={() => onNavigate("features")}
                className="px-6 py-3.5 text-sm font-medium text-white"
              >
                <span className="inline-flex items-center gap-2">
                  Explore Atmos
                  <ArrowRight className="h-4 w-4 text-[#D5CAFF]" />
                </span>
              </AtmosBubbleButton>
            </div>
          </motion.div>
        </div>
      </section>

      {/* SECTION 02 — THE ATMOS EXPERIENCE (Sticky Left Stage + Scroll-Scrubbed Pillar Track) */}
      <section
        ref={experienceRef}
        aria-labelledby="atmos-experience-heading"
        className="grid items-start gap-12 lg:min-h-[165vh] lg:grid-cols-[0.95fr_1.05fr] lg:gap-16"
      >
        <div className="space-y-6 lg:sticky lg:top-24">
          <p className="atmos-section-kicker">02 · The Atmos Experience</p>
          <h2 id="atmos-experience-heading" className="atmos-editorial-heading">
            Built around rhythm, light, and restraint.
          </h2>
          <p className="atmos-editorial-sub">
            Atmos layers real-time atmospheric scenes, synced lyrics, and translucent glass widgets
            directly onto your Windows desktop — responsive to your music, never loud or
            distracting.
          </p>

          <motion.div
            style={{ scale: orbScale }}
            className="atmos-dark-stage relative overflow-hidden rounded-3xl border border-white/10 bg-[#0A0912] p-6"
          >
            <div className="pointer-events-none absolute inset-0 opacity-70">
              {(experienceEntered || experienceInView) && (
                <Suspense fallback={null}>
                  <LazyTopographicFlow
                    backgroundColor="#0A0912"
                    lineColor="#8065FF"
                    accentColor="#D5CAFF"
                    density={0.72}
                    speed={reducedMotion ? 0 : 0.45}
                    distortion={0.75}
                    opacity={0.55}
                    hover={viewportTier === "desktop" && !reducedMotion && experienceInView ? 0.85 : 0}
                    paused={!experienceInView || reducedMotion}
                    height="100%"
                  />
                </Suspense>
              )}
            </div>
            <div className="relative z-10 flex flex-col items-center py-4 text-center">
              <div className="flex h-44 w-44 items-center justify-center">
                {experienceEntered || experienceInView ? (
                  <Suspense
                    fallback={
                      <div className="h-40 w-40 rounded-full bg-[#8065FF]/25 ring-1 ring-[#D5CAFF]/30" />
                    }
                  >
                    <LazyLiquidGlassOrb
                      state={!reducedMotion ? "speaking" : "idle"}
                      audioLevel={0.55}
                      animateEntrance={false}
                      paused={!experienceInView || reducedMotion}
                      style={ORB_STYLE}
                      aria-label="Crystal Orb audio-reactive visual preview"
                    />
                  </Suspense>
                ) : (
                  <div className="h-40 w-40 rounded-full bg-[#8065FF]/25 ring-1 ring-[#D5CAFF]/30" />
                )}
              </div>
              <p className="mt-3 text-xs font-semibold tracking-wider text-[#D5CAFF] uppercase">
                Crystal Orb Companion
              </p>
              <p className="mt-1 max-w-xs text-xs text-white/65">
                Compact floating media and scene controller with real-time audio reactivity.
              </p>
            </div>
          </motion.div>
        </div>

        <ExperiencePillarTrack
          experienceRef={experienceRef}
          enableScrollFX={enableScrollFX}
        />
      </section>

      {/* SECTION 03 — VISUAL SHOWCASE (Scroll-Scrubbed Fractal Glass + Fan Gallery) */}
      <section
        ref={showcaseRef}
        aria-labelledby="atmos-showcase-heading"
        className="space-y-12"
      >
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="atmos-section-kicker">03 · Visual Showcase</p>
            <h2 id="atmos-showcase-heading" className="atmos-editorial-heading mt-3">
              Every surface, in motion.
            </h2>
          </div>
          <AtmosBubbleButton
            type="button"
            onClick={() => onNavigate("gallery")}
            className="self-start px-5 py-2.5 text-xs font-medium text-white"
          >
            <span className="inline-flex items-center gap-2">
              Open full gallery
              <ArrowRight className="h-3.5 w-3.5 text-[#D5CAFF]" />
            </span>
          </AtmosBubbleButton>
        </div>

        <motion.div
          style={{ scale: showcaseScale, y: showcaseY }}
          className="grid items-center gap-8 lg:grid-cols-[1.45fr_0.55fr]"
        >
          <div className="overflow-hidden rounded-3xl border border-white/12 bg-[#0D0C14]">
            {showcaseEntered || showcaseInView ? (
              <Suspense fallback={<AtmosScreenshotImage screenshot={activeScreenshot} />}>
                <LazyFractalGlass
                  src={activeScreenshot.src}
                  fallbackSrc={activeScreenshot.fallbackSrc}
                  alt={activeScreenshot.alt}
                  style={{ aspectRatio: "16 / 9" }}
                  borderRadius={24}
                  distortion={0.45}
                  refraction={0.7}
                  blur={0.12}
                  dispersion={0.4}
                  hoverEffect
                  hoverPreset="glass-on-hover"
                  maxDpr={1}
                />
              </Suspense>
            ) : (
              <AtmosScreenshotImage screenshot={activeScreenshot} />
            )}
          </div>

          <div className="space-y-5">
            <div>
              <span className="text-[11px] font-semibold tracking-wider text-[#B8A9FF] uppercase">
                {activeScreenshot.category}
              </span>
              <h3 className="mt-2 text-2xl font-semibold text-white">{activeScreenshot.title}</h3>
              <p className="mt-3 text-sm leading-relaxed text-white/70">
                {activeScreenshot.subtitle}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {ATMOS_SCREENSHOTS.map((shot) => (
                <AtmosBubbleButton
                  key={shot.id}
                  type="button"
                  active={activeScreenshot.id === shot.id}
                  onClick={() => setActiveScreenshot(shot)}
                  className="px-3.5 py-2 text-xs font-medium text-white"
                >
                  {shot.shortLabel}
                </AtmosBubbleButton>
              ))}
            </div>
          </div>
        </motion.div>

        <motion.div style={{ x: fanX }} className="py-4">
          <FanGallery
            items={FAN_GALLERY_ITEMS}
            title="Atmos Desktop Screens"
            subtitle="Hover or click any screen to inspect the workspace."
            showTitle
            entrance="stack"
            cardWidth={viewportTier === "mobile" ? 200 : 320}
            aspectRatio={16 / 9}
            onSelect={(index) => {
              const chosen = ATMOS_SCREENSHOTS[index];
              if (chosen) setActiveScreenshot(chosen);
            }}
            ariaLabel="Atmos application screenshot fan gallery"
          />
        </motion.div>
      </section>

      {/* SECTION 04 — ATMOS EDITIONS (Scroll-Scrubbed Two-Column Depth Split) */}
      <section
        ref={editionsRef}
        aria-labelledby="atmos-editions-heading"
        className="space-y-10"
      >
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="atmos-section-kicker">04 · Atmos Editions</p>
            <h2 id="atmos-editions-heading" className="atmos-editorial-heading mt-3">
              Start free. Unlock Atmos Peach once.
            </h2>
          </div>
          {peachSummaryPrices && <AtmosStatusBadge label={peachSummaryPrices} finish="gold" />}
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <motion.div
            style={{ y: freeCardY, scale: editionsScale }}
            className="atmos-panel rounded-3xl p-8"
          >
            <AtmosStatusBadge label="Atmos Free" finish="silver" />
            <h3 className="mt-5 text-2xl font-semibold text-white">Core Desktop Experience</h3>
            <p className="mt-2 text-sm text-white/65">
              Essential atmospheric scenes, GSMTC media detection, and clean desktop integration.
            </p>
            <ul className="mt-6 space-y-2.5 text-sm text-white/80">
              <li className="flex items-center gap-2.5">
                <Check className="h-4 w-4 text-[#D5CAFF]" /> Core atmospheric scenes &amp; shaders
              </li>
              <li className="flex items-center gap-2.5">
                <Check className="h-4 w-4 text-[#D5CAFF]" /> Windows media session &amp; basic
                lyrics
              </li>
              <li className="flex items-center gap-2.5">
                <Check className="h-4 w-4 text-[#D5CAFF]" /> Multi-monitor display support
              </li>
            </ul>
            <div className="mt-7">
              <AtmosBubbleButton
                type="button"
                onClick={() => onNavigate(WINDOWS_INSTALL_CONFIG.route)}
                className="px-5 py-2.5 text-xs font-semibold text-white"
              >
                {WINDOWS_INSTALL_CONFIG.ctaLabel}
              </AtmosBubbleButton>
            </div>
          </motion.div>

          <motion.div
            style={{ y: peachCardY, scale: editionsScale }}
            className="atmos-glass-card rounded-3xl border-[#8065FF]/45 p-8"
          >
            <AtmosStatusBadge label="Atmos Peach · Lifetime" finish="gold" />
            <h3 className="mt-5 text-2xl font-semibold text-white">
              Complete Studio &amp; Peach Visuals
            </h3>
            <p className="mt-2 text-sm text-white/70">
              One-time lifetime license across 1, 3, or 5 Windows PCs with Paddle-verified delivery
              and self-serve device management.
            </p>
            <ul className="mt-6 space-y-2.5 text-sm text-white/85">
              <li className="flex items-center gap-2.5">
                <Check className="h-4 w-4 text-[#F3B6CF]" /> All Peach-exclusive scenes, blur &amp;
                Notorious effects
              </li>
              <li className="flex items-center gap-2.5">
                <Check className="h-4 w-4 text-[#F3B6CF]" /> 21 motion lyrics presets &amp; Theme
                Studio
              </li>
              <li className="flex items-center gap-2.5">
                <Check className="h-4 w-4 text-[#F3B6CF]" /> Crystal Orb &amp; premium widgets
              </li>
            </ul>
            <div className="mt-7">
              <AtmosChromaticCta onClick={() => onNavigate("peach")} className="px-6 py-3 text-sm">
                Explore Atmos Peach
              </AtmosChromaticCta>
            </div>
          </motion.div>
        </div>
      </section>

      {/* SECTION 06 — WINDOWS INSTALLATION (Scroll-Scrubbed Glass Slab Logo + Editorial Split) */}
      <section
        ref={windowsRef}
        aria-labelledby="atmos-windows-heading"
        className="grid items-center gap-10 lg:grid-cols-[0.95fr_1.05fr]"
      >
        <motion.div
          style={{ x: winLogoX, scale: winLogoScale }}
        >
          <AtmosWindowsGlassMark height={viewportTier === "mobile" ? 230 : 320} />
        </motion.div>

        <motion.div style={{ x: winCopyX }}>
          <AtmosStatusBadge label={WINDOWS_INSTALL_CONFIG.statusLabel} finish="silver" />
          <h2 id="atmos-windows-heading" className="atmos-editorial-heading mt-5">
            {WINDOWS_INSTALL_CONFIG.headline}
          </h2>
          <p className="mt-2 text-lg font-medium text-[#D5CAFF]">
            {WINDOWS_INSTALL_CONFIG.statusLabel}
          </p>
          <p className="atmos-editorial-sub mt-3 max-w-xl">
            We are finalizing the official Windows distribution channel for Atmos. Open the Windows
            installation page for system requirements and release readiness updates.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-4">
            <AtmosChromaticCta
              onClick={() => onNavigate(WINDOWS_INSTALL_CONFIG.route)}
              className="px-7 py-3.5 text-sm"
            >
              {WINDOWS_INSTALL_CONFIG.ctaLabel}
            </AtmosChromaticCta>
            <span className="text-xs text-white/60">{WINDOWS_INSTALL_CONFIG.platformNote}</span>
          </div>
        </motion.div>
      </section>

      {/* SECTION 07 — CLOSING STATEMENT (Scroll-Scrubbed Liquid Glass Logo + Editorial Closing) */}
      <section
        ref={closingRef}
        aria-label="Closing Atmos Brand Moment"
        className="space-y-8 py-6 text-center"
      >
        <motion.div style={{ scale: closingScale }}>
          <AtmosBrandGlassMark height={viewportTier === "mobile" ? 180 : 230} />
        </motion.div>

        <motion.div
          style={{ y: closingY }}
          className="mx-auto max-w-2xl space-y-5 px-4"
        >
          <h2 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            Crafted for Windows.
          </h2>
          <p className="atmos-editorial-sub">
            Atmos and Atmos Peach by A5mos Studio. Built to feel calm, tactile, and unmistakably
            yours.
          </p>
          <div className="pt-2">
            <AtmosChromaticCta onClick={() => onNavigate("peach")} className="px-7 py-3.5 text-sm">
              Get Atmos Peach
            </AtmosChromaticCta>
          </div>
        </motion.div>
      </section>
    </div>
  );
}
