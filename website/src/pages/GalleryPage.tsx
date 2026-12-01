import { useState } from "react";
import { X } from "lucide-react";
import { GENUINE_SCREENSHOTS, type ScreenshotItem } from "@/config/release";

export function GalleryPage() {
  const [selected, setSelected] = useState<ScreenshotItem | null>(null);

  return (
    <div className="space-y-10">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-white">Gallery</h1>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {GENUINE_SCREENSHOTS.map((shot) => (
          <button
            key={shot.id}
            type="button"
            onClick={() => setSelected(shot)}
            className="group overflow-hidden rounded-2xl border border-white/8 bg-[#111115] text-left transition hover:border-[#7C5CFF]/50"
          >
            <div className="overflow-hidden bg-black/40">
              <img
                src={shot.src}
                alt={shot.title}
                loading="lazy"
                className="aspect-video w-full object-cover transition duration-300 group-hover:scale-[1.015]"
              />
            </div>
            <div className="p-4">
              <h2 className="text-sm font-semibold text-white">{shot.title}</h2>
              <p className="mt-1 text-xs leading-relaxed text-white/60">{shot.caption}</p>
            </div>
          </button>
        ))}
      </div>

      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
          onClick={() => setSelected(null)}
          role="dialog"
          aria-modal="true"
          aria-label={selected.title}
        >
          <div
            className="relative max-w-5xl overflow-hidden rounded-2xl border border-white/12 bg-[#111115] p-3"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="absolute top-5 right-5 rounded-lg bg-black/70 p-2 text-white/80 hover:text-white"
              aria-label="Close preview"
            >
              <X className="h-4 w-4" />
            </button>
            <img src={selected.src} alt={selected.title} className="max-h-[80vh] w-full rounded-xl object-contain" />
            <div className="px-2 pt-3 pb-1">
              <div className="text-sm font-semibold text-white">{selected.title}</div>
              <div className="mt-0.5 text-xs text-white/60">{selected.caption}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
