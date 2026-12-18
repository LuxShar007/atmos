import { Suspense, lazy, useRef, useState } from "react";
import { Layers, LayoutGrid, Monitor, Music2, Sliders, Sparkles, Type } from "lucide-react";
import {
  AtmosBubbleButton,
  AtmosBubbleSurface,
  AtmosChromaticCta,
  AtmosScreenshotImage,
  AtmosStatusBadge,
} from "@/components/AtmosUI";
import { ATMOS_SCREENSHOT_BY_ID, WINDOWS_INSTALL_CONFIG } from "@/config/atmosMedia";
import type { WebsiteRoute } from "@/pages/HomePage";
import { useInViewport } from "@/hooks/useViewportMotion";

const LazyFractalGlass = lazy(() =>
  import("@/components/reactdrops/fractal-glass").then((m) => ({
    default: m.FractalGlass,
  })),
);

interface FeaturesPageProps {
  onNavigate: (route: WebsiteRoute) => void;
}

const VISUAL_FEATURES = [
  {
    icon: Layers,
    title: "Atmosphere & Album-Art Tinting",
    body: "Drift, Aurora, Still, Pulse, and Focus render behind your windows while optional cover-art palette syncing tints the scene and subtle screen-edge glow.",
    screenshot: ATMOS_SCREENSHOT_BY_ID.atmosphere,
  },
  {
    icon: Sparkles,
    title: "Crystal Orb Companion",
    body: "The floating top-center Crystal Orb expands into a compact media and surface switcher with instant access to scenes, Wall, Glow, Lyrics, Lock, and Sleep.",
    screenshot: ATMOS_SCREENSHOT_BY_ID.companion,
  },
  {
    icon: Monitor,
    title: "Home Workspace & Media Controls",
    body: "Manage live Windows GSMTC playback, Quick Controls, scene previews, personal modes, and multi-surface toggles from a single translucent workspace.",
    screenshot: ATMOS_SCREENSHOT_BY_ID.home,
  },
];

const CAPABILITY_SPECS = [
  {
    icon: Music2,
    title: "Pulse Audio Engine (WASAPI)",
    body: "Opt-in Windows WASAPI loopback analysis computes Bass, Mid, and High frequency bands in memory without recording or uploading audio.",
  },
  {
    icon: Type,
    title: "Synced Motion Lyrics (.lrc)",
    body: "Pairs compatible Windows media sessions with local .lrc files or opt-in LRCLIB lookup, timing calibration, and kinetic typography presets.",
  },
  {
    icon: Sliders,
    title: "Theme & Surface Studio",
    body: "Create, schema-validate, import, and export .atmos.json glass themes alongside custom RGB palettes and per-display placement.",
  },
  {
    icon: LayoutGrid,
    title: "Liquid-Glass Desktop Widgets & Settings",
    body: "Configure desktop clocks, timers, media telemetry, global shortcuts (Ctrl+Alt+O / W / L, Ctrl+K), and local SQLite preferences.",
  },
];

