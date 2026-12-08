import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowDownRight, X } from "lucide-react";
import { GENUINE_SCREENSHOTS, type ScreenshotItem } from "@/config/release";

const FEATURED_IDS = ["home", "atmosphere", "lyrics", "companion"];

export function GalleryPage() {
  const [selected, setSelected] = useState<ScreenshotItem | null>(null);
  const curated = FEATURED_IDS
    .map((id) => GENUINE_SCREENSHOTS.find((shot) => shot.id === id))
    .filter((shot): shot is ScreenshotItem => Boolean(shot));

  return (
    <div className="gallery-v3">
      <motion.header
        className="gallery-v3-hero"
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="gallery-v3-topline"><span>ATMOS / VISUAL ARCHIVE</span><span>SELECTED FRAMES · 2026</span></div>
        <p className="gallery-v3-kicker">A CLOSER LOOK AT THE EXPERIENCE</p>
        <h1>See the room<br /><em>come alive.</em></h1>
        <div className="gallery-v3-intro">
          <p>Atmos is a collection of little moments: a scene in motion, a track becoming colour, a detail finding its place. Take a look around.</p>
          <span><b>04</b> SELECTED VIEWS</span>
        </div>
      </motion.header>

      <div className="gallery-v3-grid">
        {curated.map((shot, index) => (
          <motion.button
            key={shot.id}
            type="button"
            onClick={() => setSelected(shot)}
            className={`gallery-v3-card gallery-v3-card-${index + 1}`}
            initial={{ opacity: 0, y: 26 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.12 }}
            transition={{ duration: 0.65, delay: (index % 2) * 0.08, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="gallery-v3-image">
              <img src={shot.src} alt={shot.title} loading="lazy" />
              <span className="gallery-v3-view"><ArrowDownRight size={17} /></span>
              <span className="gallery-v3-count">0{index + 1} / 04</span>
            </div>
            <div className="gallery-v3-caption">
              <div><h2>{shot.title}</h2><p>{shot.caption}</p></div>
              <span>OPEN FRAME ↗</span>
            </div>
          </motion.button>
        ))}
      </div>

      <div className="gallery-v3-foot"><span>THE EXPERIENCE IS BETTER IN MOTION.</span><span>ATMOS / A5MOS STUDIO</span></div>

      <AnimatePresence>
        {selected && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="gallery-v3-lightbox"
            onClick={() => setSelected(null)}
            role="dialog"
            aria-modal="true"
            aria-label={selected.title}
          >
            <motion.div
              initial={{ opacity: 0, y: 18, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.985 }}
              transition={{ duration: 0.3 }}
              className="gallery-v3-lightbox-panel"
              onClick={(event) => event.stopPropagation()}
            >
              <button type="button" onClick={() => setSelected(null)} aria-label="Close preview" className="gallery-v3-close"><X size={18} /></button>
              <img src={selected.src} alt={selected.title} />
              <div className="gallery-v3-lightbox-caption"><strong>{selected.title}</strong><span>{selected.caption}</span></div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
