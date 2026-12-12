import { ArrowDownRight, ArrowRight, AudioLines, Download, Sparkles } from "lucide-react";
import { useEffect, useRef } from "react";
import { motion, useReducedMotion, useScroll, useSpring, useTransform } from "motion/react";
import { AtmosMark } from "@/components/AtmosMark";
import { InstagramSignalSection } from "@/components/InstagramSignalSection";
import { STUDIO_NAME, type PublishedReleaseInfo } from "@/config/release";

export type WebsiteRoute =
  | "home" | "features" | "gallery" | "peach" | "manage" | "welcome"
  | "download" | "changelog" | "docs" | "privacy" | "terms" | "refunds" | "contact";

interface HomePageProps {
  release: PublishedReleaseInfo;
  onNavigate: (route: WebsiteRoute) => void;
}

const ease = [0.22, 1, 0.36, 1] as const;

export function HomePage({ release, onNavigate }: HomePageProps) {
  const pageRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLElement>(null);
  const manifestoRef = useRef<HTMLElement>(null);
  const experienceRef = useRef<HTMLElement>(null);
  const peachRef = useRef<HTMLElement>(null);
  const finalRef = useRef<HTMLElement>(null);
  const reduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: pageRef, offset: ["start start", "end end"] });
  const { scrollYProgress: heroProgress } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });
  const { scrollYProgress: manifestoProgress } = useScroll({
    target: manifestoRef,
    offset: ["start start", "end start"],
  });
  const { scrollYProgress: experienceProgress } = useScroll({
    target: experienceRef,
    offset: ["start start", "end start"],
  });
  const { scrollYProgress: peachProgress } = useScroll({
    target: peachRef,
    offset: ["start start", "end start"],
  });
  const { scrollYProgress: finalProgress } = useScroll({
    target: finalRef,
    offset: ["start start", "end start"],
  });
  const smoothProgress = useSpring(scrollYProgress, { stiffness: 120, damping: 28, restDelta: 0.001 });
  const heroMotion = useSpring(heroProgress, { stiffness: 90, damping: 26, restDelta: 0.001 });
  const peachMotion = useSpring(peachProgress, { stiffness: 80, damping: 24, restDelta: 0.001 });
  const manifestoMotion = useSpring(manifestoProgress, { stiffness: 85, damping: 25, restDelta: 0.001 });
  const experienceMotion = useSpring(experienceProgress, { stiffness: 85, damping: 25, restDelta: 0.001 });
  const finalMotion = useSpring(finalProgress, { stiffness: 85, damping: 25, restDelta: 0.001 });
  const heroVisualY = useTransform(heroMotion, [0, 1], [0, -72]);
  const heroOpacity = useTransform(heroMotion, [0, 0.82, 1], [1, 1, 0.78]);
  const heroScale = useTransform(heroMotion, [0, 1], [1, 0.975]);
  const manifestoOpacity = useTransform(manifestoMotion, [0, 0.84, 1], [1, 1, 0.78]);
  const manifestoScale = useTransform(manifestoMotion, [0, 1], [1, 0.978]);
  const experienceOpacity = useTransform(experienceMotion, [0, 0.84, 1], [1, 1, 0.78]);
  const experienceScale = useTransform(experienceMotion, [0, 1], [1, 0.978]);
  const peachVisualY = useTransform(peachMotion, [0, 1], [38, -38]);
  const peachOpacity = useTransform(peachMotion, [0, 0.84, 1], [1, 1, 0.8]);
  const peachScale = useTransform(peachMotion, [0, 1], [1, 0.98]);
  const finalOpacity = useTransform(finalMotion, [0, 0.84, 1], [1, 1, 0.86]);
  const finalScale = useTransform(finalMotion, [0, 1], [1, 0.985]);

  useEffect(() => {
    const chapters = pageRef.current?.querySelectorAll<HTMLElement>(".home-chapter");
    if (!chapters?.length || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        chapters.forEach((chapter) => {
          chapter.classList.toggle("is-active", chapter === entry.target);
        });
      }
    }, { threshold: 0.34 });

    chapters.forEach((chapter) => observer.observe(chapter));
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={pageRef} className="atmos-editorial home-v3">
      <motion.div className="home-scroll-progress" style={{ scaleX: reduceMotion ? 0 : smoothProgress }} aria-hidden="true" />
      <motion.section ref={heroRef} style={reduceMotion ? undefined : { opacity: heroOpacity, scale: heroScale }} className="home-hero home-chapter" data-home-chapter="01">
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
              initial={{ y: 0, rotate: -2 }}
              whileHover={reduceMotion ? undefined : { y: -5, rotate: -1 }}
              transition={{ type: "spring", stiffness: 220, damping: 24 }}
            >
              <span className="home-card-overline"><AudioLines size={12} /> AUDIO REACTIVE</span>
              <strong>Feel the<br /><em>frequency.</em></strong>
              <span className="home-wave"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></span>
            </motion.div>

            <motion.div
              className="home-float-card home-float-b"
              initial={{ y: 0 }}
              whileHover={reduceMotion ? undefined : { y: 5 }}
              transition={{ type: "spring", stiffness: 220, damping: 24 }}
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
      </motion.section>

      <motion.section ref={manifestoRef} style={reduceMotion ? undefined : { opacity: manifestoOpacity, scale: manifestoScale }} className="home-manifesto home-chapter" data-home-chapter="02">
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
        <div className="home-marquee home-marquee-inline" aria-label="Atmos capabilities">
          <div className="home-marquee-track">
            <span>LIVE WALLPAPERS</span><i>✳</i><span>VISUAL AUDIO</span><i>✳</i><span>LYRICS</span><i>✳</i><span>DESKTOP WIDGETS</span><i>✳</i><span>PERSONAL THEMES</span><i>✳</i>
            <span>LIVE WALLPAPERS</span><i>✳</i><span>VISUAL AUDIO</span><i>✳</i><span>LYRICS</span><i>✳</i><span>DESKTOP WIDGETS</span><i>✳</i><span>PERSONAL THEMES</span><i>✳</i>
          </div>
        </div>
      </motion.section>

      <motion.section ref={experienceRef} style={reduceMotion ? undefined : { opacity: experienceOpacity, scale: experienceScale }} className="home-experiences home-chapter" data-home-chapter="03">
        <div className="home-section-label"><span>02 / THE EXPERIENCE</span><span>FOUR WAYS TO MAKE IT YOURS</span></div>
        <div className="home-experience-grid">
          <button className="home-experience-card home-experience-large" data-motion-reveal onClick={() => onNavigate("gallery")}>
            <img src="/screenshots/atmosphere.png" alt="Atmos living desktop environments" loading="lazy" />
            <span className="home-image-shade" />
            <span className="home-experience-number">01 / ENVIRONMENTS</span>
            <span className="home-experience-title">A world that<br /><em>moves with you.</em></span>
            <span className="home-experience-arrow"><ArrowDownRight size={18} /></span>
          </button>
          <button className="home-experience-card" data-motion-reveal onClick={() => onNavigate("gallery")}>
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
          <button className="home-experience-card home-experience-wide" data-motion-reveal onClick={() => onNavigate("gallery")}>
            <img src="/screenshots/lyrics.png" alt="Atmos synchronized lyrics interface" loading="lazy" />
            <span className="home-image-shade" />
            <span className="home-experience-number">04 / LISTENING</span>
            <span className="home-experience-title">Let every track<br /><em>leave a trace.</em></span>
            <span className="home-experience-arrow"><ArrowDownRight size={18} /></span>
          </button>
        </div>
      </motion.section>

      <InstagramSignalSection />

      <motion.section ref={peachRef} style={reduceMotion ? undefined : { opacity: peachOpacity, scale: peachScale }} className="home-peach home-chapter" data-home-chapter="05">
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
      </motion.section>

      <motion.section ref={finalRef} style={reduceMotion ? undefined : { opacity: finalOpacity, scale: finalScale }} className="home-final-cta home-chapter" data-home-chapter="06">
        <motion.div className="home-final-mark" initial={{ opacity: 0, scale: 0.88 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true, amount: 0.6 }} transition={{ duration: 0.65, ease }}><AtmosMark /></motion.div>
        <p>YOUR WINDOWS. YOUR WORLD.</p>
        <h2>Find your<br /><em>atmosphere.</em></h2>
        <motion.div className="home-final-actions" initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.6 }} transition={{ duration: 0.7, delay: 0.12, ease }}>
          <button className="home-button-primary" onClick={() => onNavigate("download")}><Download size={15} /> Download Atmos <ArrowDownRight size={15} /></button>
          <button className="home-button-quiet" onClick={() => onNavigate("features")}>Explore all features <ArrowRight size={15} /></button>
        </motion.div>
        <div className="home-final-foot"><span>DESIGNED FOR WINDOWS</span><span>{STUDIO_NAME}</span><span>© 2026</span></div>
      </motion.section>

      <p className="sr-only">Current release architecture: {release.architecture}</p>
    </div>
  );
}
