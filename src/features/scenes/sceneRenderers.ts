import { hexToRgbTuple } from "@/lib/themeValidator";
import type { AudioFeatures, SceneId } from "@/types/contracts";

export interface RenderSceneFrameParams {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  timeSec: number;
  sceneId: SceneId;
  intensity: number;
  reducedMotion: boolean;
  accentHex: string;
  highlightHex: string;
  paletteOverride: string[] | null;
  audioFeatures: AudioFeatures | null;
  pulseActive: boolean;
  particles: DriftParticle[];
}

export interface DriftParticle {
  x: number;
  y: number;
  radius: number;
  speedX: number;
  speedY: number;
  alpha: number;
  depth: number;
  phase: number;
}

export function createParticles(count: number): DriftParticle[] {
  const result: DriftParticle[] = [];
  for (let i = 0; i < count; i += 1) {
    // Deterministic seeded-like spread so particles feel organic without jumps
    const seed = (i * 9301 + 49297) % 233280;
    const randA = seed / 233280;
    const randB = ((i * 7919 + 12347) % 233280) / 233280;
    const randC = ((i * 3571 + 8879) % 233280) / 233280;
    const depth = 0.35 + randC * 0.65;
    result.push({
      x: randA,
      y: randB,
      radius: 1.2 + depth * 3.1,
      speedX: (randA - 0.5) * 0.014 * depth,
      speedY: -0.006 - randB * 0.012 * depth,
      alpha: 0.14 + depth * 0.42,
      depth,
      phase: randC * Math.PI * 2,
    });
  }
  return result;
}

function resolvePaletteRgb(
  accentHex: string,
  highlightHex: string,
  paletteOverride: string[] | null,
): { primary: [number, number, number]; secondary: [number, number, number] } {
  const overridePrimary = paletteOverride?.[0] ? hexToRgbTuple(paletteOverride[0]) : null;
  const overrideSecondary = paletteOverride?.[1] ? hexToRgbTuple(paletteOverride[1]) : null;
  const primary = overridePrimary ?? hexToRgbTuple(accentHex) ?? [124, 92, 255];
  const secondary = overrideSecondary ?? hexToRgbTuple(highlightHex) ?? [184, 169, 255];
  return { primary, secondary };
}

