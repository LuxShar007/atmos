import { ArrowUpRight, Instagram, Sparkles } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import "./InstagramSignalSection.css";

const INSTAGRAM_PROFILE = "https://www.instagram.com/a5mosstudio/";
const FEATURED_POST = "https://www.instagram.com/p/DfXekYuJMFd/";

export function InstagramSignalSection() {
  const reduceMotion = useReducedMotion();

  return (
    <section
      className="home-signal home-chapter"
      data-home-chapter="04"
      aria-labelledby="home-signal-title"
    >
      <div className="home-signal-shell">
        <div className="home-signal-meta">
          <span>04 / STUDIO SIGNAL</span>
          <span>AN OPEN WINDOW INTO A5MOS STUDIO</span>
        </div>

        <div className="home-signal-layout">
          <div className="home-signal-copy">
            <motion.p
              className="home-signal-kicker"
              initial={reduceMotion ? false : { opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.55 }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            >
              <Sparkles size={13} /> A5MOS / VISUAL CULTURE
            </motion.p>
            <motion.h2
              id="home-signal-title"
              initial={reduceMotion ? false : { opacity: 0, y: 24, filter: "blur(8px)" }}
              whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              viewport={{ once: true, amount: 0.45 }}
              transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
            >
              Ideas in<br />constant <em>motion.</em>
            </motion.h2>
            <p className="home-signal-description">
              A look inside the studio: experiments, visual notes and the small
              details behind the worlds we make. Follow the work as it takes shape.
            </p>

            <div className="home-signal-actions">
              <a href={INSTAGRAM_PROFILE} target="_blank" rel="noreferrer">
                <Instagram size={16} /> <span>@a5mosstudio</span> <ArrowUpRight size={15} />
              </a>
              <a className="home-signal-post-link" href={FEATURED_POST} target="_blank" rel="noreferrer">
                Explore the featured post <ArrowUpRight size={15} />
              </a>
            </div>

            <div className="home-signal-index">
              <span>DESIGN</span><i /> <span>MOTION</span><i /> <span>ATMOSPHERE</span>
            </div>
          </div>

          <motion.div
            className="home-signal-art"
            initial={reduceMotion ? false : { opacity: 0, y: 32, rotate: 1.5, scale: 0.97 }}
            whileInView={{ opacity: 1, y: 0, rotate: 0, scale: 1 }}
            viewport={{ once: true, amount: 0.28 }}
            transition={{ duration: 0.95, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="home-signal-art-grid" aria-hidden="true" />
            <motion.div
              className="home-signal-orbit"
              aria-hidden="true"
              animate={reduceMotion ? undefined : { rotate: 360 }}
              transition={{ duration: 42, repeat: Infinity, ease: "linear" }}
            >
              <svg viewBox="0 0 420 420" role="presentation">
                <defs>
                  <path id="a5mos-signal-circle" d="M210,210 m-166,0 a166,166 0 1,1 332,0 a166,166 0 1,1 -332,0" />
                </defs>
                <circle cx="210" cy="210" r="166" />
                <text>
                  <textPath href="#a5mos-signal-circle">
                    A5MOS STUDIO · VISUAL CULTURE · ATMOS IN MOTION ·
                  </textPath>
                </text>
              </svg>
            </motion.div>

            <motion.div
              className="home-signal-orb"
              aria-hidden="true"
              animate={reduceMotion ? undefined : { y: [0, -12, 0], rotate: [0, 4, 0], scale: [1, 1.025, 1] }}
              transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
            />
            <div className="home-signal-art-copy">
              <span>ATMOS / FIELD NOTES — 001</span>
              <strong>Make<br /><em>something</em><br />move.</strong>
              <div className="home-signal-art-foot">
                <span>AN EXPERIMENT IN EXPRESSION</span>
                <span>SCROLL / EXPLORE ↘</span>
              </div>
            </div>
            <div className="home-signal-dot home-signal-dot-a" aria-hidden="true" />
            <div className="home-signal-dot home-signal-dot-b" aria-hidden="true" />
            <div className="home-signal-card">
              <span>FROM THE STUDIO</span>
              <a href={FEATURED_POST} target="_blank" rel="noreferrer">
                Open the featured post <ArrowUpRight size={15} />
              </a>
            </div>
          </motion.div>
        </div>

        <div className="home-signal-bottom">
          <span>A5MOS STUDIO / INSTAGRAM</span>
          <span>THE WORK IS ALWAYS IN PROGRESS ↗</span>
        </div>
      </div>
    </section>
  );
}
