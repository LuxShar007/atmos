import { useRef, useState } from "react";
import { motion, useReducedMotion, useScroll, useSpring, useTransform, type MotionValue } from "motion/react";

const ACCENTS = [
  { id: "violet", name: "Violet", value: "#a994e8" },
  { id: "peach", name: "Peach", value: "#e4a88f" },
  { id: "ice", name: "Ice", value: "#a8c8db" },
] as const;

type AccentId = (typeof ACCENTS)[number]["id"];
type WidgetId = "clock" | "music" | "focus";


interface ScrollRevealTextProps {
  text: string;
  progress: MotionValue<number>;
  start: number;
  reduceMotion: boolean | null;
}

function RevealCharacter({ character, progress, start }: { character: string; progress: MotionValue<number>; start: number }) {
  const opacity = useTransform(progress, [start, start + 0.085], [0, 1]);
  const y = useTransform(progress, [start, start + 0.085], [18, 0]);
  const scaleY = useTransform(progress, [start, start + 0.085], [1.24, 1]);
  return <motion.span className="live-story-letter" style={{ opacity, y, scaleY }}>{character === " " ? "\u00a0" : character}</motion.span>;
}

function ScrollRevealText({ text, progress, start, reduceMotion }: ScrollRevealTextProps) {
  const characters = Array.from(text);
  return <>{characters.map((character, index) => reduceMotion
    ? <span key={index}>{character === " " ? "\u00a0" : character}</span>
    : <RevealCharacter key={index} character={character} progress={progress} start={start + (index / Math.max(1, characters.length - 1)) * 0.14} />)}</>;
}

const CARDS = [
  { id: "atmosphere", label: "01 / ENVIRONMENT", title: "Set the atmosphere.", image: "/screenshots/atmosphere.png", alt: "Atmos environment controls" },
  { id: "pulse", label: "02 / SOUND", title: "See what you hear.", image: "/screenshots/pulse.png", alt: "Atmos audio visualiser" },
  { id: "companion", label: "03 / PRESENCE", title: "Keep what matters close.", image: "/screenshots/companion.png", alt: "Atmos companion orb" },
] as const;

