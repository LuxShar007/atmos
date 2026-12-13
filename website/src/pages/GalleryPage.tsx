import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowDownRight, ArrowLeft, ArrowRight, ArrowUpRight, X } from "lucide-react";
import { GENUINE_SCREENSHOTS, type ScreenshotItem } from "@/config/release";
import { AtmosVisualField } from "@/components/AtmosVisualField";

const FILTERS = ["All", "Scenes", "Sound", "Desktop", "Studio"] as const;
type GalleryFilter = (typeof FILTERS)[number];

function categoryFor(id: string): Exclude<GalleryFilter, "All"> {
  if (id === "atmosphere") return "Scenes";
  if (id === "pulse" || id === "lyrics") return "Sound";
  if (id === "home" || id === "companion" || id === "widgets") return "Desktop";
  return "Studio";
}

export function GalleryPage() {
  const [selected, setSelected] = useState<ScreenshotItem | null>(null);
  const [filter, setFilter] = useState<GalleryFilter>("All");

  const items = useMemo(
    () => GENUINE_SCREENSHOTS.filter((shot) => filter === "All" || categoryFor(shot.id) === filter),
    [filter],
  );
  const selectedIndex = selected ? items.findIndex((item) => item.id === selected.id) : -1;

  const moveSelection = useCallback((direction: -1 | 1) => {
    if (selectedIndex < 0 || items.length < 2) return;
    const nextIndex = (selectedIndex + direction + items.length) % items.length;
    setSelected(items[nextIndex] ?? null);
  }, [items, selectedIndex]);

  useEffect(() => {
    if (!selected) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelected(null);
      if (event.key === "ArrowRight") {
        event.preventDefault();
        moveSelection(1);
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        moveSelection(-1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selected, moveSelection]);

  return (
    <div className="gallery-v3 gallery-v4">
      <motion.header
        className="gallery-v3-hero"
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="gallery-v3-topline"><span>ATMOS / VISUAL ARCHIVE</span><span>THE PRODUCT, IN FRAME</span></div>
        <p className="gallery-v3-kicker">A CLOSER LOOK AT THE EXPERIENCE</p>
        <h1>Explore every<br /><em>side of Atmos.</em></h1>
        <div className="gallery-v3-intro">
          <p>From living environments to the smallest desktop details. Browse the real interface, open any frame, and take a closer look.</p>
          <span><b>{String(GENUINE_SCREENSHOTS.length).padStart(2, "0")}</b> PRODUCT VIEWS</span>
        </div>
      </motion.header>

      <section className="gallery-fan-showcase" aria-label="Featured Atmos screens">
        <div className="gallery-fan-copy">
          <span>THE VISUAL LANGUAGE / 01—05</span>
          <h2>Every layer.<br /><em>One atmosphere.</em></h2>
          <p>Select a frame to open the full view. The archive below stays filterable by feature.</p>
        </div>
        <AtmosVisualField
          className="gallery-fan-field"
          mode="fan"
          items={items}
          onSelect={(item) => setSelected(GENUINE_SCREENSHOTS.find((shot) => shot.id === item.id) ?? null)}
          label="Fanned screenshot gallery. Select a screenshot to inspect it."
        />
      </section>

      <div className="gallery-v4-toolbar">
        <div className="gallery-v4-filters" role="group" aria-label="Filter product screenshots">
          {FILTERS.map((item) => {
            const count = item === "All"
              ? GENUINE_SCREENSHOTS.length
              : GENUINE_SCREENSHOTS.filter((shot) => categoryFor(shot.id) === item).length;
            return (
              <button
                key={item}
                type="button"
                className={filter === item ? "gallery-v4-filter is-active" : "gallery-v4-filter"}
                onClick={() => setFilter(item)}
                aria-pressed={filter === item}
              >
                {item}<span>{String(count).padStart(2, "0")}</span>
              </button>
            );
          })}
        </div>
        <span className="gallery-v4-current">{items.length} FRAMES / SELECT A VIEW</span>
      </div>

      <motion.div layout className="gallery-v4-grid">
        <AnimatePresence mode="popLayout">
          {items.map((shot, index) => (
            <motion.button
              layout
              key={shot.id}
              type="button"
              onClick={() => setSelected(shot)}
              className={`gallery-v4-card gallery-v4-card-${shot.id}`}
              initial={{ opacity: 0, y: 24, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              transition={{ duration: 0.42, delay: (index % 3) * 0.035, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="gallery-v4-image">
                <img src={shot.src} alt={shot.title} loading="lazy" />
                <span className="gallery-v4-image-shade" />
                <span className="gallery-v4-category">{categoryFor(shot.id).toUpperCase()}</span>
                <span className="gallery-v4-view"><ArrowUpRight size={17} /></span>
              </div>
              <div className="gallery-v4-caption">
                <div><span>0{index + 1} / {String(items.length).padStart(2, "0")}</span><h2>{shot.title}</h2><p>{shot.caption}</p></div>
                <ArrowDownRight size={17} />
              </div>
            </motion.button>
          ))}
        </AnimatePresence>
      </motion.div>

      <div className="gallery-v3-foot"><span>REAL SCREENS. REAL FEATURES.</span><span>ATMOS / A5MOS STUDIO</span></div>

      <AnimatePresence>
        {selected && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="gallery-v3-lightbox gallery-v4-lightbox"
            onClick={() => setSelected(null)}
            role="dialog"
            aria-modal="true"
            aria-label={selected.title}
          >
            <motion.div
              initial={{ opacity: 0, y: 18, scale: 0.975 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.985 }}
              transition={{ duration: 0.3 }}
              className="gallery-v3-lightbox-panel gallery-v4-lightbox-panel"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="gallery-v4-lightbox-top">
                <span>ATMOS / {categoryFor(selected.id).toUpperCase()}</span>
                <span>{String(selectedIndex + 1).padStart(2, "0")} / {String(items.length).padStart(2, "0")}</span>
              </div>
              <button type="button" onClick={() => setSelected(null)} aria-label="Close preview" className="gallery-v3-close"><X size={18} /></button>
              <img src={selected.src} alt={selected.title} />
              <div className="gallery-v3-lightbox-caption gallery-v4-lightbox-caption">
                <div><strong>{selected.title}</strong><span>{selected.caption}</span></div>
                <div className="gallery-v4-lightbox-actions">
                  <button type="button" aria-label="Previous image" onClick={() => moveSelection(-1)}><ArrowLeft size={16} /></button>
                  <button type="button" aria-label="Next image" onClick={() => moveSelection(1)}><ArrowRight size={16} /></button>
                </div>
              </div>
              <p className="gallery-v4-key-hint">USE ← → TO EXPLORE · ESC TO CLOSE</p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
