import { useState } from "react";
import { ArrowRight, Download, Sparkles } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { AtmosMark } from "@/components/AtmosMark";
import { INSTALLER_FILENAME, STUDIO_NAME, type PublishedReleaseInfo } from "@/config/release";

export type WebsiteRoute =
  | "home" | "features" | "gallery" | "peach" | "manage" | "welcome"
  | "download" | "changelog" | "docs" | "privacy" | "terms" | "refunds" | "contact";

interface HomePageProps {
  release: PublishedReleaseInfo;
  onNavigate: (route: WebsiteRoute) => void;
}

const SHOWCASES = [
  { id: "desktop", label: "The desktop", src: "/screenshots/home.png", alt: "Atmos desktop dashboard and media controls", note: "A calmer, more personal desktop." },
  { id: "scenes", label: "Living scenes", src: "/screenshots/atmosphere.png", alt: "Atmos real-time atmospheric scene controls", note: "Ambient worlds shaped around your listening." },
  { id: "lyrics", label: "Music in motion", src: "/screenshots/lyrics.png", alt: "Atmos synced lyrics experience", note: "Your music, expressed beyond the player." },
];

const reveal = {
  hidden: { opacity: 0, y: 28, filter: "blur(8px)" },
  visible: { opacity: 1, y: 0, filter: "blur(0px)" },
};

function Reveal({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <motion.section
      variants={reveal}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.16 }}
      transition={{ duration: 0.72, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.section>
  );
}

