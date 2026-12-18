import { Suspense, lazy, useEffect, useRef, useState, type ReactNode } from "react";
import { GlassSlabLogo } from "@/components/reactdrops/glass-slab-logo";
import {
  ChromaticButton,
  type ChromaticButtonProps,
} from "@/components/reactdrops/chromatic-button";
import {
  SoapBubbleButton,
  SoapBubbleSurface,
  type SoapBubbleButtonProps,
  type SoapBubbleSurfaceProps,
} from "@/components/reactdrops/soap-bubble";
import { EnamelBadge } from "@/components/reactdrops/enamel-badge";
import {
  ATMOS_MARK_SVG_DATA_URL,
  WINDOWS_LOGO_SVG_DATA_URL,
  type AtmosScreenshotItem,
} from "@/config/atmosMedia";
import {
  useDevicePerformanceTier,
  useInViewport,
  useReducedMotionPreference,
} from "@/hooks/useViewportMotion";

const LazyLiquidGlassLogo = lazy(() =>
  import("@/components/reactdrops/liquid-glass-logo").then((m) => ({
    default: m.LiquidGlassLogo,
  })),
);

export interface AtmosChromaticCtaProps extends Omit<ChromaticButtonProps, "colorMode"> {
  variant?: "primary" | "subtle";
}

export function AtmosChromaticCta({
  variant = "primary",
  className = "",
  entrance,
  children,
  onClick,
  disabled,
  paused,
  type = "button",
  ...props
}: AtmosChromaticCtaProps) {
  const hostRef = useRef<HTMLSpanElement>(null);
  const inView = useInViewport(hostRef, "120px 0px");
  const [entered, setEntered] = useState(false);
  useEffect(() => {
    if (inView) setEntered(true);
  }, [inView]);
  const reducedMotion = useReducedMotionPreference();
  const perfTier = useDevicePerformanceTier();
  const isPrimary = variant === "primary";
  const useLightweightButton = reducedMotion || perfTier === "lite";

  return (
    <span ref={hostRef} className="inline-flex">
      {!useLightweightButton && (entered || inView) ? (
        <ChromaticButton
          color={isPrimary ? "#6848F5" : "#1B172B"}
          colorMode="gradient-3"
          color2={isPrimary ? "#8065FF" : "#2D234E"}
          color3={isPrimary ? "#B8A9FF" : "#4A3A80"}
          hoverEffect="flow"
          intensity={isPrimary ? 1.35 : 0.9}
          grain={0.07}
          borderRadius={50}
          paused={paused || !inView || reducedMotion}
          entrance={reducedMotion ? "none" : (entrance ?? "blur-up")}
          className={`atmos-chromatic-cta ${className}`}
          onClick={onClick}
          disabled={disabled}
          type={type}
          {...props}
        >
          {children}
        </ChromaticButton>
      ) : (
        <button
          type={type}
          onClick={onClick}
          disabled={disabled}
          className={`atmos-chromatic-cta inline-flex items-center justify-center rounded-full border font-semibold text-white transition ${
            isPrimary
              ? "border-[#B8A9FF]/45 bg-gradient-to-r from-[#6848F5] via-[#8065FF] to-[#9E88FF] shadow-[0_8px_24px_-6px_rgba(104,72,245,0.55)]"
              : "border-white/20 bg-[#1B172B]"
          } ${className}`}
        >
          {children}
        </button>
      )}
    </span>
  );
}

export function AtmosBubbleSurface({
  className = "",
  children,
  ...props
}: SoapBubbleSurfaceProps) {
  return (
    <SoapBubbleSurface
      environment="studio"
      glass={0.9}
      iridescence={0.65}
      refraction={0.14}
      className={`atmos-bubble-surface bg-[#12101C]/80 border border-white/10 ${className}`}
      {...props}
    >
      {children}
    </SoapBubbleSurface>
  );
}

