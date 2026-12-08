import { useState } from "react";
import { ArrowUpRight, Pause, Play } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { AtmosMark } from "@/components/AtmosMark";

export function ComingSoonPage() {
  const [motionActive, setMotionActive] = useState(true);
  const reduceMotion = useReducedMotion();
  const animateMotion = motionActive && !reduceMotion;

  return (
    <main className="launch-screen">
      <header className="launch-header">
        <a className="launch-brand" href="/" aria-label="Atmos">
          <AtmosMark className="launch-brand-mark" />
          <span>ATMOS</span>
        </a>
        <div className="launch-header-meta">
          <span className="launch-meta-index">A5 / 01</span>
          <span className="launch-divider" />
          <span className="launch-status"><i /> COMING SOON</span>
        </div>
      </header>

      <section className="launch-main" aria-labelledby="launch-title">
        <div className="launch-copy">
          <motion.p
            className="launch-eyebrow"
            initial={reduceMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          >
            A NEW DESKTOP EXPERIENCE BY A5MOS STUDIO
          </motion.p>

          <motion.h1
            id="launch-title"
            initial={reduceMotion ? false : { opacity: 0, y: 22 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.72, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
          >
            Your desktop.<br />
            A different <em>state</em><br />
            of mind.
          </motion.h1>

          <motion.p
            className="launch-description"
            initial={reduceMotion ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.62, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
          >
            Atmos brings music, motion and personal expression into one considered space. A new way to experience Windows is taking shape.
          </motion.p>

          <motion.div
            className="launch-actions"
            initial={reduceMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.3, ease: [0.22, 1, 0.36, 1] }}
          >
            <button
              type="button"
              className="launch-motion-toggle"
              onClick={() => setMotionActive((value) => !value)}
              aria-pressed={animateMotion}
              disabled={Boolean(reduceMotion)}
            >
              {motionActive ? <Pause size={13} /> : <Play size={13} />}
              {animateMotion ? "Pause motion" : "Play motion"}
            </button>
            <span className="launch-action-note">{reduceMotion ? "Reduced motion is enabled." : "A small preview of the Atmos language."}</span>
          </motion.div>

          <div className="launch-facts">
            <div><span>01</span><b>MUSIC</b></div>
            <div><span>02</span><b>MOTION</b></div>
            <div><span>03</span><b>PERSONALITY</b></div>
          </div>
        </div>

        <motion.div
          className="launch-art"
          initial={reduceMotion ? false : { opacity: 0, scale: 0.96, x: 16 }}
          animate={{ opacity: 1, scale: 1, x: 0 }}
          transition={{ duration: 0.9, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="launch-art-index"><span>ATMOS / VISUAL STUDY</span><span>FIG. 001</span></div>
          <div className={`launch-instrument ${animateMotion ? "is-moving" : ""}`}>
            <div className="launch-instrument-ring launch-ring-outer">
              <span className="launch-ring-marker" />
            </div>
            <div className="launch-instrument-ring launch-ring-middle" />
            <div className="launch-instrument-ring launch-ring-inner" />
            <div className="launch-disc">
              <div className="launch-disc-cut launch-cut-one" />
              <div className="launch-disc-cut launch-cut-two" />
              <div className="launch-disc-core">
                <AtmosMark className="launch-disc-mark" />
              </div>
            </div>
            <div className="launch-disc-axis" />
            <span className="launch-coordinate launch-coordinate-top">40° 42′ 46.0″ N</span>
            <span className="launch-coordinate launch-coordinate-bottom">73° 59′  W</span>
            <span className="launch-art-caption">SOUND / SPACE / SELF</span>
          </div>
          <div className="launch-art-foot"><span>DESIGNED TO MOVE WITH YOU</span><ArrowUpRight size={14} /></div>
        </motion.div>
      </section>

      <footer className="launch-footer">
        <span className="launch-footer-studio"><AtmosMark /> A5MOS STUDIO</span>
        <span className="launch-footer-center">BUILT FOR WINDOWS</span>
        <span className="launch-footer-year">© 2026</span>
      </footer>
    </main>
  );
}