export function LiveDesktopPreview() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const reduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start start", "end end"],
  });
  const progress = useSpring(scrollYProgress, {
    stiffness: 90,
    damping: 28,
    mass: 0.35,
    restDelta: 0.001,
  });

  const [accentId, setAccentId] = useState<AccentId>("violet");
  const [widgets, setWidgets] = useState<WidgetId[]>(["clock", "music"]);
  const accent = ACCENTS.find((item) => item.id === accentId) ?? ACCENTS[0];

  const cardOneX = useTransform(progress, [0, 0.5, 1], ["26%", "-1%", "-41%"]);
  const cardOneY = useTransform(progress, [0, 0.5, 1], [30, 0, -28]);
  const cardOneRotateY = useTransform(progress, [0, 0.5, 1], [-34, 0, 34]);
  const cardOneRotateZ = useTransform(progress, [0, 0.5, 1], [8, 0, -10]);
  const cardOneScale = useTransform(progress, [0, 0.5, 1], [0.77, 1, 0.78]);
  const cardOneOpacity = useTransform(progress, [0, 0.22, 0.72, 1], [0.45, 1, 1, 0.38]);

  const cardTwoX = useTransform(progress, [0, 0.5, 1], ["62%", "29%", "0%"]);
  const cardTwoY = useTransform(progress, [0, 0.5, 1], [10, 16, 0]);
  const cardTwoRotateY = useTransform(progress, [0, 0.5, 1], [-45, -24, 0]);
  const cardTwoRotateZ = useTransform(progress, [0, 0.5, 1], [12, 8, 0]);
  const cardTwoScale = useTransform(progress, [0, 0.5, 1], [0.65, 0.84, 1]);
  const cardTwoOpacity = useTransform(progress, [0, 0.28, 0.65, 1], [0.2, 0.54, 0.9, 1]);

  const cardThreeX = useTransform(progress, [0, 0.5, 1], ["-62%", "-30%", "32%"]);
  const cardThreeY = useTransform(progress, [0, 0.5, 1], [36, 26, -14]);
  const cardThreeRotateY = useTransform(progress, [0, 0.5, 1], [46, 28, -30]);
  const cardThreeRotateZ = useTransform(progress, [0, 0.5, 1], [-13, -8, 10]);
  const cardThreeScale = useTransform(progress, [0, 0.5, 1], [0.64, 0.82, 0.84]);
  const cardThreeOpacity = useTransform(progress, [0, 0.2, 0.68, 1], [0.2, 0.48, 0.72, 0.9]);

  const firstTextOpacity = useTransform(progress, [0, 0.18, 0.3, 0.4], [1, 1, 0, 0]);
  const secondTextOpacity = useTransform(progress, [0.27, 0.39, 0.61, 0.73], [0, 1, 1, 0]);
  const thirdTextOpacity = useTransform(progress, [0.6, 0.72, 0.92, 1], [0, 1, 1, 1]);
  const firstTextY = useTransform(progress, [0, 0.3], [0, -24]);
  const secondTextY = useTransform(progress, [0.3, 0.42, 0.7], [24, 0, -20]);
  const thirdTextY = useTransform(progress, [0.65, 0.78, 1], [24, 0, -4]);
  const rulerScale = useTransform(progress, [0, 1], [0, 1]);

  const toggleWidget = (id: WidgetId) => {
    setWidgets((current) => current.includes(id)
      ? current.filter((item) => item !== id)
      : [...current, id]);
  };

  return (
    <section ref={sectionRef} className="live-studio" aria-label="Atmos cinematic product story">
      <div className="live-studio-pin">
        <div className="live-studio-inner">
          <div className="live-studio-heading">
            <div>
              <p className="live-studio-eyebrow">A DESKTOP THAT MOVES WITH YOU</p>
              <h2>One space.<br /><em>Many atmospheres.</em></h2>
            </div>
            <p className="live-studio-intro">Keep scrolling. Watch the environment shift from the world around you, to the music within it, to the details you keep close.</p>
          </div>

          <div className="live-studio-stage">
            <div className="live-studio-card-deck" style={{ perspective: 1450 }}>
              <motion.figure className="live-studio-scene-card live-card-atmosphere" style={reduceMotion ? undefined : { x: cardOneX, y: cardOneY, rotateY: cardOneRotateY, rotateZ: cardOneRotateZ, scale: cardOneScale, opacity: cardOneOpacity }}>
                <img src={CARDS[0].image} alt={CARDS[0].alt} />
                <figcaption>{CARDS[0].label}</figcaption>
              </motion.figure>
              <motion.figure className="live-studio-scene-card live-card-pulse" style={reduceMotion ? undefined : { x: cardTwoX, y: cardTwoY, rotateY: cardTwoRotateY, rotateZ: cardTwoRotateZ, scale: cardTwoScale, opacity: cardTwoOpacity }}>
                <img src={CARDS[1].image} alt={CARDS[1].alt} />
                <figcaption>{CARDS[1].label}</figcaption>
              </motion.figure>
              <motion.figure className="live-studio-scene-card live-card-companion" style={reduceMotion ? undefined : { x: cardThreeX, y: cardThreeY, rotateY: cardThreeRotateY, rotateZ: cardThreeRotateZ, scale: cardThreeScale, opacity: cardThreeOpacity }}>
                <img src={CARDS[2].image} alt={CARDS[2].alt} />
                <figcaption>{CARDS[2].label}</figcaption>
              </motion.figure>
              <motion.div className="live-studio-live-widgets" style={reduceMotion ? undefined : { x: cardOneX, y: cardOneY, rotateY: cardOneRotateY, rotateZ: cardOneRotateZ, scale: cardOneScale, opacity: cardOneOpacity }} aria-hidden="true">
                {widgets.includes("clock") && <span className="live-studio-widget-chip live-clock-chip">09:41 <small>MON</small></span>}
                {widgets.includes("music") && <span className="live-studio-widget-chip live-music-chip"><i /> MUSIC / IN MOTION</span>}
                {widgets.includes("focus") && <span className="live-studio-widget-chip live-focus-chip">FOCUS <b>25:00</b></span>}
              </motion.div>
              <div className="live-studio-card-glow" style={{ background: `radial-gradient(ellipse, ${accent.value}38, transparent 70%)` }} />
            </div>

            <div className="live-studio-story-copy">
              <motion.div className="live-story-line" style={reduceMotion ? undefined : { opacity: firstTextOpacity, y: firstTextY }}>
                <span>01 / ENVIRONMENT</span><strong><ScrollRevealText text="Set the" progress={progress} start={0.03} reduceMotion={reduceMotion} /><br /><em><ScrollRevealText text="atmosphere." progress={progress} start={0.08} reduceMotion={reduceMotion} /></em></strong><p>Find the world you want to return to.</p>
              </motion.div>
              <motion.div className="live-story-line" style={reduceMotion ? undefined : { opacity: secondTextOpacity, y: secondTextY }}>
                <span>02 / SOUND</span><strong><ScrollRevealText text="See what" progress={progress} start={0.37} reduceMotion={reduceMotion} /><br /><em><ScrollRevealText text="you hear." progress={progress} start={0.42} reduceMotion={reduceMotion} /></em></strong><p>Let music find a visual language.</p>
              </motion.div>
              <motion.div className="live-story-line" style={reduceMotion ? undefined : { opacity: thirdTextOpacity, y: thirdTextY }}>
                <span>03 / PRESENCE</span><strong><ScrollRevealText text="Keep what" progress={progress} start={0.70} reduceMotion={reduceMotion} /><br /><em><ScrollRevealText text="matters close." progress={progress} start={0.75} reduceMotion={reduceMotion} /></em></strong><p>Small details. A space that feels like yours.</p>
              </motion.div>
            </div>
          </div>

          <div className="live-studio-bottom">
            <div className="live-studio-story-progress" aria-hidden="true">
              <motion.span style={reduceMotion ? { scaleX: 1 } : { scaleX: rulerScale }} />
            </div>
            <div className="live-studio-personalise">
              <div className="live-personalise-group">
                <span>ACCENT</span>
                <div className="live-accent-options" role="group" aria-label="Preview accent colour">
                  {ACCENTS.map((item) => (
                    <button key={item.id} type="button" className={accentId === item.id ? "live-accent-option is-selected" : "live-accent-option"} onClick={() => setAccentId(item.id)} aria-label={item.name} aria-pressed={accentId === item.id}>
                      <i style={{ backgroundColor: item.value }} />
                    </button>
                  ))}
                </div>
              </div>
              <div className="live-personalise-group">
                <span>WIDGETS</span>
                <div className="live-widget-options">
                  {([
                    ["clock", "Clock"],
                    ["music", "Music"],
                    ["focus", "Focus"],
                  ] as Array<[WidgetId, string]>).map(([id, label]) => {
                    const selected = widgets.includes(id);
                    return <button key={id} type="button" className={selected ? "live-widget-option is-selected" : "live-widget-option"} onClick={() => toggleWidget(id)} aria-pressed={selected}>{selected ? "−" : "+"} {label}</button>;
                  })}
                </div>
              </div>
              <span className="live-studio-hint">SCROLL TO EXPLORE</span>
            </div>
          </div>
        </div>
      </div>
      <span className="sr-only">Three Atmos scenes move through a scroll-controlled perspective sequence.</span>
    </section>
  );
}
