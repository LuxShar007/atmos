import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowDownRight, ArrowLeft, ArrowRight, Clapperboard, Image as ImageIcon, Play, X, ZoomIn } from "lucide-react";
import { GENUINE_SCREENSHOTS, type ScreenshotItem } from "@/config/release";

type GalleryCategory = "All" | "Environments" | "Music" | "Lyrics" | "Widgets" | "Personalization";
type GalleryItem = ScreenshotItem & { category: Exclude<GalleryCategory, "All">; index: string };
interface VideoDemo {
  id: string; title: string; description: string; category: Exclude<GalleryCategory, "All">;
  src: string; poster?: string; zoomScale?: number; panX?: number; panY?: number;
  startAt?: number; endAt?: number;
}
const VIDEO_DEMOS: VideoDemo[] = [];
const CATEGORY_BY_ID: Record<string, GalleryItem["category"]> = {
  home: "Personalization", atmosphere: "Environments", pulse: "Music", lyrics: "Lyrics",
  widgets: "Widgets", companion: "Personalization", studio: "Personalization", settings: "Personalization",
};
const CATEGORIES: GalleryCategory[] = ["All", "Environments", "Music", "Lyrics", "Widgets", "Personalization"];
function CinematicVideo({ video }: { video: VideoDemo }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const startAt = video.startAt ?? 0;

  const handleLoadedMetadata = () => {
    if (videoRef.current && startAt > 0) videoRef.current.currentTime = startAt;
  };
  const handleTimeUpdate = () => {
    const element = videoRef.current;
    if (element && video.endAt !== undefined && element.currentTime >= video.endAt) {
      element.pause();
      element.currentTime = startAt;
      setPlaying(false);
    }
  };

  return (
    <div className="aspect-video overflow-hidden bg-black">
      <motion.video
        ref={videoRef}
        controls
        playsInline
        preload="none"
        poster={video.poster}
        onLoadedMetadata={handleLoadedMetadata}
        onTimeUpdate={handleTimeUpdate}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        animate={{
          scale: playing ? (video.zoomScale ?? 1.075) : 1,
          x: playing ? (video.panX ?? 0) : 0,
          y: playing ? (video.panY ?? 0) : 0,
        }}
        transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
        className="h-full w-full object-cover"
      >
        <source src={video.src} />
        Your browser does not support video playback.
      </motion.video>
    </div>
  );
}

const galleryItems: GalleryItem[] = GENUINE_SCREENSHOTS.map((shot, index) => ({
  ...shot, category: CATEGORY_BY_ID[shot.id] ?? "Personalization", index: String(index + 1).padStart(2, "0"),
}));