function rgba(rgb: [number, number, number], alpha: number): string {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${Math.max(0, Math.min(1, alpha))})`;
}

export function renderSceneFrame(params: RenderSceneFrameParams): void {
  const {
    ctx,
    width,
    height,
    timeSec,
    sceneId,
    intensity,
    reducedMotion,
    accentHex,
    highlightHex,
    paletteOverride,
    audioFeatures,
    pulseActive,
    particles,
  } = params;

  const { primary, secondary } = resolvePaletteRgb(accentHex, highlightHex, paletteOverride);
  const effectiveTime = reducedMotion ? 1.2 : timeSec;
  const clampedIntensity = Math.max(0.1, Math.min(1.5, intensity));

  // Real audio factors only when Pulse capture is actually active
  const audioBass = pulseActive && audioFeatures ? audioFeatures.bass : 0;
  const audioMid = pulseActive && audioFeatures ? audioFeatures.mid : 0;
  const audioHigh = pulseActive && audioFeatures ? audioFeatures.high : 0;
  const audioRms = pulseActive && audioFeatures ? audioFeatures.rms : 0;

  // Base near-black background
  ctx.fillStyle = "#09090B";
  ctx.fillRect(0, 0, width, height);

  switch (sceneId) {
    case "drift":
      renderDrift(
        ctx,
        width,
        height,
        effectiveTime,
        clampedIntensity,
        reducedMotion,
        primary,
        secondary,
        audioBass,
        audioHigh,
        particles,
      );
      break;
    case "aurora":
      renderAurora(
        ctx,
        width,
        height,
        effectiveTime,
        clampedIntensity,
        primary,
        secondary,
        audioMid,
        audioBass,
      );
      break;
    case "still":
      renderStill(ctx, width, height, effectiveTime, clampedIntensity, primary, secondary);
      break;
    case "pulse":
      renderPulse(
        ctx,
        width,
        height,
        effectiveTime,
        clampedIntensity,
        primary,
        secondary,
        pulseActive,
        audioFeatures,
        audioRms,
        audioBass,
        audioHigh,
        particles,
      );
      break;
    case "focus":
      renderFocus(ctx, width, height, effectiveTime, clampedIntensity, primary);
      break;
    case "notorious":
      renderNotorious(ctx, width, height, effectiveTime, clampedIntensity, audioBass, audioMid, reducedMotion, primary, secondary);
      break;
  }
}

function renderDrift(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeSec: number,
  intensity: number,
  reducedMotion: boolean,
  primary: [number, number, number],
  secondary: [number, number, number],
  audioBass: number,
  audioHigh: number,
  particles: DriftParticle[],
): void {
  const glowX = width * (0.52 + Math.sin(timeSec * 0.14) * 0.12);
  const glowY = height * (0.44 + Math.cos(timeSec * 0.11) * 0.1);
  const glowRadius = Math.max(width, height) * (0.55 + audioBass * 0.14);

  const radial = ctx.createRadialGradient(glowX, glowY, 0, glowX, glowY, glowRadius);
  radial.addColorStop(0, rgba(primary, (0.18 + audioBass * 0.12) * intensity));
  radial.addColorStop(0.5, rgba(secondary, 0.06 * intensity));
  radial.addColorStop(1, "rgba(9, 9, 11, 0)");
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, width, height);

  const motionStep = reducedMotion ? 0 : 0.016 * intensity * (1 + audioBass * 1.4);
  for (const p of particles) {
    if (!reducedMotion) {
      p.x = (p.x + p.speedX * motionStep + 1) % 1;
      p.y = (p.y + p.speedY * motionStep + 1) % 1;
    }

    const px = p.x * width + Math.sin(timeSec * 0.4 + p.phase) * 8 * p.depth;
    const py = p.y * height + Math.cos(timeSec * 0.3 + p.phase) * 6 * p.depth;
    const radius = p.radius * (0.85 + intensity * 0.35 + audioHigh * 0.9);
    const alpha = p.alpha * (0.65 + intensity * 0.35);

    const halo = ctx.createRadialGradient(px, py, 0, px, py, radius * 4.2);
    halo.addColorStop(0, rgba(secondary, alpha));
    halo.addColorStop(0.45, rgba(primary, alpha * 0.38));
    halo.addColorStop(1, "rgba(0, 0, 0, 0)");

    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(px, py, radius * 4.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function renderAurora(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeSec: number,
  intensity: number,
  primary: [number, number, number],
  secondary: [number, number, number],
  audioMid: number,
  audioBass: number,
): void {
  const ribbons = 4;
  for (let r = 0; r < ribbons; r += 1) {
    const ratio = r / (ribbons - 1);
    const baseY = height * (0.34 + ratio * 0.3);
    const amplitude = height * (0.06 + ratio * 0.035) * intensity * (1 + audioMid * 0.9);
    const freq = 0.0022 + r * 0.0007;
    const speed = 0.35 + r * 0.14;

    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let x = 0; x <= width; x += 24) {
      const wave =
        Math.sin(x * freq + timeSec * speed + r) * amplitude +
        Math.cos(x * freq * 1.7 - timeSec * speed * 0.7) * (amplitude * 0.45);
      ctx.lineTo(x, baseY + wave);
    }
    ctx.lineTo(width, height);
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, baseY - amplitude, 0, height);
    const color = r % 2 === 0 ? primary : secondary;
    grad.addColorStop(0, rgba(color, (0.14 + audioBass * 0.12) * intensity));
    grad.addColorStop(0.45, rgba(color, 0.05 * intensity));
    grad.addColorStop(1, "rgba(9, 9, 11, 0)");
    ctx.fillStyle = grad;
    ctx.fill();
  }
}

function renderStill(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeSec: number,
  intensity: number,
  primary: [number, number, number],
  secondary: [number, number, number],
): void {
  const breath = 0.5 + 0.5 * Math.sin(timeSec * 0.25);
  const cx = width * 0.5;
  const cy = height * 0.48;
  const radius = Math.max(width, height) * (0.48 + breath * 0.06);

  const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
  grad.addColorStop(0, rgba(primary, (0.14 + breath * 0.06) * intensity));
  grad.addColorStop(0.55, rgba(secondary, 0.05 * intensity));
  grad.addColorStop(1, "rgba(9, 9, 11, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle horizon hairline
  const horizonY = height * 0.62;
  const lineGrad = ctx.createLinearGradient(width * 0.15, horizonY, width * 0.85, horizonY);
  lineGrad.addColorStop(0, "rgba(255,255,255,0)");
  lineGrad.addColorStop(0.5, rgba(secondary, 0.18 * intensity));
  lineGrad.addColorStop(1, "rgba(255,255,255,0)");
  ctx.strokeStyle = lineGrad;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(width * 0.15, horizonY);
  ctx.lineTo(width * 0.85, horizonY);
  ctx.stroke();
}

function renderPulse(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeSec: number,
  intensity: number,
  primary: [number, number, number],
  secondary: [number, number, number],
  pulseActive: boolean,
  audioFeatures: AudioFeatures | null,
  audioRms: number,
  audioBass: number,
  audioHigh: number,
  particles: DriftParticle[],
): void {
  const cx = width * 0.5;
  const cy = height * 0.5;
  const minDim = Math.min(width, height);

  // When audio capture is off, render a quiet resting core (never fake beats).
  const liveEnergy = pulseActive ? audioRms : 0;
  const coreRadius = minDim * (0.16 + liveEnergy * 0.22 * intensity);

  const bgGlow = ctx.createRadialGradient(cx, cy, 0, cx, cy, minDim * 0.68);
  bgGlow.addColorStop(0, rgba(primary, (0.1 + audioBass * 0.34) * intensity));
  bgGlow.addColorStop(0.5, rgba(secondary, (0.04 + audioHigh * 0.16) * intensity));
  bgGlow.addColorStop(1, "rgba(9, 9, 11, 0)");
  ctx.fillStyle = bgGlow;
  ctx.fillRect(0, 0, width, height);

  // Concentric rings responding strictly to real band levels
  const ringRadii = [coreRadius, coreRadius * 1.45, coreRadius * 1.95];
  ringRadii.forEach((radius, idx) => {
    const bandAlpha = pulseActive
      ? (0.18 + (idx === 0 ? audioBass : idx === 1 ? audioRms : audioHigh) * 0.55) * intensity
      : 0.08 * intensity;
    ctx.strokeStyle = rgba(idx % 2 === 0 ? primary : secondary, bandAlpha);
    ctx.lineWidth = idx === 0 ? 1.6 : 1;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();
  });

  // Real waveform ribbon when Pulse audio is active
  if (pulseActive && audioFeatures && audioFeatures.waveform.length > 1) {
    const samples = audioFeatures.waveform;
    const span = width * 0.72;
    const startX = (width - span) / 2;
    const stepX = span / (samples.length - 1);

    ctx.beginPath();
    samples.forEach((sample, idx) => {
      const x = startX + idx * stepX;
      const y = cy + sample * minDim * 0.26 * intensity;
      if (idx === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    });
    ctx.strokeStyle = rgba(secondary, 0.72);
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Subtle ambient orbital particles driven by real energy when enabled
  const orbitalStep = pulseActive ? 0.02 * (0.4 + audioRms * 2.8) * intensity : 0.002;
  for (let i = 0; i < Math.min(28, particles.length); i += 1) {
    const p = particles[i]!;
    p.phase += orbitalStep * p.depth;
    const orbit = minDim * (0.24 + p.depth * 0.22 + audioBass * 0.08);
    const px = cx + Math.cos(p.phase + timeSec * 0.05) * orbit;
    const py = cy + Math.sin(p.phase + timeSec * 0.05) * orbit * 0.72;
    ctx.fillStyle = rgba(secondary, pulseActive ? 0.22 + audioHigh * 0.48 : 0.12);
    ctx.beginPath();
    ctx.arc(px, py, p.radius * (0.8 + audioHigh * 0.8), 0, Math.PI * 2);
    ctx.fill();
  }
}

function renderFocus(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeSec: number,
  intensity: number,
  primary: [number, number, number],
): void {
  const drift = Math.sin(timeSec * 0.12) * 0.03;
  const cx = width * (0.5 + drift);
  const cy = height * 0.42;
  const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(width, height) * 0.6);
  grad.addColorStop(0, rgba(primary, 0.09 * intensity));
  grad.addColorStop(0.5, "rgba(24, 24, 29, 0.16)");
  grad.addColorStop(1, "rgba(9, 9, 11, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
}

function renderNotorious(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeSec: number,
  intensity: number,
  audioBass: number,
  audioMid: number,
  reducedMotion: boolean,
  primary: [number, number, number],
  secondary: [number, number, number],
): void {
  const t = reducedMotion ? 0.8 : timeSec;
  const energy = 1 + audioBass * 0.16 + audioMid * 0.08;
  const scale = Math.min(width, height);
  const glow = ctx.createRadialGradient(width * 0.5, height * 0.48, 0, width * 0.5, height * 0.48, scale * 0.72);
  glow.addColorStop(0, rgba(primary, 0.12 * intensity));
  glow.addColorStop(0.48, rgba(secondary, 0.08 * intensity));
  glow.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Fine organic contour ribbons: intentionally low-count for the 2D fallback.
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  for (let i = 0; i < 18; i += 1) {
    const phase = i * 1.73;
    const x = width * (0.5 + Math.sin(phase * 0.71 + t * 0.09) * 0.47);
    const y = height * (0.5 + Math.cos(phase * 0.53 - t * 0.07) * 0.47);
    const radius = scale * (0.035 + (i % 5) * 0.018);
    const drift = reducedMotion ? 0 : Math.sin(t * 0.16 + phase) * scale * 0.012;
    ctx.beginPath();
    ctx.ellipse(x + drift, y, radius * (1.2 + audioMid * 0.12), radius * 0.62, phase, 0, Math.PI * 2);
    ctx.strokeStyle = i % 4 === 0
      ? rgba(secondary, 0.12 * intensity * energy)
      : rgba(primary, 0.075 * intensity * energy);
    ctx.lineWidth = 1 + (i % 3) * 0.45;
    ctx.shadowColor = rgba(secondary, 0.35);
    ctx.shadowBlur = 7;
    ctx.stroke();
  }
  ctx.restore();

  const rim = ctx.createRadialGradient(width * 0.5, height * 0.49, scale * 0.19, width * 0.5, height * 0.49, scale * 0.56);
  rim.addColorStop(0, "rgba(0, 0, 0, 0)");
  rim.addColorStop(0.72, rgba(primary, 0.06 * intensity));
  rim.addColorStop(0.82, rgba(secondary, 0.10 * intensity));
  rim.addColorStop(0.88, "rgba(0, 0, 0, 0)");
  rim.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = rim;
  ctx.fillRect(0, 0, width, height);
}
