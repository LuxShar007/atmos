import { motion } from "motion/react";
import { Activity, AudioLines, Layers3, Palette, Sparkles, ArrowDownRight } from "lucide-react";

const chapters = [
  {
    number: "01",
    label: "SCENE ENGINE",
    icon: Sparkles,
    title: "A desktop with a pulse.",
    intro: "Living environments, built to feel alive.",
    body: "Move between Drift, Aurora, Still, Pulse and Focus. Real-time scenes are rendered through a WebGL2 shader pipeline with a Canvas 2D fallback, plus quality profiles from Power Saver to High Performance and refresh-rate targets up to 144+ Hz.",
    image: "/screenshots/atmosphere.png",
    imageAlt: "Atmos real-time desktop environment",
    metric: "05 / SCENES"
  },
  {
    number: "02",
    label: "PULSE AUDIO",
    icon: AudioLines,
    title: "Let sound take shape.",
    intro: "Your music becomes part of the atmosphere.",
    body: "Opt-in Windows WASAPI analysis separates Bass, Mid and High frequency bands locally. Album artwork can tint live scenes, while Beat Orbit adds a responsive edge-light accent that moves with the track.",
    image: "/screenshots/pulse.png",
    imageAlt: "Atmos audio visualizer",
    metric: "BASS / MID / HIGH"
  },
  {
    number: "03",
    label: "LISTENING LAYER",
    icon: Activity,
    title: "Every line, in time.",
    intro: "A closer connection to what you are listening to.",
    body: "Track compatible Windows media sessions across Spotify, browsers, VLC and other players. Pair local .lrc files with optional LRCLIB lookup, timing calibration and 21 motion presets.",
    image: "/screenshots/lyrics.png",
    imageAlt: "Atmos synchronized lyrics interface",
    metric: "21 / MOTION PRESETS"
  },
  {
    number: "04",
    label: "DESKTOP STAGE",
    icon: Layers3,
    title: "A little more presence.",
    intro: "Useful details, placed exactly where they belong.",
    body: "Bring together the floating Atmos Orb, playback progress, Mini Dot mode and eight configurable widgets—from Ambient Clock and Focus Timer to Now Playing, Waveform and Lyrics.",
    image: "/screenshots/widgets.png",
    imageAlt: "Atmos desktop widgets",
    metric: "08 / WIDGETS"
  },
  {
    number: "05",
    label: "PERSONAL LAYER",
    icon: Palette,
    title: "Make the details yours.",
    intro: "A visual language with room to be your own.",
    body: "Create and validate .atmos.json themes, configure global Windows hotkeys and choose the performance profile that suits your setup. Preferences and theme data remain stored locally.",
    image: "/screenshots/studio.png",
    imageAlt: "Atmos theme studio interface",
    metric: "LOCAL / BY DESIGN"
  }
];

export function FeaturesPage() {
  return (
    <div className="features-v3">
      <header className="features-v3-hero">
        <div className="features-v3-topline">
          <span>THE ATMOS EXPERIENCE</span>
          <span>CAPABILITIES / 01—05</span>
        </div>
        <p className="features-v3-kicker"><i /> A PERSONAL LAYER FOR WINDOWS</p>
        <h1>Not just a<br />wallpaper.<br /><em>A whole atmosphere.</em></h1>
        <div className="features-v3-intro">
          <p>Visuals, music and the small details around your desktop—working together as one expressive experience.</p>
          <div className="features-v3-hero-note"><span>BUILT AROUND YOU</span><b>01 — 05</b></div>
        </div>
        <div className="features-v3-hero-art">
          <img src="/screenshots/home.png" alt="Atmos application overview" fetchPriority="high" />
          <span className="features-v3-art-label">ATMOS / CONTROL ROOM</span>
          <span className="features-v3-art-index">A5—01</span>
        </div>
      </header>

      <div className="features-v3-list">
        {chapters.map((chapter, index) => {
          const Icon = chapter.icon;
          return (
            <motion.article
              key={chapter.number}
              className={`features-v3-row ${index % 2 ? "features-v3-row-reverse" : ""}`}
              initial={{ opacity: 0, y: 34 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.18 }}
              transition={{ duration: 0.72, delay: 0.04, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="features-v3-row-meta">
                <span>{chapter.number} <i>/</i> {chapter.label}</span>
                <Icon size={19} strokeWidth={1.35} />
              </div>
              <div className="features-v3-row-image">
                <img src={chapter.image} alt={chapter.imageAlt} loading="lazy" />
                <span>{chapter.metric}</span>
              </div>
              <div className="features-v3-row-copy">
                <p>{chapter.intro}</p>
                <h2>{chapter.title}</h2>
                <div>{chapter.body}</div>
                <span className="features-v3-row-index">0{index + 1} — ATMOS SYSTEMS</span>
              </div>
              <div className="features-v3-row-end"><ArrowDownRight size={19} /></div>
            </motion.article>
          );
        })}
      </div>

      <footer className="features-v3-foot">
        <span>BUILT FOR WINDOWS</span>
        <span>DESIGNED TO FEEL LIKE YOURS ✳</span>
      </footer>
    </div>
  );
}