export function HomePage({ release, onNavigate }: HomePageProps) {
  const [active, setActive] = useState(SHOWCASES[0]);

  return (
    <div className="space-y-32 pb-16 sm:space-y-40">
      <section className="relative isolate pt-10 sm:pt-16">
        <div aria-hidden="true" className="hero-aura pointer-events-none absolute -top-24 left-1/2 -z-10 h-[34rem] w-[54rem] max-w-[110vw] -translate-x-1/2" />
        <motion.div
          initial={{ opacity: 0, y: 22, filter: "blur(12px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ duration: 0.95, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto max-w-4xl text-center"
        >
          <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.045] px-3.5 py-2 text-[10px] font-medium tracking-[0.2em] text-[#C5B9FF] uppercase shadow-[0_8px_32px_rgba(0,0,0,.2)] backdrop-blur-xl">
            <span className="h-1.5 w-1.5 rounded-full bg-[#A994FF] shadow-[0_0_12px_#A994FF]" />
            A new atmosphere for Windows
          </div>
          <h1 className="text-5xl leading-[1.04] font-semibold tracking-[-0.065em] text-white sm:text-7xl lg:text-[5.6rem]">
            Make space for
            <span className="block bg-gradient-to-r from-white via-[#D9D0FF] to-[#9478FF] bg-clip-text text-transparent">something different.</span>
          </h1>
          <p className="mx-auto mt-7 max-w-xl text-sm leading-7 text-white/55 sm:text-base">
            Atmos brings your Windows desktop to life with immersive visuals, music-led experiences and a quieter kind of personalisation.
          </p>
          <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
            <button onClick={() => onNavigate("download")} className="glass-cta glass-cta-primary">
              Explore Atmos <ArrowRight className="h-4 w-4" />
            </button>
            <button onClick={() => onNavigate("peach")} className="glass-cta">
              <Sparkles className="h-4 w-4 text-[#B9A9FF]" /> Discover Peach
            </button>
          </div>
          <div className="mt-5 text-[10px] tracking-[0.14em] text-white/30 uppercase">Designed for Windows · By {STUDIO_NAME}</div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 48, scale: 0.975 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 1.1, delay: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="product-frame group relative mx-auto mt-16 max-w-5xl p-2 sm:mt-20 sm:p-3"
        >
          <div aria-hidden="true" className="product-frame-glow" />
          <img src="/screenshots/home.png" alt="Atmos application interface on Windows" fetchPriority="high" className="relative z-10 aspect-[16/9] w-full rounded-[1.1rem] border border-white/10 object-cover object-top shadow-2xl" />
          <div className="pointer-events-none absolute inset-x-0 bottom-2 z-20 flex justify-center sm:bottom-5">
            <div className="rounded-full border border-white/15 bg-[#111018]/70 px-4 py-2 text-[10px] tracking-[0.16em] text-white/65 uppercase shadow-xl backdrop-blur-2xl">The Atmos desktop experience</div>
          </div>
        </motion.div>
      </section>

      <Reveal className="mx-auto max-w-5xl">
        <div className="mb-9 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div className="max-w-xl">
            <p className="eyebrow">A closer look</p>
            <h2 className="section-heading">Not another desktop utility.</h2>
            <p className="mt-4 max-w-lg text-sm leading-7 text-white/50">A considered blend of motion, media and atmosphere. Explore a few moments from the experience.</p>
          </div>
          <button onClick={() => onNavigate("gallery")} className="inline-flex items-center gap-2 text-xs font-medium text-[#C5B9FF] transition hover:text-white">View selected captures <ArrowRight className="h-3.5 w-3.5" /></button>
        </div>
        <div className="showcase-shell p-2 sm:p-3">
          <div className="relative overflow-hidden rounded-[1.1rem] bg-black/40">
            <AnimatePresence mode="wait">
              <motion.img key={active.id} src={active.src} alt={active.alt} initial={{ opacity: 0, scale: 1.025, filter: "blur(5px)" }} animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }} exit={{ opacity: 0, scale: 0.99, filter: "blur(3px)" }} transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }} className="aspect-video w-full object-cover" />
            </AnimatePresence>
            <div className="absolute inset-x-0 bottom-0 flex flex-col justify-between gap-3 bg-gradient-to-t from-black/85 via-black/35 to-transparent p-5 sm:flex-row sm:items-end sm:p-7">
              <div>
                <div className="text-[10px] tracking-[0.18em] text-[#C5B9FF] uppercase">{active.label}</div>
                <p className="mt-1 text-sm text-white/85 sm:text-base">{active.note}</p>
              </div>
              <div className="flex gap-1.5" role="tablist" aria-label="Product moments">
                {SHOWCASES.map((item) => <button key={item.id} role="tab" aria-selected={active.id === item.id} aria-label={item.label} onClick={() => setActive(item)} className={`h-1.5 rounded-full transition-all duration-500 ${active.id === item.id ? "w-8 bg-white" : "w-3 bg-white/35 hover:bg-white/70"}`} />)}
              </div>
            </div>
          </div>
        </div>
      </Reveal>

      <Reveal className="mx-auto grid max-w-5xl items-center gap-10 lg:grid-cols-2 lg:gap-16">
        <div className="order-2 lg:order-1">
          <div className="editorial-image relative">
            <img src="/screenshots/atmosphere.png" alt="Atmos ambient scene experience" loading="lazy" className="aspect-[5/4] w-full rounded-2xl object-cover" />
            <div className="pointer-events-none absolute -right-4 -bottom-5 h-32 w-32 rounded-full bg-[#7656FF]/25 blur-3xl" />
          </div>
        </div>
        <div className="order-1 space-y-5 lg:order-2">
          <p className="eyebrow">01 — Atmosphere</p>
          <h2 className="section-heading">A desktop with a pulse.</h2>
          <p className="text-sm leading-7 text-white/55">Let your environment shift with your music. Atmospheric scenes, subtle movement and carefully tuned visual depth make the desktop feel less static—and more yours.</p>
          <button onClick={() => onNavigate("features")} className="text-xs font-medium text-[#C5B9FF] transition hover:text-white">Discover the experience <ArrowRight className="ml-1 inline h-3.5 w-3.5" /></button>
        </div>
      </Reveal>

      <Reveal className="mx-auto grid max-w-5xl items-center gap-10 lg:grid-cols-2 lg:gap-16">
        <div className="space-y-5">
          <p className="eyebrow">02 — Music, reimagined</p>
          <h2 className="section-heading">Let the moment take shape.</h2>
          <p className="text-sm leading-7 text-white/55">From synced lyrics to responsive visual details, Atmos gives the music around you a place to live—without taking over your workspace.</p>
          <button onClick={() => onNavigate("features")} className="text-xs font-medium text-[#C5B9FF] transition hover:text-white">Explore the details <ArrowRight className="ml-1 inline h-3.5 w-3.5" /></button>
        </div>
        <div className="editorial-image relative">
          <img src="/screenshots/lyrics.png" alt="Atmos animated synced lyrics" loading="lazy" className="aspect-[5/4] w-full rounded-2xl object-cover" />
          <div className="pointer-events-none absolute -left-5 -top-5 h-32 w-32 rounded-full bg-[#A994FF]/20 blur-3xl" />
        </div>
      </Reveal>

      <Reveal className="mx-auto max-w-5xl">
        <div className="peach-panel relative overflow-hidden rounded-[2rem] p-7 sm:p-12">
          <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-24 h-80 w-80 rounded-full bg-[#8E70FF]/20 blur-[90px]" />
          <div className="relative z-10 max-w-2xl">
            <p className="eyebrow">A little more, for those who want it</p>
            <h2 className="section-heading">Meet Atmos Peach.</h2>
            <p className="mt-4 max-w-xl text-sm leading-7 text-white/55">An elevated edition for deeper customisation, expanded visual experiences and more room to make Atmos your own.</p>
            <button onClick={() => onNavigate("peach")} className="glass-cta mt-7">Explore Atmos Peach <ArrowRight className="h-4 w-4" /></button>
          </div>
          <div className="relative z-10 mt-10 flex items-center gap-3 border-t border-white/10 pt-5 text-[10px] tracking-[0.15em] text-white/35 uppercase">
            <AtmosMark className="h-4 w-4" /> A considered extension of the Atmos experience
          </div>
        </div>
      </Reveal>

      <Reveal className="mx-auto max-w-5xl">
        <div className="final-panel flex flex-col justify-between gap-8 rounded-[2rem] p-7 sm:flex-row sm:items-center sm:p-10">
          <div>
            <p className="eyebrow">Your space, reimagined</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.045em] text-white">Find your atmosphere.</h2>
            <p className="mt-3 text-xs text-white/45">Atmos for Windows · {STUDIO_NAME}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button onClick={() => onNavigate("download")} className="glass-cta glass-cta-primary"><Download className="h-4 w-4" /> Get Atmos</button>
            <button onClick={() => onNavigate("changelog")} className="glass-cta">What's new <ArrowRight className="h-4 w-4" /></button>
          </div>
        </div>
        <p className="mt-5 text-center text-[10px] text-white/25">Windows x64 · {release.architecture} · {STUDIO_NAME}</p>
      </Reveal>
    </div>
  );
}
