import type { LyricsMotionPreset } from "@/types/contracts";

export interface LyricsMotionDescriptor {
  id: LyricsMotionPreset;
  label: string;
}

export const LYRICS_MOTION_PRESETS: ReadonlyArray<LyricsMotionDescriptor> = [
  { id: "fluid-focus", label: "Fluid Focus" },
  { id: "karaoke-glide", label: "Karaoke Glide" },
  { id: "spring-wave", label: "Spring Wave" },
  { id: "pulse-kinetic", label: "Pulse Kinetic" },
  { id: "cinematic-3d", label: "Cinematic 3D" },
  { id: "typewriter-reveal", label: "Typewriter" },
  { id: "spotlight-stage", label: "Spotlight" },
  { id: "ambient-drift", label: "Ambient Drift" },
  { id: "paper-comic", label: "Paper Comic" },
  { id: "star-nodes", label: "Star Nodes" },
  { id: "cloud-drift", label: "Cloud Drift" },
  { id: "wind-sweep", label: "Wind Sweep" },
  { id: "orbit-drift", label: "Orbit Drift" },
  { id: "gravity-bounce", label: "Gravity Bounce" },
  { id: "spiral-vortex", label: "Spiral Vortex" },
  { id: "scatter-magnet", label: "Scatter Magnet" },
  { id: "neon-echo", label: "Neon Echo" },
  { id: "prism-split", label: "Prism Split" },
  { id: "wave-ribbon", label: "Wave Ribbon" },
  { id: "ink-bloom", label: "Ink Bloom" },
  { id: "lens-fisheye", label: "Fisheye Lens" },
];
