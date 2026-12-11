import type { SceneDescriptor, SceneId } from "@/types/contracts";

export const SCENE_CATALOG: ReadonlyArray<SceneDescriptor> = [
  {
    id: "drift",
    name: "Drift",
    subtitle: "Suspended atmospheric particles",
    description:
      "Slow-moving depth-layered particles drifting across a quiet obsidian field with subtle violet luminance.",
    palette: ["#08070D", "#6D4AFF", "#D5C7FF"],
    supportsAudioReactivity: true,
    defaultIntensity: 0.78,
  },
  {
    id: "aurora",
    name: "Aurora",
    subtitle: "Flowing harmonic waves",
    description:
      "Layered atmospheric ribbons undulating softly across near-black graphite with restrained spectral warmth.",
    palette: ["#061018", "#22B8A5", "#B7F3E5"],
    supportsAudioReactivity: true,
    defaultIntensity: 0.85,
  },
  {
    id: "still",
    name: "Still",
    subtitle: "Minimal ambient horizon",
    description:
      "An unhurried, low-luminance ambient gradient breathing gently to soften your workspace without distraction.",
    palette: ["#080B12", "#506A86", "#A9C6D8"],
    supportsAudioReactivity: false,
    defaultIntensity: 0.5,
  },
  {
    id: "pulse",
    name: "Pulse",
    subtitle: "WASAPI audio-reactive field",
    description:
      "Rests quietly until Pulse audio analysis is enabled, then expands concentric harmonics and waveform energy from live output.",
    palette: ["#10070F", "#E34D9A", "#F6B7D7"],
    supportsAudioReactivity: true,
    defaultIntensity: 0.92,
  },
  {
    id: "notorious",
    name: "Notorious",
    subtitle: "Liquid chrome distortion",
    description:
      "A near-black liquid-metal field with slowly morphing optical contours, iridescent silver-violet highlights and restrained crimson refraction.",
    palette: ["#07070C", "#A89ABF", "#E39AB8"],
    supportsAudioReactivity: true,
    defaultIntensity: 0.82,
  },
  {
    id: "focus",
    name: "Focus",
    subtitle: "Distraction-free studio calm",
    description:
      "Deep charcoal vignette with barely perceptible atmospheric glow tailored for coding, writing, and reading.",
    palette: ["#08090B", "#555B66", "#D6D9DF"],
    supportsAudioReactivity: false,
    defaultIntensity: 0.35,
  },
];

export function getSceneDescriptor(id: SceneId): SceneDescriptor {
  return SCENE_CATALOG.find((scene) => scene.id === id) ?? SCENE_CATALOG[0]!;
}
