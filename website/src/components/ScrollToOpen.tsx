import { useRef } from "react";
import { motion, useReducedMotion, useScroll, useSpring, useTransform } from "motion/react";
import { ArrowUpRight } from "lucide-react";

interface ScrollToOpenProps {
  onOpen: () => void;
}

export function ScrollToOpen({ onOpen }: ScrollToOpenProps) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const reduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start start", "end end"],
  });
  const progress = useSpring(scrollYProgress, {
    stiffness: 95,
    damping: 25,
    mass: 0.32,
    restDelta: 0.001,
  });
  const fill = useTransform(progress, [0.08, 0.78], [0, 1]);
  const scale = useTransform(progress, [0, 0.84, 1], [0.66, 0.94, 1]);
  const radius = useTransform(progress, [0, 0.84, 1], [26, 18, 0]);
  const contentOpacity = useTransform(progress, [0.22, 0.46, 0.8], [0.35, 0.8, 1]);

  return (
    <section ref={sectionRef} className="scroll-open" aria-labelledby="scroll-open-title">
      <div className="scroll-open-pin">
        <div className="scroll-open-content">
          <p className="scroll-open-eyebrow">THE NEXT LAYER IS YOURS</p>
          <motion.h2 id="scroll-open-title" style={reduceMotion ? {} : { opacity: contentOpacity }}>
            Ready to make<br /><em>room for Atmos?</em>
          </motion.h2>
          <p className="scroll-open-copy">Bring a little more life to the space you come back to every day.</p>
          <motion.div className="scroll-open-window" style={reduceMotion ? {} : { scale, borderRadius: radius }}>
            <img src="/screenshots/home.png" alt="Atmos desktop application preview" loading="lazy" />
            <div className="scroll-open-window-overlay">
              <span>ATMOS / FOR WINDOWS</span>
              <strong>Your desktop.<br />A different feeling.</strong>
              <button type="button" onClick={onOpen}>Explore Atmos <ArrowUpRight size={16} /></button>
            </div>
          </motion.div>
          <div className="scroll-open-progress" aria-label="Scroll progress toward the Atmos preview">
            <div className="scroll-open-track"><motion.span style={reduceMotion ? { scaleX: 1 } : { scaleX: fill }} /></div>
            <span>KEEP SCROLLING TO DISCOVER <b>↓</b></span>
          </div>
        </div>
      </div>
    </section>
  );
}
