import type { AudioFeatures } from "@/types/contracts";

type AudioFeatureListener = (features: AudioFeatures | null) => void;

const listeners = new Set<AudioFeatureListener>();
let latestAudioFeatures: AudioFeatures | null = null;
let smoothedAudio: AudioFeatures | null = null;
let lastSmoothMs = 0;
let bandGains = { bass: 1.0, mid: 1.0, high: 1.0 };

export function setPulseBandGains(gains: {
  bassGain?: number;
  midGain?: number;
  highGain?: number;
}): void {
  bandGains = {
    bass: gains.bassGain ?? bandGains.bass,
    mid: gains.midGain ?? bandGains.mid,
    high: gains.highGain ?? bandGains.high,
  };
}

/**
 * Publishes processed Rust WASAPI/FFT audio features directly to active
 * rendering subscribers without forcing React state reconciliation every frame.
 */
export function publishAudioFeatures(features: AudioFeatures | null): void {
  latestAudioFeatures = features;
  if (!features) {
    smoothedAudio = null;
  }
  for (const listener of listeners) {
    listener(features);
  }
}

export function clearAudioFeatures(): void {
  publishAudioFeatures(null);
}

export function getLatestAudioFeatures(): AudioFeatures | null {
  if (!latestAudioFeatures) return null;
  const now = typeof performance !== "undefined" ? performance.now() : 0;
  const dt = lastSmoothMs > 0 ? Math.min(0.05, Math.max(0.001, (now - lastSmoothMs) / 1000)) : 0.016;
  lastSmoothMs = now;
  const alpha = 1 - Math.exp(-dt * 28);
  if (!smoothedAudio) {
    smoothedAudio = { ...latestAudioFeatures };
    return smoothedAudio;
  }
  smoothedAudio.rms += (latestAudioFeatures.rms - smoothedAudio.rms) * alpha;
  smoothedAudio.peak += (latestAudioFeatures.peak - smoothedAudio.peak) * alpha;
  smoothedAudio.bass += (Math.min(1, latestAudioFeatures.bass * bandGains.bass) - smoothedAudio.bass) * alpha;
  smoothedAudio.mid += (Math.min(1, latestAudioFeatures.mid * bandGains.mid) - smoothedAudio.mid) * alpha;
  smoothedAudio.high += (Math.min(1, latestAudioFeatures.high * bandGains.high) - smoothedAudio.high) * alpha;
  smoothedAudio.waveform = latestAudioFeatures.waveform;
  smoothedAudio.timestampMs = latestAudioFeatures.timestampMs;
  return smoothedAudio;
}

export function subscribeAudioFeatures(listener: AudioFeatureListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