export function GalleryPage() {
  const [category, setCategory] = useState<GalleryCategory>("All");
  const [selected, setSelected] = useState<GalleryItem | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const filtered = useMemo(() => category === "All" ? galleryItems : galleryItems.filter((item) => item.category === category), [category]);
  const close = useCallback(() => { setSelected(null); setZoomed(false); }, []);
  const moveSelection = useCallback((direction: -1 | 1) => {
    if (!selected || !filtered.length) return;
    const currentIndex = filtered.findIndex((item) => item.id === selected.id);
    const next = filtered[(currentIndex + direction + filtered.length) % filtered.length];
    if (next) { setSelected(next); setZoomed(false); }
  }, [filtered, selected]);
  useEffect(() => {
    if (!selected) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const dialog = dialogRef.current;
    const focusable = () => dialog?.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );
    focusable()?.[0]?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        moveSelection(1);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        moveSelection(-1);
      } else if (event.key === "Tab") {
        const items = focusable();
        if (!items?.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      triggerRef.current?.focus();
    };
  }, [selected, filtered, close, moveSelection]);

  return (
    <div className="space-y-20 pb-12">
      <section className="relative overflow-hidden border-b border-white/10 pb-12 pt-8 sm:pb-16 sm:pt-14">
        <div className="pointer-events-none absolute -right-24 top-0 h-80 w-80 rounded-full bg-[#7654C8]/15 blur-3xl" />
        <div className="relative">
          <div className="mb-8 flex items-center justify-between gap-4 text-[10px] font-semibold tracking-[0.22em] text-white/40"><span>ATMOS / VISUAL ARCHIVE</span><span>01 — THE EXPERIENCE</span></div>
          <p className="mb-4 text-xs font-semibold tracking-[0.24em] text-[#B8A9FF]">A CLOSER LOOK AT THE EXPERIENCE</p>
          <h1 className="max-w-4xl text-5xl font-medium leading-[0.98] tracking-[-0.065em] text-white sm:text-7xl lg:text-8xl">See the room<br /><em className="font-normal text-[#B8A9FF]">come alive.</em></h1>
          <div className="mt-9 flex flex-col justify-between gap-6 border-t border-white/10 pt-5 sm:flex-row sm:items-end">
            <p className="max-w-xl text-sm leading-7 text-white/60 sm:text-base">A scene in motion. A track becoming colour. A detail finding its place. Explore the real interfaces and experiences inside Atmos.</p>
            <span className="text-[10px] font-semibold tracking-[0.18em] text-white/40">{String(filtered.length).padStart(2, "0")} SELECTED FRAMES</span>
          </div>
        </div>
      </section>

      <section aria-label="Screenshot gallery" className="space-y-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div><p className="text-[10px] font-semibold tracking-[0.2em] text-[#B8A9FF]">THE STILL COLLECTION</p><h2 className="mt-2 text-3xl font-medium tracking-[-0.045em] text-white sm:text-4xl">Every detail, in focus.</h2></div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter gallery by category">
            {CATEGORIES.map((item) => (
              <motion.button
                key={item}
                type="button"
                onClick={() => setCategory(item)}
                aria-pressed={category === item}
                whileTap={{ scale: 0.97 }}
                className={`relative overflow-hidden rounded-full border px-3 py-2 text-[11px] transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B8A9FF] ${
                  category === item
                    ? "border-[#B8A9FF]/50 text-white"
                    : "border-white/10 bg-white/[0.025] text-white/55 hover:border-white/25 hover:text-white"
                }`}
              >
                {category === item && (
                  <motion.span
                    layoutId="gallery-active-filter"
                    className="absolute inset-0 rounded-full bg-[#B8A9FF]/15"
                    transition={{ type: "spring", stiffness: 320, damping: 30 }}
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">{item}</span>
              </motion.button>
            ))}
          </div>
        </div>
        <motion.div layout className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <AnimatePresence mode="popLayout">
            {filtered.map((shot, index) => (
              <motion.button key={shot.id} layout type="button" onClick={(event) => { triggerRef.current = event.currentTarget; setSelected(shot); }} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }} transition={{ duration: 0.35, delay: index * 0.025 }} className={`group relative overflow-hidden rounded-2xl border border-white/10 bg-[#101014] text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#B8A9FF] ${index === 0 && filtered.length > 2 ? "md:col-span-2" : ""}`}>
                <div className={`relative overflow-hidden bg-[#09090D] ${index === 0 && filtered.length > 2 ? "aspect-[16/8]" : "aspect-[16/10]"}`}>
                  <img src={shot.src} alt={shot.title} loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-700 ease-out group-hover:scale-[1.035]" />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-black/5 opacity-80" />
                  <span className="absolute left-4 top-4 rounded-full border border-white/15 bg-black/35 px-3 py-1.5 text-[9px] font-semibold tracking-[0.16em] text-white/75 backdrop-blur-md">{shot.category.toUpperCase()}</span>
                  <span className="absolute bottom-4 right-4 flex h-10 w-10 items-center justify-center rounded-full border border-white/25 bg-black/30 text-white backdrop-blur-md transition group-hover:scale-110 group-hover:bg-white group-hover:text-black"><ZoomIn size={17} /></span>
                </div>
                <div className="flex items-start justify-between gap-4 p-5 sm:p-6">
                  <div><p className="text-[9px] font-semibold tracking-[0.2em] text-white/35">{shot.index} / ATMOS FRAME</p><h3 className="mt-2 text-lg font-medium tracking-tight text-white">{shot.title}</h3><p className="mt-2 max-w-xl text-xs leading-6 text-white/50">{shot.caption}</p></div>
                  <ArrowDownRight className="mt-1 shrink-0 text-white/45 transition group-hover:translate-x-1 group-hover:translate-y-1 group-hover:text-[#B8A9FF]" size={19} />
                </div>
              </motion.button>
            ))}
          </AnimatePresence>
        </motion.div>
      </section>

      <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#101015] p-6 sm:p-10 lg:p-12">
        <div className="pointer-events-none absolute -right-12 -top-24 h-72 w-72 rounded-full bg-[#7756C8]/15 blur-3xl" />
        <div className="relative flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl"><div className="mb-4 flex items-center gap-2 text-[10px] font-semibold tracking-[0.2em] text-[#B8A9FF]"><Clapperboard size={14} /> ATMOS / IN MOTION</div><h2 className="text-3xl font-medium tracking-[-0.05em] text-white sm:text-5xl">The details move.<br /><em className="font-normal text-[#B8A9FF]">So should the story.</em></h2><p className="mt-5 max-w-xl text-sm leading-7 text-white/55">Short, close-up demonstrations will live here: the control, the interaction, and the atmosphere it creates. These previews will use original Atmos recordings.</p></div>
          <div className="flex shrink-0 items-center gap-3 text-xs text-white/45"><ImageIcon size={16} /> STILL FRAMES <span className="text-white/20">/</span><Clapperboard size={16} /> MOTION STUDIES</div>
        </div>
        {VIDEO_DEMOS.length > 0 ? (
          <div className="relative mt-9 grid gap-5 md:grid-cols-2">
            {VIDEO_DEMOS.map((video) => <article key={video.id} className="overflow-hidden rounded-2xl border border-white/10 bg-black/30"><CinematicVideo video={video} /><div className="p-5"><p className="text-[9px] font-semibold tracking-[0.18em] text-[#B8A9FF]">{video.category.toUpperCase()}</p><h3 className="mt-2 text-lg text-white">{video.title}</h3><p className="mt-2 text-xs leading-6 text-white/55">{video.description}</p></div></article>)}
          </div>
        ) : (
          <div className="relative mt-9 flex flex-col items-start gap-4 rounded-2xl border border-dashed border-white/15 bg-black/20 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
            <div><p className="text-sm font-medium text-white">Motion studies are being prepared.</p><p className="mt-1 text-xs leading-6 text-white/45">The video gallery is ready for your original screen recordings. No stock or fabricated product footage.</p></div>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/10 px-3 py-2 text-[10px] font-semibold tracking-[0.12em] text-white/55"><Play size={12} /> FOOTAGE PENDING</span>
          </div>
        )}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5 text-[9px] font-semibold tracking-[0.2em] text-white/35"><span>THE EXPERIENCE IS BETTER IN MOTION.</span><span>ATMOS / A5MOS STUDIO</span></div>

      <AnimatePresence>
        {selected && (
          <motion.div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-3 backdrop-blur-xl sm:p-8" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={close} role="dialog" aria-modal="true" aria-label={selected.title}>
            <motion.div ref={dialogRef} tabIndex={-1} initial={{ opacity: 0, scale: 0.96, y: 16 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.98, y: 10 }} transition={{ duration: 0.28 }} className="relative flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0B0B10] shadow-2xl outline-none" onClick={(event) => event.stopPropagation()}>
              <div className="flex items-center justify-between border-b border-white/10 px-4 py-3 sm:px-5"><div><p className="text-sm font-medium text-white">{selected.title}</p><p className="mt-0.5 text-[10px] text-white/45">{selected.category} · {selected.caption}</p></div><div className="flex items-center gap-1">
                <button type="button" onClick={() => setZoomed((value) => !value)} aria-label={zoomed ? "Zoom out" : "Zoom in"} className="rounded-lg p-2 text-white/65 hover:bg-white/10 hover:text-white"><ZoomIn size={17} /></button>
                <button type="button" onClick={() => moveSelection(-1)} aria-label="Previous image" className="rounded-lg p-2 text-white/65 hover:bg-white/10 hover:text-white"><ArrowLeft size={17} /></button>
                <button type="button" onClick={() => moveSelection(1)} aria-label="Next image" className="rounded-lg p-2 text-white/65 hover:bg-white/10 hover:text-white"><ArrowRight size={17} /></button>
                <button type="button" onClick={close} aria-label="Close gallery" className="rounded-lg p-2 text-white/65 hover:bg-white/10 hover:text-white"><X size={18} /></button>
              </div></div>
              <div className="min-h-0 flex-1 overflow-auto bg-black/40 p-2 sm:p-5"><AnimatePresence mode="wait">
                    <motion.img
                      key={selected.id}
                      src={selected.src}
                      alt={selected.title}
                      initial={{ opacity: 0, y: 12, scale: 0.985 }}
                      animate={{ opacity: 1, y: 0, scale: zoomed ? 1.35 : 1 }}
                      exit={{ opacity: 0, y: -8, scale: 0.99 }}
                      transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                      className={`mx-auto max-h-[72vh] w-full object-contain ${zoomed ? "cursor-zoom-out" : "cursor-zoom-in"}`}
                      onClick={() => setZoomed((value) => !value)}
                    />
                  </AnimatePresence></div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
