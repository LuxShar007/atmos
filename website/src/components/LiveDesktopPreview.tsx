import { useState } from "react";

const SCENES = [
  {
    id: "atmosphere",
    number: "01",
    name: "Atmosphere",
    detail: "Ambient colour",
    image: "/screenshots/atmosphere.png",
    alt: "Atmos atmosphere scene controls",
  },
  {
    id: "pulse",
    number: "02",
    name: "Pulse",
    detail: "Sound-led visuals",
    image: "/screenshots/pulse.png",
    alt: "Atmos Pulse audio visualiser",
  },
  {
    id: "still",
    number: "03",
    name: "Still",
    detail: "A calmer workspace",
    image: "/screenshots/home.png",
    alt: "Atmos desktop home screen",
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

const WIDGETS: Array<{ id: WidgetId; label: string; detail: string }> = [
  { id: "clock", label: "Clock", detail: "A little sense of time" },
  { id: "now-playing", label: "Now playing", detail: "Keep music close" },
  { id: "focus", label: "Focus timer", detail: "Space for deep work" },
];

export function LiveDesktopPreview() {
  const [sceneId, setSceneId] = useState<SceneId>("atmosphere");
  const [accentId, setAccentId] = useState<AccentId>("violet");
  const [visibleWidgets, setVisibleWidgets] = useState<WidgetId[]>(["clock", "now-playing"]);

  const scene = SCENES.find((item) => item.id === sceneId) ?? SCENES[0];
  const accent = ACCENTS.find((item) => item.id === accentId) ?? ACCENTS[0];

  const toggleWidget = (widgetId: WidgetId) => {
    setVisibleWidgets((current) =>
      current.includes(widgetId)
        ? current.filter((item) => item !== widgetId)
        : [...current, widgetId],
    );
  };

  return (
    <section className="live-studio" aria-labelledby="live-studio-title">
      <div className="live-studio-inner">
        <header className="live-studio-heading">
          <div>
            <p className="live-studio-eyebrow">THE ATMOS DESKTOP</p>
            <h2 id="live-studio-title">A space that feels <em>like yours.</em></h2>
          </div>
          <p className="live-studio-intro">
            A small look at the details you can make your own. Choose a scene, find an accent,
            and keep only the things you want close.
          </p>
        </header>

        <div className="live-studio-layout">
          <div className="live-studio-preview-wrap">
            <div className="live-studio-preview" style={{ borderColor: accent.value + "55" }}>
              <div className="live-preview-topbar">
                <span><i style={{ backgroundColor: accent.value }} /> ATMOS / DESKTOP</span>
                <span>INTERACTIVE PREVIEW</span>
              </div>
              <div className="live-preview-screen">
                <img key={scene.image} src={scene.image} alt={scene.alt} loading="lazy" />
                <div
                  className="live-preview-colour"
                  style={{
                    background: `radial-gradient(ellipse at 50% 45%, ${accent.value}45, transparent 68%)`,
                  }}
                  aria-hidden="true"
                />
                <div className="live-preview-scene-label">
                  <span>YOUR CURRENT SCENE</span>
                  <strong>{scene.name}</strong>
                </div>

                {visibleWidgets.includes("clock") && (
                  <div className="live-preview-widget live-preview-clock">
                    <span>YOUR TIME</span>
                    <strong>09:41</strong>
                    <small>MAKE SPACE FOR TODAY</small>
                  </div>
                )}
                {visibleWidgets.includes("now-playing") && (
                  <div className="live-preview-widget live-preview-playing">
                    <span className="live-preview-playing-art" style={{ background: accent.value }} />
                    <span><b>NOW PLAYING</b><small>Music, in its own space.</small></span>
                    <span className="live-preview-bars" aria-hidden="true"><i /><i /><i /><i /></span>
                  </div>
                )}
                {visibleWidgets.includes("focus") && (
                  <div className="live-preview-widget live-preview-focus">
                    <span>FOCUS SESSION</span>
                    <strong>25:00</strong>
                    <small>ONE THING AT A TIME</small>
                  </div>
                )}
              </div>
              <div className="live-preview-caption">
                <span>{scene.detail}</span>
                <span>PERSONALISE THE EVERYDAY</span>
              </div>
            </div>
            <p className="live-studio-note">
              This is a website preview. Your choices here do not change your Windows desktop.
            </p>
          </div>

          <aside className="live-studio-controls" aria-label="Preview customisation">
            <div className="live-control-group">
              <div className="live-control-heading">
                <span>01</span>
                <h3>Choose a scene</h3>
              </div>
              <div className="live-scene-options">
                {SCENES.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={sceneId === item.id ? "live-scene-option is-selected" : "live-scene-option"}
                    onClick={() => setSceneId(item.id)}
                    aria-pressed={sceneId === item.id}
                  >
                    <span className="live-scene-index">{item.number}</span>
                    <span className="live-scene-copy"><strong>{item.name}</strong><small>{item.detail}</small></span>
                    <span className="live-scene-indicator" aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>

            <div className="live-control-group">
              <div className="live-control-heading">
                <span>02</span>
                <h3>Set the tone</h3>
              </div>
              <div className="live-accent-options" role="group" aria-label="Accent colour">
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
                    <small>{item.name}</small>
                  </button>
                ))}
              </div>
            </div>

            <div className="live-control-group">
              <div className="live-control-heading">
                <span>03</span>
                <h3>Keep close</h3>
              </div>
              <div className="live-widget-options">
                {WIDGETS.map((item) => {
                  const active = visibleWidgets.includes(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={active ? "live-widget-option is-selected" : "live-widget-option"}
                      onClick={() => toggleWidget(item.id)}
                      aria-pressed={active}
                    >
                      <span className="live-widget-check" aria-hidden="true">{active ? "✓" : "+"}</span>
                      <span><strong>{item.label}</strong><small>{item.detail}</small></span>
                    </button>
                  );
                })}
              </div>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}