export function AtmosBubbleButton({
  className = "",
  active = false,
  children,
  ...props
}: SoapBubbleButtonProps & { active?: boolean }) {
  return (
    <SoapBubbleButton
      environment="studio"
      glass={active ? 0.95 : 0.85}
      iridescence={active ? 1.2 : 0.6}
      refraction={0.14}
      className={`atmos-bubble-btn rounded-full ${
        active ? "is-active" : ""
      } ${className}`}
      {...props}
    >
      {children}
    </SoapBubbleButton>
  );
}

export function AtmosStatusBadge({
  label,
  finish = "silver",
  size = 28,
}: {
  label: string;
  finish?: "gold" | "silver";
  size?: number;
}) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-[#12101C]/85 px-3 py-1 text-[11px] font-medium tracking-[0.06em] text-[#E6E2F6] uppercase">
      <span
        className="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full"
        style={{ width: size, height: size }}
        aria-hidden="true"
      >
        <EnamelBadge
          logo={ATMOS_MARK_SVG_DATA_URL}
          alt=""
          mode="2d"
          finish={finish}
          backing="#12101C"
          gloss={0.85}
          interactive={false}
          className="h-full w-full"
        />
      </span>
      <span>{label}</span>
    </span>
  );
}

function WindowsMarkFallback() {
  return (
    <div className="flex h-full w-full items-center justify-center">
      <svg
        viewBox="0 0 24 24"
        className="h-24 w-24 text-[#D5CAFF] drop-shadow-[0_12px_32px_rgba(128,101,255,0.45)]"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M2 2h9.5v9.5H2V2zm10.5 0H22v9.5h-9.5V2zM2 12.5h9.5V22H2v-9.5zm10.5 0H22V22h-9.5v-9.5z" />
      </svg>
    </div>
  );
}

const WINDOWS_SLAB_COLORS = ["#FFFFFF", "#E7E0FF", "#B8A9FF", "#8065FF"];
const BRAND_MARK_STYLE = { width: "100%", height: "100%" } as const;

