import type { SceneDescriptor, SceneId } from "@/types/contracts";

export const SCENE_CATALOG: ReadonlyArray<SceneDescriptor> = [
  {
    id: "drift",
    name: "Drift",
    subtitle: "Suspended atmospheric particles",
    description:
      "Slow-moving depth-layered particles drifting across a quiet obsidian field with a restrained rose luminance.",
    palette: ["#09090B", "#D88CA8", "#F2D4DC"],
    supportsAudioReactivity: true,
    defaultIntensity: 0.78,
  },
  {
    id: "aurora",
    name: "Aurora",
    subtitle: "Flowing harmonic waves",
    description:
      "Layered atmospheric ribbons undulating softly across near-black graphite with restrained peach and rose warmth.",
    palette: ["#080A10", "#B88796", "#F1C4B8"],
    supportsAudioReactivity: true,
    defaultIntensity: 0.85,
  },
  {
    id: "still",
    name: "Still",
    subtitle: "Minimal ambient horizon",
    description:
      "An unhurried, low-luminance ambient gradient breathing gently to soften your workspace without distraction.",
    palette: ["#09090B", "#262027", "#9D7A84"],
    supportsAudioReactivity: false,
    defaultIntensity: 0.5,
  },
  {
    id: "pulse",
    name: "Pulse",
    subtitle: "WASAPI audio-reactive field",
    description:
      "Rests quietly until Pulse audio analysis is enabled, then expands concentric harmonics and waveform energy from live output.",
    palette: ["#09090B", "#DA789D", "#FFE0E3"],
    supportsAudioReactivity: true,
    defaultIntensity: 0.92,
  },
  {
    id: "notorious",
    name: "Notorious",
    subtitle: "Liquid chrome distortion",
    description:
      "A near-black liquid-metal field with slowly morphing optical contours, luminous porcelain-white highlights and graphite refraction.",
    palette: ["#050407", "#F5F3F0", "#68656B"],
    supportsAudioReactivity: true,
    defaultIntensity: 0.82,
  },
  {
    id: "focus",
    name: "Focus",
    subtitle: "Distraction-free studio calm",
    description:
      "Deep charcoal vignette with barely perceptible atmospheric glow tailored for coding, writing, and reading.",
    palette: ["#09090B", "#1A1A24", "#A56E82"],
    supportsAudioReactivity: false,
    defaultIntensity: 0.35,
  },
];

export function getSceneDescriptor(id: SceneId): SceneDescriptor {
  return SCENE_CATALOG.find((scene) => scene.id === id) ?? SCENE_CATALOG[0]!;
}