export function FeaturesPage({ onNavigate }: FeaturesPageProps) {
  return (
    <div className="space-y-12 pb-12">
      <section
        className="atmos-dark-stage relative overflow-hidden rounded-[32px] border border-white/10 bg-[#090811] px-6 py-14 sm:px-10 sm:py-16"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-75"
          style={{
            background:
              "radial-gradient(68% 72% at 84% 18%, rgba(128, 101, 255, 0.22) 0%, rgba(19, 16, 36, 0.45) 48%, rgba(9, 8, 17, 0) 100%), radial-gradient(50% 60% at 14% 86%, rgba(213, 202, 255, 0.1) 0%, rgba(9, 8, 17, 0) 100%)",
          }}
        >
          <svg
            className="h-full w-full opacity-35"
            viewBox="0 0 1200 420"
            preserveAspectRatio="none"
            fill="none"
          >
            <path d="M-40 310C180 230 390 250 610 190C830 130 1010 70 1250 110" stroke="#8065FF" strokeOpacity="0.45" strokeWidth="1.2" />
            <path d="M-40 350C210 275 420 290 640 230C860 170 1040 120 1250 155" stroke="#D5CAFF" strokeOpacity="0.28" strokeWidth="1" />
            <path d="M-40 390C240 320 450 335 670 275C890 215 1070 170 1250 205" stroke="#8065FF" strokeOpacity="0.3" strokeWidth="1" />
          </svg>
        </div>

        <div className="relative z-10 max-w-3xl">
          <AtmosStatusBadge label="Desktop Capabilities" finish="silver" />
          <h1 className="atmos-editorial-heading mt-5">
            Designed for how Windows feels.
          </h1>
          <p className="atmos-editorial-sub mt-4 max-w-2xl">
            Every visual layer in Atmos is engineered to sit naturally behind your workflow — fast,
            tactile, and responsive to what you&apos;re listening to.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <AtmosChromaticCta
              onClick={() => onNavigate(WINDOWS_INSTALL_CONFIG.route)}
              className="px-6 py-3 text-sm"
            >
              {WINDOWS_INSTALL_CONFIG.ctaLabel}
            </AtmosChromaticCta>
            <AtmosBubbleButton
              type="button"
              onClick={() => onNavigate("peach")}
              className="px-5 py-3 text-xs font-semibold text-white"
            >
              Compare Free &amp; Peach
            </AtmosBubbleButton>
          </div>
        </div>
      </section>

      <section aria-label="Captured desktop views" className="space-y-5">
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {VISUAL_FEATURES.map((feat) => (
            <FeatureCard key={feat.title} feat={feat} />
          ))}
        </div>
      </section>

      <section aria-label="Additional Atmos capabilities" className="space-y-5">
        <div>
          <p className="atmos-section-kicker">Core Systems</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white">
            Engineered across audio, lyrics, themes, and widgets.
          </h2>
        </div>
        <div className="grid gap-5 md:grid-cols-2">
          {CAPABILITY_SPECS.map((spec) => {
            const Icon = spec.icon;
            return (
              <AtmosBubbleSurface key={spec.title} className="rounded-3xl p-6">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#8065FF]/20 text-[#D5CAFF]">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <h3 className="text-base font-semibold text-white">{spec.title}</h3>
                </div>
                <p className="mt-2.5 text-sm leading-relaxed text-white/65">{spec.body}</p>
              </AtmosBubbleSurface>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function FeatureCard({ feat }: { feat: (typeof VISUAL_FEATURES)[number] }) {
  const cardRef = useRef<HTMLDivElement>(null);
  const cardInView = useInViewport(cardRef, "60px 0px");
  const [interactive, setInteractive] = useState(false);
  const Icon = feat.icon;

  const fallbackImg = (
    <AtmosScreenshotImage screenshot={feat.screenshot} className="rounded-2xl" />
  );

  return (
    <div
      ref={cardRef}
      onPointerEnter={() => setInteractive(true)}
      onFocus={() => setInteractive(true)}
    >
      <AtmosBubbleSurface className="h-full overflow-hidden rounded-3xl p-5">
        <div className="overflow-hidden rounded-2xl border border-white/10">
          {cardInView && interactive ? (
            <Suspense fallback={fallbackImg}>
              <LazyFractalGlass
                src={feat.screenshot.src}
                fallbackSrc={feat.screenshot.fallbackSrc}
                alt={feat.screenshot.alt}
                style={{ aspectRatio: "16 / 9" }}
                borderRadius={16}
                distortion={0.35}
                refraction={0.55}
                blur={0.08}
                hoverEffect
                hoverPreset="glass-on-hover"
                maxDpr={1}
              />
            </Suspense>
          ) : (
            fallbackImg
          )}
        </div>
        <div className="mt-5 flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#8065FF]/20 text-[#D5CAFF]">
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
          <h2 className="text-lg font-semibold text-white">{feat.title}</h2>
        </div>
        <p className="mt-2 text-sm leading-relaxed text-white/65">{feat.body}</p>
      </AtmosBubbleSurface>
    </div>
  );
}
