import { ArrowDownRight, ArrowRight, AudioLines, Download, Sparkles } from "lucide-react";
import { useRef } from "react";
import { motion, useReducedMotion, useScroll, useSpring, useTransform } from "motion/react";
import { AtmosMark } from "@/components/AtmosMark";
import { STUDIO_NAME, type PublishedReleaseInfo } from "@/config/release";

export type WebsiteRoute =
  | "home" | "features" | "gallery" | "peach" | "manage" | "welcome"
  | "download" | "changelog" | "docs" | "privacy" | "terms" | "refunds" | "contact" | "getting-started";

interface HomePageProps {
  release: PublishedReleaseInfo;
  onNavigate: (route: WebsiteRoute) => void;
}

const ease = [0.22, 1, 0.36, 1] as const;

export function HomePage({ release, onNavigate }: HomePageProps) {
  const pageRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: pageRef, offset: ["start start", "end end"] });
  const smoothProgress = useSpring(scrollYProgress, { stiffness: 120, damping: 28, restDelta: 0.001 });
  const heroVisualY = useTransform(scrollYProgress, [0, 0.22], [0, -54]);
  const peachVisualY = useTransform(scrollYProgress, [0.42, 0.88], [42, -42]);

  return (
    <div ref={pageRef} className="atmos-editorial home-v3">
      <motion.div className="home-scroll-progress" style={{ scaleX: reduceMotion ? 0 : smoothProgress }} aria-hidden="true" />
      <section className="home-hero">
        <div className="home-hero-grid" aria-hidden="true" />
        <div className="home-hero-orb home-hero-orb-a" aria-hidden="true" />
        <div className="home-hero-orb home-hero-orb-b" aria-hidden="true" />

        <div className="home-hero-layout">
          <div className="home-hero-copy">
            <motion.p
              className="home-eyebrow"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, ease }}
            >
              THE DESKTOP, RE-ENGINEERED
            </motion.p>
            <motion.h1
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.72, ease }}
            >
              Make room<br />for <em>Atmos.</em>
            </motion.h1>
            <motion.p
              className="home-hero-description"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.75, delay: 0.18, ease }}
            >
              Your desktop becomes a living canvas. Visuals respond to music, lyrics find their rhythm, and the details around you finally feel like yours.
            </motion.p>
            <motion.div
              className="home-hero-actions"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.28, ease }}
            >
              <button className="home-button-primary" onClick={() => onNavigate("download")}>
                <Download size={15} /> Get Atmos <ArrowDownRight size={15} />
              </button>
              <button className="home-button-quiet" onClick={() => onNavigate("gallery")}>
                Explore the experience <ArrowRight size={15} />
              </button>
            </motion.div>
            <div className="home-hero-specs">
              <span><b>01</b> LIVE ENVIRONMENTS</span>
              <span><b>02</b> MUSIC-AWARE MOTION</span>
              <span><b>03</b> DESKTOP WIDGETS</span>
            </div>
          </div>

          <motion.div
            className="home-visual-stage"
            style={{ y: reduceMotion ? 0 : heroVisualY }}
            initial={{ opacity: 0, y: 40, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 1.05, delay: 0.12, ease }}
          >
            <div className="home-visual-halo" />
            <div className="home-screen-frame">
              <div className="home-screen-chrome">
                <span className="home-screen-brand"><AtmosMark /> ATMOS / DESKTOP</span>
                <span className="home-screen-indicator"><i /> SYSTEM ONLINE</span>
              </div>
              <img src="/screenshots/home.png" alt="Atmos desktop application interface" fetchPriority="high" />
              <div className="home-screen-caption">
                <span>THE CONTROL ROOM</span>
                <span>01 — LIVE PREVIEW</span>
              </div>
            </div>

            <motion.div
              className="home-float-card home-float-a"
              animate={{ y: [0, -9, 0], rotate: [-2, -1, -2] }}
              transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
            >
              <span className="home-card-overline"><AudioLines size={12} /> AUDIO REACTIVE</span>
              <strong>Feel the<br /><em>frequency.</em></strong>
              <span className="home-wave"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></span>
            </motion.div>

            <motion.div
              className="home-float-card home-float-b"
              animate={{ y: [0, 8, 0] }}
              transition={{ duration: 8, repeat: Infinity, ease: "easeInOut", delay: 0.8 }}
            >
              <img src="/screenshots/lyrics.png" alt="" loading="lazy" />
              <span><b>LYRICS IN MOTION</b><small>Every line, in time.</small></span>
              <ArrowDownRight size={15} />
            </motion.div>
            <div className="home-visual-index">ATMOSPHERE ENGINE <span>↗</span></div>
          </motion.div>
        </div>

        <div className="home-hero-bottomline">
          <span>NOT ANOTHER WALLPAPER APP.</span>
          <span>SCROLL TO ENTER <b>↓</b></span>
          <span>BUILT BY {STUDIO_NAME.toUpperCase()}</span>
        </div>
      </section>

      <section className="home-marquee" aria-label="Atmos capabilities">
        <div className="home-marquee-track">
          <span>LIVE WALLPAPERS</span><i>✳</i><span>VISUAL AUDIO</span><i>✳</i><span>LYRICS</span><i>✳</i><span>DESKTOP WIDGETS</span><i>✳</i><span>PERSONAL THEMES</span><i>✳</i>
          <span>LIVE WALLPAPERS</span><i>✳</i><span>VISUAL AUDIO</span><i>✳</i><span>LYRICS</span><i>✳</i><span>DESKTOP WIDGETS</span><i>✳</i><span>PERSONAL THEMES</span><i>✳</i>
        </div>
      </section>

      <section className="home-manifesto">
        <div className="home-section-label"><span>01 / THE IDEA</span><span>AN OPERATING SYSTEM FOR YOUR AESTHETIC</span></div>
        <div className="home-manifesto-grid">
          <motion.h2 initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.4 }} transition={{ duration: 0.72, ease }}>
            Your screen is<br />more than a <em>surface.</em>
          </motion.h2>
          <motion.div className="home-manifesto-copy" initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.35 }} transition={{ duration: 0.65, delay: 0.1, ease }}>
            <p>It is the space you return to, the music you live in, the atmosphere that follows your day. Atmos brings those moments together in one expressive layer for Windows.</p>
            <button className="home-text-link" onClick={() => onNavigate("features")}>Discover what makes it different <ArrowRight size={16} /></button>
          </motion.div>
        </div>
        <div className="home-manifesto-rule"><span>ATMOS / 2026</span><span>DESIGN YOUR EVERYDAY</span></div>
      </section>

      <section className="home-experiences">
        <div className="home-section-label"><span>02 / THE EXPERIENCE</span><span>FOUR WAYS TO MAKE IT YOURS</span></div>
        <div className="home-experience-grid">
          <button className="home-experience-card home-experience-large" onClick={() => onNavigate("gallery")}>
            <img src="/screenshots/atmosphere.png" alt="Atmos living desktop environments" loading="lazy" />
            <span className="home-image-shade" />
            <span className="home-experience-number">01 / ENVIRONMENTS</span>
            <span className="home-experience-title">A world that<br /><em>moves with you.</em></span>
            <span className="home-experience-arrow"><ArrowDownRight size={18} /></span>
          </button>
          <button className="home-experience-card" onClick={() => onNavigate("gallery")}>
            <img src="/screenshots/pulse.png" alt="Atmos audio reactive visualizer" loading="lazy" />
            <span className="home-image-shade" />
            <span className="home-experience-number">02 / SOUND</span>
            <span className="home-experience-title">See what<br /><em>you hear.</em></span>
            <span className="home-experience-arrow"><ArrowDownRight size={18} /></span>
          </button>
          <button className="home-experience-card" onClick={() => onNavigate("gallery")}>
            <img src="/screenshots/widgets.png" alt="Atmos desktop widgets" loading="lazy" />
            <span className="home-image-shade" />
            <span className="home-experience-number">03 / WIDGETS</span>
            <span className="home-experience-title">Details in<br /><em>their place.</em></span>
            <span className="home-experience-arrow"><ArrowDownRight size={18} /></span>
          </button>
          <button className="home-experience-card home-experience-wide" onClick={() => onNavigate("gallery")}>
            <img src="/screenshots/lyrics.png" alt="Atmos synchronized lyrics interface" loading="lazy" />
            <span className="home-image-shade" />
            <span className="home-experience-number">04 / LISTENING</span>
            <span className="home-experience-title">Let every track<br /><em>leave a trace.</em></span>
            <span className="home-experience-arrow"><ArrowDownRight size={18} /></span>
          </button>
        </div>
      </section>

      <section className="home-guide-callout relative overflow-hidden rounded-3xl border border-white/10 bg-[#101015] p-7 sm:p-10">
        <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-[#7C5CFF]/15 blur-3xl" />
        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-xl">
            <p className="text-[10px] font-semibold tracking-[0.2em] text-[#B8A9FF]">NEW TO ATMOS? / START HERE</p>
            <h2 className="mt-3 text-3xl font-medium tracking-[-0.05em] text-white sm:text-4xl">Your setup.<br /><em className="font-normal text-[#B8A9FF]">Your way in.</em></h2>
            <p className="mt-4 text-sm leading-7 text-white/55">Follow the field guide to install Atmos, explore its scenes, and make the experience your own.</p>
          </div>
          <button type="button" onClick={() => onNavigate("getting-started")} className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-[#B8A9FF]/30 bg-[#B8A9FF]/10 px-5 py-3 text-xs font-semibold text-[#E2D8FF] transition hover:bg-[#B8A9FF]/20 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#B8A9FF]">Explore the field guide <ArrowRight size={15} /></button>
        </div>
      </section>

      <section className="home-peach">
        <div className="home-peach-orbit home-peach-orbit-one" />
        <div className="home-peach-orbit home-peach-orbit-two" />
        <motion.div className="home-peach-copy" initial={{ opacity: 0, x: -24 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true, amount: 0.3 }} transition={{ duration: 0.75, ease }}>
          <span className="home-section-tag"><Sparkles size={13} /> THE ELEVATED EDITION</span>
          <p className="home-peach-kicker">ATMOS / 02</p>
          <h2>For the ones<br />who want <em>more.</em></h2>
          <p className="home-peach-description">Atmos Peach takes personalisation further with the full creative toolkit, advanced scenes and room to make every screen your own.</p>
          <button className="home-button-dark" onClick={() => onNavigate("peach")}>Meet Atmos Peach <ArrowRight size={16} /></button>
        </motion.div>
        <motion.div className="home-peach-art" style={{ y: reduceMotion ? 0 : peachVisualY }} aria-hidden="true">
          <div className="home-peach-glass" />
          <span>PEACH<br />EDITION</span>
        </motion.div>
        <div className="home-peach-foot"><span>ONE-TIME LICENSE</span><span>1 / 3 / 5 DEVICES</span><span>MADE TO FEEL PERSONAL</span></div>
      </section>

      <motion.section className="home-final-cta" initial={{ opacity: 0, y: 32 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.22 }} transition={{ duration: 0.8, ease }}>
        <div className="home-final-mark"><AtmosMark /></div>
        <p>YOUR WINDOWS. YOUR WORLD.</p>
        <h2>Find your<br /><em>atmosphere.</em></h2>
        <div className="home-final-actions">
          <button className="home-button-primary" onClick={() => onNavigate("download")}><Download size={15} /> Download Atmos <ArrowDownRight size={15} /></button>
          <button className="home-button-quiet" onClick={() => onNavigate("features")}>Explore all features <ArrowRight size={15} /></button>
        </div>
        <div className="home-final-foot"><span>DESIGNED FOR WINDOWS</span><span>{STUDIO_NAME}</span><span>© 2026</span></div>
      </motion.section>

      <p className="sr-only">Current release architecture: {release.architecture}</p>
    </div>
  );
}
