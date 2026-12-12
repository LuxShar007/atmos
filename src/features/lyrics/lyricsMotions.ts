import type { LyricsMotionPreset } from "@/types/contracts";

export interface LyricsMotionDescriptor {
  id: LyricsMotionPreset;
  label: string;
  tier?: "2.0" | "classic" | "peach";
}

export const LYRICS_MOTION_PRESETS: ReadonlyArray<LyricsMotionDescriptor> = [
  // Dual Lyrics Motion Experiences
  { id: "kinetic-typography", label: "Experience A · Kinetic Typography", tier: "2.0" },
  { id: "reference-b-experience", label: "Experience B · Apple-Style Lyrics", tier: "2.0" },
  // Motion Engine 2.0 Flagship Modes
  { id: "pulse-kinetic", label: "Kinetic Pulse", tier: "2.0" },
  { id: "fluid-focus", label: "Atmos Flow", tier: "2.0" },
  { id: "depth-focus", label: "Depth & Focus", tier: "2.0" },
  { id: "liquid-motion", label: "Liquid Motion", tier: "2.0" },
  { id: "ambient-drift", label: "Ambient Lyrics", tier: "2.0" },
  { id: "cinematic-3d", label: "Cinematic Lyrics", tier: "2.0" },
  { id: "minimal-lyrics", label: "Minimal Lyrics", tier: "2.0" },
  // Classic Motion Presets
  { id: "karaoke-glide", label: "Karaoke Glide", tier: "classic" },
  { id: "spring-wave", label: "Spring Wave", tier: "classic" },
  { id: "typewriter-reveal", label: "Typewriter", tier: "classic" },
  { id: "spotlight-stage", label: "Spotlight", tier: "classic" },
  { id: "paper-comic", label: "Paper Comic", tier: "classic" },
  { id: "star-nodes", label: "Star Nodes", tier: "peach" },
  { id: "cloud-drift", label: "Cloud Drift", tier: "classic" },
  { id: "wind-sweep", label: "Wind Sweep", tier: "classic" },
  { id: "orbit-drift", label: "Orbit Drift", tier: "classic" },
  { id: "gravity-bounce", label: "Gravity Bounce", tier: "classic" },
  { id: "spiral-vortex", label: "Spiral Vortex", tier: "classic" },
  { id: "scatter-magnet", label: "Scatter Magnet", tier: "classic" },
  { id: "neon-echo", label: "Neon Echo", tier: "classic" },
  { id: "prism-split", label: "Prism Split", tier: "classic" },
  { id: "wave-ribbon", label: "Wave Ribbon", tier: "classic" },
  { id: "ink-bloom", label: "Ink Bloom", tier: "classic" },
  { id: "lens-fisheye", label: "Fisheye Lens", tier: "peach" },
];
