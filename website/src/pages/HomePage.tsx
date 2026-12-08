import { ArrowDownRight, ArrowRight, Download, Sparkles } from "lucide-react";
import { motion } from "motion/react";
import { AtmosMark } from "@/components/AtmosMark";
import { STUDIO_NAME, type PublishedReleaseInfo } from "@/config/release";

export type WebsiteRoute =
  | "home" | "features" | "gallery" | "peach" | "manage" | "welcome"
  | "download" | "changelog" | "docs" | "privacy" | "terms" | "refunds" | "contact";

interface HomePageProps {
  release: PublishedReleaseInfo;
  onNavigate: (route: WebsiteRoute) => void;
}

const ease = [0.22, 1, 0.36, 1] as const;

function Enter({ children, delay = 0, className = "" }: { children: React.ReactNode; delay?: number; className?: string }) {
  return <motion.div initial={{ opacity: 0, y: 34, filter: "blur(8px)" }} whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }} viewport={{ once: true, amount: 0.18 }} transition={{ duration: .85, delay, ease }} className={className}>{children}</motion.div>;
}

export function HomePage({ release, onNavigate }: HomePageProps) {
  return (
    <div className="atmos-editorial -mt-6 space-y-0 pb-0">
      <section className="atmos-cover relative isolate overflow-hidden">
        <div className="cover-orbit cover-orbit-one" aria-hidden="true" />
        <div className="cover-orbit cover-orbit-two" aria-hidden="true" />
        <div className="cover-topline">
          <span>Independent software studio</span>
          <span>Windows / 01—26</span>
        </div>
        <div className="cover-copy relative z-10">
          <motion.p initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .7 }} className="cover-kicker"><span /> A new way to experience your desktop</motion.p>
          <motion.h1 initial={{ opacity: 0, y: 34, filter: "blur(12px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} transition={{ duration: 1, ease }} className="cover-title">Your desktop.<br /><em>Reimagined.</em></motion.h1>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: .45, duration: .8 }} className="cover-bottom">
            <p>Atmos turns Windows into a living space for visuals, music and moments that feel unmistakably yours.</p>
            <button className="editorial-pill" onClick={() => onNavigate("features")}>Discover Atmos <ArrowDownRight size={17} /></button>
          </motion.div>
        </div>
        <motion.div initial={{ opacity: 0, y: 55, scale: .975 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 1.15, delay: .2, ease }} className="cover-product">
          <div className="cover-product-label"><span>01 / The Atmos interface</span><span>Made for Windows</span></div>
          <img src="/screenshots/home.png" alt="Atmos application interface on Windows" fetchPriority="high" />
          <div className="cover-product-foot"><span>More than a desktop utility.</span><span>Scroll to explore ↓</span></div>\n          <div className="product-float product-float-a"><span className="float-pulse"/><span>LIVE VISUALS</span><strong>144<span>Hz</span></strong></div>\n          <div className="product-float product-float-b"><span>NOW PLAYING</span><strong>IN YOUR ELEMENT.</strong><i>ATMOS / AUDIO REACTIVE</i></div>
        </motion.div>
        <div className="cover-index" aria-hidden="true">A5 / STUDIO</div>\n        <div className="hero-signal" aria-hidden="true"><span>ATMOSPHERE ENGINE</span><i/><span>LIVE / PERSONAL / YOURS</span></div>
      </section>

      <section className="editorial-intro">
        <div className="editorial-meta"><span>01 — The idea</span><span>Atmos / A5mos Studio</span></div>
        <Enter><h2>Technology should<br />feel <i>personal.</i></h2></Enter>
        <div className="intro-bottom">
          <p>We believe the space you spend your time in should feel like your own. Atmos brings together considered visuals, expressive motion and music-aware experiences in one cohesive Windows environment.</p>
          <span className="intro-stamp"><AtmosMark /> A different<br />kind of desktop.</span>
        </div>
      </section>

      <section className="violet-interlude">
        <div className="violet-interlude-top"><span>02 — The experience</span><span>Designed to move with you</span></div>
        <Enter><p className="interlude-word">A T M O S</p></Enter>
        <div className="interlude-bottom"><p>A little less ordinary.<br />A lot more <strong>you.</strong></p><span>VISUALS / MUSIC / AMBIENCE</span></div>
        <div className="interlude-sun" aria-hidden="true"><div /><div /><div /><div /><div /><div /><div /><div /></div>
      </section>

      <section className="editorial-showcase">
        <div className="editorial-meta"><span>03 — Inside Atmos</span><span>A selected few moments</span></div>
        <Enter><h2>Made to be<br /><i>experienced.</i></h2></Enter>
        <Enter className="showcase-feature">
          <div className="showcase-image"><img src="/screenshots/atmosphere.png" alt="Atmos immersive atmosphere and wallpaper experience" loading="lazy" /></div>
          <div className="showcase-caption"><span>01 / Living environments</span><p>Give your desktop a sense of place.</p></div>
        </Enter>
        <Enter className="showcase-feature showcase-feature-reverse">
          <div className="showcase-image"><img src="/screenshots/lyrics.png" alt="Atmos music and synced lyrics experience" loading="lazy" /></div>
          <div className="showcase-caption"><span>02 / Music in motion</span><p>Let what you listen to shape what you see.</p></div>
        </Enter>
        <div className="showcase-endline"><span>Not every detail needs to be shown.</span><button onClick={() => onNavigate("gallery")}>Explore selected views <ArrowRight size={15} /></button></div>
      </section>

      <section className="studio-statement">
        <div className="editorial-meta"><span>04 — Our point of view</span><span>Built with intention</span></div>
        <Enter><h2>Less noise.<br /><i>More feeling.</i></h2></Enter>
        <div className="statement-bottom"><p>Atmos is being shaped around the details: the transitions, the atmosphere, the way everything comes together. A desktop experience that feels designed—not assembled.</p><span>AN A5MOS STUDIO PRODUCT</span></div>
      </section>

      <section className="peach-editorial">
        <div className="peach-orb" aria-hidden="true" /><div className="peach-glass-sphere" aria-hidden="true"><span/><span/><span/></div>
        <div className="editorial-meta"><span>05 — A little extra</span><span>Atmos Peach</span></div>
        <Enter><p className="peach-overline"><Sparkles size={14} /> THE ELEVATED EDITION</p><h2>For those who<br />want <i>more.</i></h2></Enter>
        <div className="peach-bottom"><p>Meet Atmos Peach: a deeper expression of the Atmos experience, with more room to personalise and make it your own.</p><button className="editorial-pill editorial-pill-dark" onClick={() => onNavigate("peach")}>Discover Peach <ArrowRight size={16} /></button></div>
      </section>

      <section className="editorial-outro">
        <div className="outro-mark"><AtmosMark /></div>
        <p className="outro-kicker">A new atmosphere is taking shape.</p>
        <h2>Make it<br /><i>yours.</i></h2>
        <button className="editorial-pill" onClick={() => onNavigate("download")}><Download size={15} /> Explore Atmos <ArrowRight size={15} /></button>
        <div className="outro-foot"><span>Designed for Windows</span><span>{STUDIO_NAME}</span><span>© 2026</span></div>
      </section>
      <p className="sr-only">Current release architecture: {release.architecture}</p>
    </div>
  );
}
