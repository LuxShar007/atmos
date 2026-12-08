import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { GENUINE_SCREENSHOTS, type ScreenshotItem } from "@/config/release";

// A deliberately small editorial selection. The full feature list belongs on /features.
const FEATURED_IDS = ["home", "atmosphere", "lyrics", "companion"];

export function GalleryPage() {
  const [selected, setSelected] = useState<ScreenshotItem | null>(null);
  const curated = FEATURED_IDS.map((id) => GENUINE_SCREENSHOTS.find((shot) => shot.id === id)).filter((shot): shot is ScreenshotItem => Boolean(shot));

  return (
    <div className="mx-auto max-w-5xl space-y-12 pb-12">
      <motion.header initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }} className="max-w-2xl pt-8">
        <p className="eyebrow">Selected moments</p>
        <h1 className="section-heading mt-4">A glimpse into Atmos.</h1>
        <p className="mt-5 max-w-xl text-sm leading-7 text-white/50">A small collection of views from the experience. Each capture is chosen to show the character of Atmos—not every control behind it.</p>
      </motion.header>

      <div className="grid gap-7 md:grid-cols-2">
        {curated.map((shot, index) => (
          <motion.button
            key={shot.id}
            type="button"
            onClick={() => setSelected(shot)}
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.65, delay: (index % 2) * 0.08, ease: [0.22, 1, 0.36, 1] }}
            className="gallery-card group text-left"
          >
            <div className="overflow-hidden rounded-2xl">
              <img src={shot.src} alt={shot.title} loading="lazy" className="aspect-[16/10] w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.035]" />
            </div>
            <div className="flex items-start justify-between gap-4 px-1 pt-4">
              <div>
                <h2 className="text-sm font-medium text-white">{shot.title}</h2>
                <p className="mt-1.5 max-w-sm text-xs leading-5 text-white/45">{shot.caption}</p>
              </div>
              <span className="mt-0.5 text-xs text-[#B8A9FF] opacity-0 transition-opacity duration-300 group-hover:opacity-100">View ↗</span>
            </div>
          </motion.button>
        ))}
      </div>

      <AnimatePresence>
        {selected && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-xl" onClick={() => setSelected(null)} role="dialog" aria-modal="true" aria-label={selected.title}>
            <motion.div initial={{ opacity: 0, y: 16, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10, scale: 0.985 }} transition={{ duration: 0.3 }} className="relative w-full max-w-6xl rounded-2xl border border-white/10 bg-[#0D0C12] p-2 shadow-2xl" onClick={(event) => event.stopPropagation()}>
              <button type="button" onClick={() => setSelected(null)} aria-label="Close preview" className="absolute right-4 top-4 z-10 rounded-full border border-white/15 bg-black/65 p-2 text-white/80 backdrop-blur-xl hover:text-white"><X className="h-4 w-4" /></button>
              <img src={selected.src} alt={selected.title} className="max-h-[78vh] w-full rounded-xl object-contain" />
              <div className="px-3 py-3"><div className="text-sm text-white">{selected.title}</div><div className="mt-1 text-xs text-white/45">{selected.caption}</div></div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
