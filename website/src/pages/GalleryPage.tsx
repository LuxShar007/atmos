import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Maximize2, X } from "lucide-react";
import {
  AtmosBubbleButton,
  AtmosBubbleSurface,
  AtmosScreenshotImage,
  AtmosStatusBadge,
} from "@/components/AtmosUI";
import { FanGallery } from "@/components/reactdrops/fan-gallery";
import { ATMOS_SCREENSHOTS, type AtmosScreenshotItem } from "@/config/atmosMedia";
import { useInViewport, useViewportTier } from "@/hooks/useViewportMotion";

const LazyFractalGlass = lazy(() =>
  import("@/components/reactdrops/fractal-glass").then((m) => ({
    default: m.FractalGlass,
  })),
);

const CATEGORIES = ["All", "Workspace", "Atmosphere", "Companion"] as const;

export function GalleryPage() {
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>("All");
  const [selected, setSelected] = useState<AtmosScreenshotItem>(ATMOS_SCREENSHOTS[0]!);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const viewportTier = useViewportTier();
  const previewRef = useRef<HTMLDivElement>(null);
  const previewInView = useInViewport(previewRef, "80px 0px");
  const [previewEntered, setPreviewEntered] = useState(false);

  useEffect(() => {
    if (previewInView) setPreviewEntered(true);
  }, [previewInView]);

  const filtered =
    category === "All"
      ? ATMOS_SCREENSHOTS
      : ATMOS_SCREENSHOTS.filter((item) => item.category === category);

  const selectedIndex = Math.max(
    0,
    filtered.findIndex((item) => item.id === selected.id),
  );

  const stepLightbox = (delta: number) => {
    if (filtered.length === 0) return;
    const nextIndex = (selectedIndex + delta + filtered.length) % filtered.length;
    setSelected(filtered[nextIndex]!);
  };

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxOpen(false);
      else if (e.key === "ArrowLeft") {
        setSelected((curr) => {
          const idx = filtered.findIndex((item) => item.id === curr.id);
          const next = ((idx < 0 ? 0 : idx) - 1 + filtered.length) % filtered.length;
          return filtered[next] ?? curr;
        });
      } else if (e.key === "ArrowRight") {
        setSelected((curr) => {
          const idx = filtered.findIndex((item) => item.id === curr.id);
          const next = ((idx < 0 ? 0 : idx) + 1) % filtered.length;
          return filtered[next] ?? curr;
        });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxOpen, filtered]);

  return (
    <div className="space-y-10 pb-12">
      <div className="space-y-4">
        <AtmosStatusBadge label="Genuine Application Captures" finish="silver" />
        <h1 className="atmos-editorial-heading">Atmos in focus.</h1>
        <p className="atmos-editorial-sub max-w-2xl">
          Every frame below is an authentic 1920&times;1080 capture from the Atmos Windows desktop
          application, curated without duplicates.
        </p>

        <div className="flex flex-wrap gap-2 pt-2">
          {CATEGORIES.map((cat) => (
            <AtmosBubbleButton
              key={cat}
              type="button"
              active={category === cat}
              onClick={() => {
                setCategory(cat);
                const first =
                  cat === "All"
                    ? ATMOS_SCREENSHOTS[0]
                    : ATMOS_SCREENSHOTS.find((s) => s.category === cat);
                if (first) setSelected(first);
              }}
              className="px-4 py-2 text-xs font-medium text-white"
            >
              {cat}
            </AtmosBubbleButton>
          ))}
        </div>
      </div>

      <div className="atmos-panel flex min-h-[390px] flex-col justify-start overflow-hidden rounded-[32px] p-5 sm:min-h-[500px] sm:p-8 lg:min-h-[540px]">
        <FanGallery
          items={filtered.map((item) => ({
            src: item.src,
            fallbackSrc: item.fallbackSrc,
            alt: item.alt,
          }))}
          title={`${category} Screens`}
          subtitle="Select any card below to inspect with Fractal Glass or open full-size."
          showTitle
          entrance="stack"
          cardWidth={viewportTier === "mobile" ? 210 : 300}
          aspectRatio={16 / 9}
          onSelect={(idx) => {
            const match = filtered[idx];
            if (match) setSelected(match);
          }}
          ariaLabel="Atmos filtered gallery"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.35fr_0.65fr]">
        <div
          ref={previewRef}
          className="relative aspect-video w-full overflow-hidden rounded-3xl border border-white/12 bg-[#0B0A12]"
        >
          {previewEntered || previewInView ? (
            <Suspense fallback={<AtmosScreenshotImage screenshot={selected} />}>
              <LazyFractalGlass
                src={selected.src}
                fallbackSrc={selected.fallbackSrc}
                alt={selected.alt}
                style={{ aspectRatio: "16 / 9" }}
                borderRadius={24}
                distortion={0.4}
                refraction={0.65}
                blur={0.1}
                hoverEffect
                hoverPreset="glass-on-hover"
                maxDpr={1.25}
              />
            </Suspense>
          ) : (
            <AtmosScreenshotImage screenshot={selected} />
          )}

          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            aria-label={`Open ${selected.title} full-size preview`}
            className="absolute right-4 bottom-4 z-10 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-[#0B0A12]/85 px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur-sm transition hover:border-[#8065FF] hover:bg-[#0B0A12]"
          >
            <Maximize2 className="h-3.5 w-3.5 text-[#D5CAFF]" aria-hidden="true" />
            View full size
          </button>
        </div>

        <AtmosBubbleSurface className="flex flex-col justify-between rounded-3xl p-6 lg:min-h-[470px]">
          <div className="min-h-[116px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold tracking-wider text-[#B8A9FF] uppercase">
                {selected.category}
              </span>
              <span className="text-[11px] text-white/50">
                {selected.width}&times;{selected.height}
              </span>
            </div>
            <h2 className="mt-2 text-2xl font-semibold text-white">{selected.title}</h2>
            <p className="mt-3 text-sm leading-relaxed text-white/65">{selected.subtitle}</p>
          </div>

          <div className="mt-6 min-h-[216px] space-y-2">
            {filtered.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelected(item)}
                className={`w-full rounded-xl border px-3.5 py-2.5 text-left text-xs transition ${
                  selected.id === item.id
                    ? "border-[#8065FF] bg-[#8065FF]/20 text-white"
                    : "border-white/10 bg-white/[0.03] text-white/65 hover:text-white"
                }`}
              >
                <div className="font-semibold text-white">{item.title}</div>
                <div className="mt-0.5 text-[11px] text-white/55">{item.category}</div>
              </button>
            ))}
          </div>
        </AtmosBubbleSurface>
      </div>

      <section aria-label="All selected screenshots" className="space-y-4">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-lg font-semibold text-white">Curated Screen Index</h2>
          <span key={category} className="text-xs text-white/55 tabular-nums">
            {filtered.length} verified 16:9 {filtered.length === 1 ? "capture" : "captures"}
          </span>
        </div>

        <div key={category} className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => {
            const isSelected = selected.id === item.id;
            return (
              <AtmosBubbleSurface
                key={item.id}
                className={`flex flex-col justify-between overflow-hidden rounded-3xl p-4 transition ${
                  isSelected ? "ring-1 ring-[#8065FF]/70" : ""
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelected(item);
                    setLightboxOpen(true);
                  }}
                  aria-label={`View ${item.title} full size`}
                  className="group relative overflow-hidden rounded-2xl border border-white/10 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D5CAFF]"
                >
                  <AtmosScreenshotImage
                    screenshot={item}
                    className="transition-transform duration-300 group-hover:scale-[1.02]"
                  />
                  <span className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-full border border-white/15 bg-[#0B0A12]/80 px-2.5 py-1 text-[11px] font-medium text-white">
                    <Maximize2 className="h-3 w-3 text-[#D5CAFF]" aria-hidden="true" />
                    Full size
                  </span>
                </button>

                <div className="mt-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold tracking-wider text-[#B8A9FF] uppercase">
                    <span>{item.category}</span>
                    <span className="text-white/45">1920&times;1080</span>
                  </div>
                  <h3 className="text-base font-semibold text-white">{item.title}</h3>
                  <p className="text-xs leading-relaxed text-white/65">{item.subtitle}</p>
                </div>
              </AtmosBubbleSurface>
            );
          })}
        </div>
      </section>

      {lightboxOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${selected.title} full-size screenshot viewer`}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-[#07060C]/92 p-4 sm:p-8"
          onClick={() => setLightboxOpen(false)}
        >
          <div
            className="relative flex w-full max-w-6xl flex-col gap-4 rounded-3xl border border-white/15 bg-[#0E0D16] p-4 shadow-2xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4">
              <div>
                <span className="text-[11px] font-semibold tracking-wider text-[#B8A9FF] uppercase">
                  {selected.category} · {selected.width}&times;{selected.height}
                </span>
                <h2 className="text-lg font-semibold text-white">{selected.title}</h2>
              </div>

              <div className="flex items-center gap-2">
                {filtered.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => stepLightbox(-1)}
                      aria-label="Previous screenshot"
                      className="rounded-xl border border-white/15 bg-white/5 p-2 text-white/80 hover:bg-white/10 hover:text-white"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => stepLightbox(1)}
                      aria-label="Next screenshot"
                      className="rounded-xl border border-white/15 bg-white/5 p-2 text-white/80 hover:bg-white/10 hover:text-white"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setLightboxOpen(false)}
                  aria-label="Close full-size viewer"
                  className="rounded-xl border border-white/15 bg-white/5 p-2 text-white/80 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#07060C]">
              <AtmosScreenshotImage
                screenshot={selected}
                eager
                className="max-h-[75vh] w-full object-contain"
              />
            </div>

            <p className="text-xs leading-relaxed text-white/70">{selected.subtitle}</p>
          </div>
        </div>
      )}
    </div>
  );
}
