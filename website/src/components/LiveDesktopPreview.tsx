import { useState, type CSSProperties } from "react";
import { AnimatePresence, motion } from "motion/react";

const SCENES = [
  {
    id: "atmosphere",
    name: "Atmosphere",
    index: "01",
    description: "Set the mood before the day begins.",
    image: "/screenshots/atmosphere.png",
    alt: "Atmos atmosphere interface",
  },
  {
    id: "pulse",
    name: "Pulse",
    index: "02",
    description: "Let sound shape the space around you.",
    image: "/screenshots/pulse.png",
    alt: "Atmos Pulse audio visualiser",
  },
  {
    id: "companion",
    name: "Companion",
    index: "03",
    description: "Keep the little things close at hand.",
    image: "/screenshots/companion.png",
    alt: "Atmos translucent companion orb",
  },
] as const;

const ACCENTS = [
  { id: "violet", name: "Violet", value: "#a994e8" },
  { id: "peach", name: "Peach", value: "#e4a88f" },
  { id: "ice", name: "Ice", value: "#a8c8db" },
] as const;

type SceneId = (typeof SCENES)[number]["id"];
type AccentId = (typeof ACCENTS)[number]["id"];
type WidgetId = "clock" | "now-playing" | "focus";

export function LiveDesktopPreview() {
  const [sceneId, setSceneId] = useState<SceneId>("atmosphere");
  const [accentId, setAccentId] = useState<AccentId>("violet");
  const [widgets, setWidgets] = useState<WidgetId[]>(["clock", "now-playing"]);
  const scene = SCENES.find((item) => item.id === sceneId) ?? SCENES[0];
  const accent = ACCENTS.find((item) => item.id === accentId) ?? ACCENTS[0];

  const toggleWidget = (id: WidgetId) => {
    setWidgets((current) => current.includes(id)
      ? current.filter((item) => item !== id)
      : [...current, id]);
  };

  return (
    <section className="live-studio" aria-labelledby="live-studio-title">
      <div className="live-studio-inner">
        <header className="live-studio-heading">
          <div>
            <p className="live-studio-eyebrow">A LITTLE ROOM TO EXPERIMENT</p>
            <h2 id="live-studio-title">Change the feeling.<br /><em>Keep what matters.</em></h2>
          </div>
          <p className="live-studio-intro">
            Every desktop says something about the person behind it. Shape this small preview
            until it feels a little more like yours.
          </p>
        </header>

        <div className="live-studio-display" style={{ "--studio-accent": accent.value } as CSSProperties}>
          <div className="live-studio-display-top">
            <span><i /> ATMOS / PERSONAL ENVIRONMENT</span>
            <span>LIVE CONCEPT PREVIEW</span>
          </div>
          <div className="live-studio-screen">
            <AnimatePresence mode="wait">
              <motion.img
                key={scene.id}
                src={scene.image}
                alt={scene.alt}
                initial={{ opacity: 0, scale: 1.025 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 1.01 }}
                transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              />
            </AnimatePresence>
            <div className="live-studio-screen-wash" aria-hidden="true" />
            <div className="live-studio-screen-title">
              <span>YOUR DESKTOP / 0{SCENES.findIndex((item) => item.id === scene.id) + 1}</span>
              <strong>{scene.name}</strong>
              <p>{scene.description}</p>
            </div>

            {widgets.includes("clock") && (
              <motion.div className="live-studio-float live-studio-clock" layout>
                <small>LOCAL TIME</small><strong>09:41</strong><span>MONDAY · NOVEMBER 24</span>
              </motion.div>
            )}
            {widgets.includes("now-playing") && (
              <motion.div className="live-studio-float live-studio-playing" layout>
                <span className="live-playing-art" />
                <span><small>NOW PLAYING</small><strong>In your own world</strong></span>
                <i aria-hidden="true"><b /><b /><b /><b /></i>
              </motion.div>
            )}
            {widgets.includes("focus") && (
              <motion.div className="live-studio-float live-studio-focus" layout>
                <small>FOCUS</small><strong>25:00</strong><span>ONE THING AT A TIME</span>
              </motion.div>
            )}
          </div>
          <div className="live-studio-display-foot">
            <span>{scene.description}</span>
            <span>ATMOS FOR WINDOWS <b>↗</b></span>
          </div>
        </div>

        <div className="live-studio-controls">
          <div className="live-studio-control-block live-scene-block">
            <div className="live-control-label"><span>01</span> FIND YOUR SCENE</div>
            <div className="live-scene-options" role="group" aria-label="Choose a desktop scene">
              {SCENES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={sceneId === item.id ? "live-scene-option is-selected" : "live-scene-option"}
                  onClick={() => setSceneId(item.id)}
                  aria-pressed={sceneId === item.id}
                >
                  <span className="live-scene-option-index">{item.index}</span>
                  <span>{item.name}</span>
                  <i aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>

          <div className="live-studio-control-block">
            <div className="live-control-label"><span>02</span> CHOOSE AN ACCENT</div>
            <div className="live-accent-options" role="group" aria-label="Choose an accent colour">
              {ACCENTS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={accentId === item.id ? "live-accent-option is-selected" : "live-accent-option"}
                  onClick={() => setAccentId(item.id)}
                  aria-label={item.name}
                  aria-pressed={accentId === item.id}
                  title={item.name}
                >
                  <span style={{ backgroundColor: item.value }} />
                </button>
              ))}
            </div>
          </div>

          <div className="live-studio-control-block live-widget-block">
            <div className="live-control-label"><span>03</span> KEEP CLOSE</div>
            <div className="live-widget-options">
              {([
                ["clock", "Clock"],
                ["now-playing", "Music"],
                ["focus", "Focus"],
              ] as Array<[WidgetId, string]>).map(([id, label]) => {
                const selected = widgets.includes(id);
                return (
                  <button
                    key={id}
                    type="button"
                    className={selected ? "live-widget-option is-selected" : "live-widget-option"}
                    onClick={() => toggleWidget(id)}
                    aria-pressed={selected}
                  >
                    <span aria-hidden="true">{selected ? "−" : "+"}</span>{label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        <p className="live-studio-note">A playful preview of the Atmos experience. These controls do not change your Windows settings.</p>
      </div>
    </section>
  );
}
