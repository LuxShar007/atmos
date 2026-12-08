import { useState } from "react";
import { ArrowUpRight, AudioLines, Sparkles } from "lucide-react";
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "motion/react";
import { AtmosMark } from "@/components/AtmosMark";

export function ComingSoonPage() {
  const [signalAwake, setSignalAwake] = useState(false);
  const reduceMotion = useReducedMotion();
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const springX = useSpring(pointerX, { stiffness: 85, damping: 22, mass: 0.7 });
  const springY = useSpring(pointerY, { stiffness: 85, damping: 22, mass: 0.7 });
  const orbRotate = useTransform(springX, [-32, 32], [-7, 7]);

  const handlePointerMove = (event: React.PointerEvent<HTMLElement>) => {
    if (reduceMotion || event.pointerType === "touch") return;
    const bounds = event.currentTarget.getBoundingClientRect();
    pointerX.set((event.clientX - bounds.left - bounds.width / 2) * 0.035);
    pointerY.set((event.clientY - bounds.top - bounds.height / 2) * 0.035);
  };

  const resetPointer = () => {
    pointerX.set(0);
    pointerY.set(0);
  };

  return (
    <main
      className={`coming-soon-page ${signalAwake ? "is-awake" : ""}`}
      onPointerMove={handlePointerMove}
      onPointerLeave={resetPointer}
    >
      <div className="coming-soon-grain" aria-hidden="true" />
      <div className="coming-soon-grid" aria-hidden="true" />
      <div className="coming-soon-glow coming-soon-glow-one" aria-hidden="true" />
      <div className="coming-soon-glow coming-soon-glow-two" aria-hidden="true" />

      <header className="coming-soon-header">
        <a className="coming-soon-brand" href="/" aria-label="Atmos home">
          <AtmosMark className="coming-soon-mark" />
          <span>ATMOS</span>
        </a>
        <div className="coming-soon-status"><i /> COMING SOON</div>
      </header>

      <div className="coming-soon-body">
        <section className="coming-soon-copy">
          <motion.div
            className="coming-soon-kicker"
            initial={reduceMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          >
            <span className="coming-soon-kicker-line" />
            A NEW DESKTOP EXPERIENCE
          </motion.div>

          <motion.h1
            initial={reduceMotion ? false : { opacity: 0, y: 28, filter: "blur(8px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            transition={{ duration: 0.95, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
          >
            A new<br />
            <em>atmosphere</em><br />
            is taking shape.
          </motion.h1>

          <motion.p
            className="coming-soon-description"
            initial={reduceMotion ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.75, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
          >
            Something different is coming to your desktop. A more expressive space for music, motion and everything in between.
          </motion.p>

          <motion.div
            className="coming-soon-actions"
            initial={reduceMotion ? false : { opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.3, ease: [0.22, 1, 0.36, 1] }}
          >
            <button
              type="button"
              className="coming-soon-button"
              onClick={() => setSignalAwake((value) => !value)}
              aria-pressed={signalAwake}
            >
              <Sparkles size={15} />
              {signalAwake ? "Signal received" : "Wake the signal"}
              <ArrowUpRight size={15} />
            </button>
            <span className="coming-soon-button-note">
              {signalAwake ? "You're tuned in. Stay close." : "A little preview of what's to come."}
            </span>
          </motion.div>

          <motion.div
            className="coming-soon-footnote"
            initial={reduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.8, delay: 0.48 }}
          >
            <span>BUILT FOR WINDOWS</span>
            <span className="coming-soon-footnote-dot">✳</span>
            <span>MADE TO FEEL LIKE YOURS</span>
          </motion.div>
        </section>

        <motion.section
          className="coming-soon-visual"
          aria-label="Atmos animated visual"
          initial={reduceMotion ? false : { opacity: 0, scale: 0.92, y: 24 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 1.15, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
        >
          <motion.div
            className="coming-soon-orbit-system"
            style={reduceMotion ? undefined : { x: springX, y: springY, rotate: orbRotate }}
          >
            <motion.div
              className="coming-soon-orbit coming-soon-orbit-a"
              animate={reduceMotion ? undefined : { rotate: 360 }}
              transition={{ duration: 38, repeat: Infinity, ease: "linear" }}
            />
            <motion.div
              className="coming-soon-orbit coming-soon-orbit-b"
              animate={reduceMotion ? undefined : { rotate: -360 }}
              transition={{ duration: 52, repeat: Infinity, ease: "linear" }}
            />
            <motion.div
              className="coming-soon-orbit coming-soon-orbit-c"
              animate={reduceMotion ? undefined : { rotate: 360 }}
              transition={{ duration: 68, repeat: Infinity, ease: "linear" }}
            />
            <motion.div
              className="coming-soon-orb"
              animate={reduceMotion ? undefined : { y: [0, -11, 0], scale: signalAwake ? [1, 1.045, 1] : [1, 1.018, 1] }}
              transition={{ duration: signalAwake ? 3.5 : 7.5, repeat: Infinity, ease: "easeInOut" }}
            >
              <div className="coming-soon-orb-shine" />
              <div className="coming-soon-orb-inner" />
              <div className="coming-soon-orb-word">A</div>
            </motion.div>
            <motion.div
              className="coming-soon-orbit-spark"
              animate={reduceMotion ? undefined : { rotate: -360 }}
              transition={{ duration: 25, repeat: Infinity, ease: "linear" }}
            />
          </motion.div>

          <motion.div
            className="coming-soon-float-card coming-soon-audio-card"
            animate={reduceMotion ? undefined : { y: [0, -8, 0], rotate: [-2, -1, -2] }}
            transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
          >
            <div className="coming-soon-card-top"><span><AudioLines size={12} /> ATMOS / AUDIO</span><i /></div>
            <div className="coming-soon-card-title">Feel the frequency.</div>
            <div className="coming-soon-wave" aria-hidden="true">
              {Array.from({ length: 18 }, (_, index) => <i key={index} style={{ animationDelay: `${index * -0.09}s` }} />)}
            </div>
          </motion.div>

          <motion.div
            className="coming-soon-float-card coming-soon-system-card"
            animate={reduceMotion ? undefined : { y: [0, 8, 0], rotate: [1, 2, 1] }}
            transition={{ duration: 9, repeat: Infinity, ease: "easeInOut", delay: 0.6 }}
          >
            <span className="coming-soon-system-dot" />
            <span><b>ATMOS SYSTEM</b><small>Something is in motion</small></span>
            <span className="coming-soon-system-index">01</span>
          </motion.div>

          <div className="coming-soon-visual-caption">
            <span>ATMOS / THE NEXT CHAPTER</span>
            <span>✳</span>
          </div>
        </motion.section>
      </div>

      <footer className="coming-soon-footer">
        <span className="coming-soon-footer-brand"><AtmosMark /> A5MOS STUDIO</span>
        <span>THE DESKTOP IS ABOUT TO FEEL DIFFERENT.</span>
        <span>© 2026</span>
      </footer>
    </main>
  );
}