export function AtmosWindowsGlassMark({
  height = 280,
  className = "",
}: {
  height?: number;
  className?: string;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const inView = useInViewport(hostRef, "220px 0px");
  const [entered, setEntered] = useState(false);
  useEffect(() => {
    if (inView) setEntered(true);
  }, [inView]);
  const reducedMotion = useReducedMotionPreference();

  return (
    <div
      ref={hostRef}
      className={`relative overflow-hidden rounded-3xl border border-white/10 bg-[#0A0912] ${className}`}
      style={{ height }}
    >
      <WindowsMarkFallback />
      {(entered || inView) && (
        <div className="absolute inset-0">
          <GlassSlabLogo
            logo={WINDOWS_LOGO_SVG_DATA_URL}
            aria-label="Official Windows logo in ray-traced glass"
            height={height}
            slabs={18}
            samples={2}
            thickness={0.14}
            ior={1.48}
            colors={WINDOWS_SLAB_COLORS}
            backgroundColor="#0A0912"
            lightColor="#FFFFFF"
            exposure={1.35}
            ambient={0.75}
            oilFinish="none"
            clearGlass={false}
            logoScale={0.72}
            tilt={reducedMotion ? 0 : 12}
            intro={false}
            paused={!inView || reducedMotion}
            maxDpr={1}
          />
        </div>
      )}
    </div>
  );
}

export function AtmosBrandGlassMark({
  height = 240,
  className = "",
  children,
}: {
  height?: number;
  className?: string;
  children?: ReactNode;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const inView = useInViewport(hostRef, "220px 0px");
  const [entered, setEntered] = useState(false);
  useEffect(() => {
    if (inView) setEntered(true);
  }, [inView]);
  const reducedMotion = useReducedMotionPreference();

  const fallback = (
    <div className="flex h-full w-full items-center justify-center text-3xl font-semibold tracking-[0.22em] text-white">
      ATMOS
    </div>
  );

  return (
    <div
      ref={hostRef}
      className={`relative w-full overflow-hidden rounded-3xl border border-white/10 bg-[#07060C] ${className}`}
      style={{ height }}
    >
      {entered || inView ? (
        <Suspense fallback={fallback}>
          <LazyLiquidGlassLogo
            logo="/atmos-icon.svg"
            mark="logo"
            text="ATMOS"
            ending="wordmark"
            aria-label="Atmos liquid glass wordmark"
            height={height}
            theme="dark"
            logoColor="original"
            textColor="#FFFFFF"
            tileColor="#120F20"
            background="#07060C"
            bloom={0.45}
            dispersion={1.05}
            delay={0}
            loop={!reducedMotion}
            loopDelay={3.2}
            paused={!inView || reducedMotion}
            maxDpr={1.1}
            style={BRAND_MARK_STYLE}
          />
        </Suspense>
      ) : (
        fallback
      )}
      {children}
    </div>
  );
}

export function AtmosSlowMeltLogo({
  height = 240,
  theme = "dark",
  className = "",
}: {
  height?: number;
  theme?: "dark" | "light";
  className?: string;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const inView = useInViewport(hostRef);
  const reducedMotion = useReducedMotionPreference();

  return (
    <div
      ref={hostRef}
      className={`relative w-full overflow-hidden rounded-3xl border border-white/10 ${
        theme === "light" ? "bg-[#e9e9ec]" : "bg-[#07060C]"
      } ${className}`}
      style={{ height }}
    >
      <Suspense
        fallback={
          <div className="flex h-full w-full items-center justify-center">
            <img src="/atmos-icon.png" alt="Atmos logo" className="h-24 w-24 rounded-2xl" />
          </div>
        }
      >
        <LazyLiquidGlassLogo
          logo="/atmos-icon.png"
          ending="logo"
          aria-label="Atmos slow melt liquid glass logo"
          height={height}
          theme={theme}
          logoColor="original"
          logoSize={256}
          logoScale={0.72}
          finalLogoScale={1}
          tile={true}
          tileColor="#000000"
          background={theme === "light" ? "#e9e9ec" : "#07060C"}
          speed={0.62}
          decay={2.2}
          bloom={0.58}
          dispersion={1.15}
          delay={0}
          loop={!reducedMotion}
          loopDelay={2.4}
          paused={!inView || reducedMotion}
          maxDpr={1.25}
          style={{ width: "100%", height: "100%" }}
        />
      </Suspense>
    </div>
  );
}

export function AtmosScreenshotImage({
  screenshot,
  eager = false,
  className = "",
}: {
  screenshot: AtmosScreenshotItem;
  eager?: boolean;
  className?: string;
}) {
  return (
    <img
      src={screenshot.src}
      alt={screenshot.alt}
      width={screenshot.width}
      height={screenshot.height}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      fetchPriority={eager ? "high" : undefined}
      onError={(e) => {
        if (e.currentTarget.dataset.fallbackApplied === "true") return;
        e.currentTarget.dataset.fallbackApplied = "true";
        e.currentTarget.src = screenshot.fallbackSrc;
      }}
      className={`aspect-video w-full object-cover ${className}`.trim()}
    />
  );
}

export function AtmosRouteGlassSlab({
  height = 260,
  theme = "dark",
}: {
  height?: number;
  theme?: "dark" | "light";
}) {
  const reducedMotion = useReducedMotionPreference();
  const bg = theme === "light" ? "#f5f4fa" : "#07060C";

  return (
    <div
      className="overflow-hidden rounded-3xl"
      style={{ width: height, height }}
    >
      <Suspense fallback={null}>
        <LazyLiquidGlassLogo
          logo="/atmos-icon.png"
          ending="logo"
          aria-label="Atmos slow melt route transition"
          height={height}
          theme={theme}
          logoColor="original"
          logoSize={320}
          logoScale={0.72}
          finalLogoScale={1}
          tile={true}
          tileColor={bg}
          background={bg}
          speed={0.46}
          decay={2.4}
          bloom={0.42}
          dispersion={0.95}
          delay={0}
          loop={false}
          paused={reducedMotion}
          maxDpr={1.25}
          style={BRAND_MARK_STYLE}
        />
      </Suspense>
    </div>
  );
}
