import { useEffect, useMemo, useRef, useState } from "react";
import { getLatestAudioFeatures } from "@/lib/audioFeatureBus";
import {
  getAliveRenderLimits,
  resolveAliveMotionSource,
} from "@/lib/aliveMotion";
import { getCoverUvScale, getRenderSurfaceSize } from "@/lib/coverArtSizing";
import {
  getOrAnalyzeImageForRetro,
  RETRO_DEFAULTS,
  type RetroArtworkAnalysis,
} from "@/lib/retroAnalyzer";
import type {
  AliveMotionSource,
  QualityProfile,
  WallpaperCoverStyle,
  WallpaperMotionDirection,
} from "@/types/contracts";

interface CoverArtWallpaperEffectProps {
  artworkDataUrl: string | null;
  styleMode: WallpaperCoverStyle;
  reducedMotion?: boolean;
  suspended?: boolean;
  motionBlurEnabled?: boolean;
  motionBlurIntensity?: number;
  qualityProfile?: QualityProfile;
  targetFps?: number;
  depthEnabled?: boolean;
  motionDirection?: WallpaperMotionDirection;
  accentColor?: string;
  aliveSourceMode?: AliveMotionSource;
  aliveIntensity?: number;
  aliveSpeed?: number;
  aliveCustomVideoUrl?: string;
  nativeMotionUrl?: string | null;
  oilPaintIntensity?: number;
  oilPaintScale?: number;
  retroDistortionIntensity?: number;
  retroContourDensity?: number;
  retroLiquidSpeed?: number;
  retroHighlightIntensity?: number;
  retroColorIntensity?: number;
  retroBackgroundDarkness?: number;
  retroGrainIntensity?: number;
  retroMotionIntensity?: number;
}

const VERT_SRC = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const FRAG_SRC = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;

uniform sampler2D u_tex;
uniform sampler2D u_prevTex;
uniform vec2 u_res;
uniform vec2 u_coverScale;
uniform vec2 u_prevCoverScale;
uniform float u_crossfade;
uniform float u_time;
uniform float u_bass;
uniform float u_mid;
uniform int u_mode; // 0=fill, 1=moving-fill, 2=alive-motion, 3=crumpled-paper, 4=oil-paint, 5=retro
uniform float u_motionBlur;
uniform int u_blurSamples;
uniform vec2 u_direction;
uniform float u_autoDirection;
uniform vec3 u_tint;
uniform float u_aliveIntensity;
uniform float u_aliveSpeed;
uniform float u_oilIntensity;
uniform float u_oilScale;
uniform float u_retroDistortion;
uniform float u_retroContour;
uniform float u_retroSpeed;
uniform float u_retroHighlight;
uniform float u_retroColor;
uniform float u_retroDarkness;
uniform float u_retroGrain;
uniform float u_retroMotion;
uniform float u_retroAdaptiveWarp;
uniform float u_retroAdaptiveBoost;
uniform vec3 u_retroPrimary;
uniform vec3 u_retroSecondary;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float luma(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}

// Aspect-preserving cover mapping. Excess source edges are cropped to fill the display.
vec2 fitCoverUv(vec2 uv, vec2 coverScale) {
  return (uv - 0.5) * coverScale + 0.5;
}

vec3 sampleBlurred(vec2 uv, float spread) {
  vec3 sum = texture(u_tex, clamp(uv, 0.01, 0.99)).rgb * 0.28;
  sum += texture(u_tex, clamp(uv + vec2(spread, 0.0), 0.01, 0.99)).rgb * 0.18;
  sum += texture(u_tex, clamp(uv - vec2(spread, 0.0), 0.01, 0.99)).rgb * 0.18;
  sum += texture(u_tex, clamp(uv + vec2(0.0, spread), 0.01, 0.99)).rgb * 0.18;
  sum += texture(u_tex, clamp(uv - vec2(0.0, spread), 0.01, 0.99)).rgb * 0.18;
  return sum;
}

// Symmetric shutter integration along the texture-space motion vector.
vec3 sampleMotionBlur(vec2 uv, vec2 motionVector) {
  if (u_motionBlur <= 0.001 || u_blurSamples <= 1) {
    return texture(u_tex, clamp(uv, 0.002, 0.998)).rgb;
  }
  float halfSamples = float(u_blurSamples - 1) * 0.5;
  vec3 accumulated = vec3(0.0);
  float weightSum = 0.0;
  for (int i = -4; i <= 4; i++) {
    if (abs(float(i)) > halfSamples) continue;
    float t = halfSamples > 0.0 ? float(i) / halfSamples : 0.0;
    float weight = 1.0 - abs(t) * 0.16;
    vec2 sampleUv = clamp(uv + motionVector * (0.5 * t), 0.002, 0.998);
    accumulated += texture(u_tex, sampleUv).rgb * weight;
    weightSum += weight;
  }
  return accumulated / max(weightSum, 0.001);
}

// 4K edge-preserving unsharp detail enhancement for upscaled album artwork
vec3 sampleCrisp4K(vec2 uv, vec2 px) {
  vec2 cUv = clamp(uv, 0.002, 0.998);
  vec3 center = texture(u_tex, cUv).rgb;
  vec2 stepPx = max(px * 1.35, vec2(0.00055));
  vec3 n = texture(u_tex, clamp(cUv + vec2(0.0, stepPx.y), 0.002, 0.998)).rgb;
  vec3 s = texture(u_tex, clamp(cUv - vec2(0.0, stepPx.y), 0.002, 0.998)).rgb;
  vec3 e = texture(u_tex, clamp(cUv + vec2(stepPx.x, 0.0), 0.002, 0.998)).rgb;
  vec3 w = texture(u_tex, clamp(cUv - vec2(stepPx.x, 0.0), 0.002, 0.998)).rgb;
  vec3 avg = (n + s + e + w) * 0.25;
  vec3 detail = center - avg;
  return clamp(center + detail * 0.45, 0.0, 1.0);
}

vec3 renderCurrentMode(vec2 texUv, vec2 px, vec2 activeDirection) {
  vec2 coverUv = fitCoverUv(texUv, u_coverScale);

  if (u_mode == 0) {
    return sampleCrisp4K(coverUv, px);
  }

  if (u_mode == 1) {
    vec2 pan = activeDirection * sin(u_time * 0.18) * 0.006;
    vec2 panVelocity = activeDirection * (0.006 * 0.18 * cos(u_time * 0.18));
    vec2 movingUv = fitCoverUv(texUv - pan, u_coverScale);
    vec3 crisp = sampleCrisp4K(movingUv, px);
    if (u_motionBlur <= 0.001 || u_blurSamples <= 1) {
      return crisp;
    }
    return mix(crisp, sampleMotionBlur(movingUv, panVelocity * (u_motionBlur * 16.0)), 0.55);
  }

  if (u_mode == 2) {
    // Atmos Motion Engine: edge-preserving depth parallax, orbital camera drift,
    // volumetric ambient lighting, and gentle atmospheric mist.
    float t = u_time * max(0.25, u_aliveSpeed);
    float amp = clamp(u_aliveIntensity, 0.1, 1.5);

    // Subtle zoom-in safety margin so parallax never reveals edges while keeping full subject crispness
    vec2 cameraCenter = vec2(0.5) + vec2(sin(t * 0.19), cos(t * 0.15)) * (0.0038 * amp);
    float zoom = 1.012 + sin(t * 0.23) * (0.0055 * amp) + u_bass * (0.008 * amp);
    vec2 camUv = (coverUv - cameraCenter) / zoom + cameraCenter;

    // Edge & luminance depth estimate: keep sharp faces, text & logos crisp (protectMask -> 1.0)
    float lC = luma(texture(u_tex, clamp(camUv, 0.002, 0.998)).rgb);
    float lR = luma(texture(u_tex, clamp(camUv + vec2(px.x * 4.0, 0.0), 0.002, 0.998)).rgb);
    float lL = luma(texture(u_tex, clamp(camUv - vec2(px.x * 4.0, 0.0), 0.002, 0.998)).rgb);
    float lU = luma(texture(u_tex, clamp(camUv + vec2(0.0, px.y * 4.0), 0.002, 0.998)).rgb);
    float lD = luma(texture(u_tex, clamp(camUv - vec2(0.0, px.y * 4.0), 0.002, 0.998)).rgb);

    float edgeStrength = clamp((abs(lR - lL) + abs(lU - lD)) * 2.8, 0.0, 1.0);
    float centerWeight = 1.0 - smoothstep(0.18, 0.72, length(v_uv - 0.5));
    float protectMask = clamp(edgeStrength * 0.84 + centerWeight * 0.38, 0.0, 0.95);
    float bgWeight = 1.0 - protectMask;

    // Smooth background-only depth-parallax drift + tangential flow
    vec2 orbit = vec2(cos(t * 0.26), sin(t * 0.21)) * (0.006 * amp) + activeDirection * (0.0025 * amp);
    float mistNoise = noise(camUv * 3.2 + vec2(t * 0.09, -t * 0.07)) - 0.5;
    vec2 bgOffset = (orbit + vec2(cos(mistNoise * 6.283), sin(mistNoise * 6.283)) * (0.004 * amp)) * bgWeight;

    vec2 finalUv = clamp(camUv - bgOffset, 0.002, 0.998);
    vec3 sharpSample = sampleCrisp4K(finalUv, px);

    // Soft volumetric aura & moving highlight sweep over atmospheric regions
    vec3 softAura = sampleBlurred(finalUv, 0.014);
    float sweepWave = pow(max(0.0, sin((v_uv.x * 1.6 + v_uv.y * 1.1) * 2.1 - t * 0.52) * 0.5 + 0.5), 3.6);
    float shadowBreath = 0.95 + 0.05 * sin(t * 0.38 + lC * 3.14);

    vec3 lit = sharpSample * shadowBreath;
    lit = mix(lit, lit + softAura * 0.18, sweepWave * (0.16 + u_bass * 0.22) * (0.4 + 0.6 * bgWeight) * amp);

    // Restrained atmospheric mist & subtle accent rim
    float mist = noise(v_uv * vec2(4.5, 3.0) + vec2(t * 0.05, -t * 0.03));
    float mistMask = smoothstep(0.55, 0.95, mist) * bgWeight * 0.08 * amp;
    lit = mix(lit, mix(softAura, u_tint, 0.35), mistMask);

    // Subtle cinematic vignette that preserves artwork fidelity
    float vig = 1.0 - smoothstep(0.52, 0.98, length(v_uv - 0.5)) * 0.14;
    return clamp(lit * vig, 0.0, 1.0);
  }

  if (u_mode == 4) {
    // Structure-aligned Kuwahara + subtle impasto relief oil painting
    float gx = luma(texture(u_tex, clamp(coverUv + vec2(px.x * 2.0, 0.0), 0.002, 0.998)).rgb)
             - luma(texture(u_tex, clamp(coverUv - vec2(px.x * 2.0, 0.0), 0.002, 0.998)).rgb);
    float gy = luma(texture(u_tex, clamp(coverUv + vec2(0.0, px.y * 2.0), 0.002, 0.998)).rgb)
             - luma(texture(u_tex, clamp(coverUv - vec2(0.0, px.y * 2.0), 0.002, 0.998)).rgb);
    float swirl = (noise(coverUv * 7.5) - 0.5) * 0.9;
    float theta = atan(gy, gx) + 1.5707963 + swirl * 0.55;
    float ct = cos(theta);
    float st = sin(theta);
    mat2 rot = mat2(ct, -st, st, ct);

    vec3 m[4];
    vec3 s[4];
    for (int q = 0; q < 4; q++) {
      m[q] = vec3(0.0);
      s[q] = vec3(0.0);
    }
    vec2 stepUv = px * (2.2 * clamp(u_oilScale, 0.5, 2.0));
    float counts = 0.0;
    for (int j = 0; j <= 2; j++) {
      for (int i = 0; i <= 2; i++) {
        if (i == 0 && j == 0) continue;
        vec2 baseOff = vec2(float(i) * 1.25, float(j) * 0.62) * stepUv;
        vec2 o0 = rot * baseOff;
        vec2 o1 = rot * vec2(-baseOff.x, baseOff.y);
        vec2 o2 = rot * vec2(-baseOff.x, -baseOff.y);
        vec2 o3 = rot * vec2(baseOff.x, -baseOff.y);

        vec3 c0 = texture(u_tex, clamp(coverUv + o0, 0.002, 0.998)).rgb;
        vec3 c1 = texture(u_tex, clamp(coverUv + o1, 0.002, 0.998)).rgb;
        vec3 c2 = texture(u_tex, clamp(coverUv + o2, 0.002, 0.998)).rgb;
        vec3 c3 = texture(u_tex, clamp(coverUv + o3, 0.002, 0.998)).rgb;

        m[0] += c0; s[0] += c0 * c0;
        m[1] += c1; s[1] += c1 * c1;
        m[2] += c2; s[2] += c2 * c2;
        m[3] += c3; s[3] += c3 * c3;
        counts += 1.0;
      }
    }

    float minVar = 1e6;
    vec3 orig = texture(u_tex, clamp(coverUv, 0.002, 0.998)).rgb;
    vec3 paintCol = orig;
    for (int q = 0; q < 4; q++) {
      vec3 mean = m[q] / counts;
      vec3 varVec = abs(s[q] / counts - mean * mean);
      float variance = varVec.r + varVec.g + varVec.b;
      if (variance < minVar) {
        minVar = variance;
        paintCol = mean;
      }
    }
    float ridge = clamp((luma(paintCol) - luma(orig)) * 2.2, -0.06, 0.08);
    float origL = luma(orig);
    float darkLift = origL < 0.22 ? 0.035 * (1.0 - origL / 0.22) : 0.0;
    vec3 canvasGrain = vec3((noise(v_uv * u_res * 0.28) - 0.5) * 0.024);
    vec3 oilResult = clamp(paintCol + ridge + canvasGrain + vec3(darkLift), 0.0, 1.0);
    return mix(orig, oilResult, clamp(u_oilIntensity, 0.1, 1.0));
  }

  if (u_mode == 5) {
    // RETRO: Dark liquid-distorted iridescent artwork adapted to source colors & edges
    float t = u_time * max(0.0, u_retroSpeed) * max(0.0, u_retroMotion);
    vec3 origSample = texture(u_tex, clamp(coverUv, 0.002, 0.998)).rgb;
    float origLuma = luma(origSample);

    // Structure edge detection to protect faces, subjects, and prominent text
    float ex = luma(texture(u_tex, clamp(coverUv + vec2(px.x * 2.5, 0.0), 0.002, 0.998)).rgb)
             - luma(texture(u_tex, clamp(coverUv - vec2(px.x * 2.5, 0.0), 0.002, 0.998)).rgb);
    float ey = luma(texture(u_tex, clamp(coverUv + vec2(0.0, px.y * 2.5), 0.002, 0.998)).rgb)
             - luma(texture(u_tex, clamp(coverUv - vec2(0.0, px.y * 2.5), 0.002, 0.998)).rgb);
    float edgeMag = clamp(length(vec2(ex, ey)) * 3.2, 0.0, 1.0);
    float subjectPreserve = smoothstep(0.08, 0.36, edgeMag);

    // Organic liquid domain warp (attenuated on high-detail subjects)
    float n1 = noise(coverUv * 4.2 + vec2(t * 0.16, -t * 0.11));
    float n2 = noise(coverUv * 8.6 + vec2(-t * 0.13, t * 0.19) + n1 * 1.4);
    vec2 flowDir = vec2(cos((n1 + n2) * 3.14159), sin((n1 - n2) * 3.14159));
    float warpAmt = 0.026 * u_retroDistortion * u_retroAdaptiveWarp * (1.0 - subjectPreserve * 0.78);
    vec2 warpedUv = clamp(coverUv + flowDir * warpAmt, 0.002, 0.998);
    vec3 warpedCol = texture(u_tex, warpedUv).rgb;
    float warpedLuma = luma(warpedCol);

    // Organic contour iso-lines & reflective highlights, derived from the
    // current album artwork rather than a fixed brand-hue gradient.
    float contourPhase = warpedLuma * (14.0 * clamp(u_retroContour, 0.2, 2.0)) + (n2 - 0.5) * 3.2;
    float contourWave = abs(sin(contourPhase));
    float contourLine = pow(1.0 - contourWave, 4.5);
    float rimSpark = smoothstep(0.18, 0.65, edgeMag) * 0.55 + contourLine * 0.72;

    // The analyzer selects album-derived primary/secondary colours. For
    // monochrome covers these resolve to porcelain white + graphite gray.
    float irShift = fract(warpedLuma * 1.7 + n1 * 0.65 + t * 0.04);
    vec3 spectral = mix(u_retroPrimary, u_retroSecondary, smoothstep(0.12, 0.88, irShift));
    vec3 artAccent = mix(u_retroPrimary, u_retroSecondary, n2);
    vec3 irColor = mix(spectral, artAccent, 0.45) * clamp(u_retroColor, 0.0, 1.5);

    // Deep obsidian/charcoal grounding that keeps subject recognizable and lyrics legible
    vec3 charcoalBase = vec3(0.026, 0.025, 0.038);
    float darkMix = clamp(u_retroDarkness, 0.2, 1.0);
    vec3 subjectTone = mix(charcoalBase, warpedCol, 0.42 + (1.0 - darkMix) * 0.45 + subjectPreserve * 0.22);
    subjectTone = mix(subjectTone, origSample * (0.55 + 0.35 * (1.0 - darkMix)), subjectPreserve * 0.45);

    vec3 retroLit = subjectTone + irColor * rimSpark * (0.48 * u_retroHighlight * u_retroAdaptiveBoost);

    // Analog retro film grain + restrained depth vignette
    float grain = (hash21(v_uv * u_res + vec2(fract(t) * 97.0, fract(t * 1.3) * 53.0)) - 0.5) * 0.08 * u_retroGrain;
    float vig = 1.0 - smoothstep(0.42, 0.98, length(v_uv - 0.5)) * (0.28 + darkMix * 0.16);
    return clamp((retroLit + vec3(grain)) * vig, 0.0, 1.0);
  }

  // Crumpled paper remains available, applied across the full-bleed 4K-enhanced image.
  float crease1 = noise(v_uv * vec2(7.0, 5.0));
  float crease2 = noise(v_uv * vec2(15.0, 13.0) + 4.2);
  vec2 distort = vec2(crease1 - 0.5, crease2 - 0.5) * 0.018;
  vec3 base = sampleCrisp4K(coverUv + distort, px);
  float fold = abs(crease1 - 0.5) * 2.0;
  float paperShade = 0.85 + fold * 0.28 - (crease2 - 0.5) * 0.14;
  return clamp(base * paperShade, 0.0, 1.0);
}

void main() {
  vec2 texUv = vec2(v_uv.x, 1.0 - v_uv.y);
  vec2 px = 1.0 / max(vec2(64.0), u_res);
  vec2 activeDirection = u_autoDirection > 0.5
    ? normalize(vec2(cos(u_time * 0.13), sin(u_time * 0.17)))
    : u_direction;

  vec3 currentCol = renderCurrentMode(texUv, px, activeDirection);
  if (u_crossfade < 0.999) {
    vec2 prevUv = clamp(fitCoverUv(texUv, u_prevCoverScale), 0.002, 0.998);
    vec3 prevCol = texture(u_prevTex, prevUv).rgb;
    currentCol = mix(prevCol, currentCol, smoothstep(0.0, 1.0, u_crossfade));
  }
  outColor = vec4(currentCol, 1.0);
}
`;

function hexToRgbNorm(hex: string): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return [0.91, 0.56, 0.67];
  const value = Number.parseInt(clean, 16);
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}

function modeToInt(mode: WallpaperCoverStyle, staticOverride: boolean): number {
  if (staticOverride) return 0;
  switch (mode) {
    case "default-cover":
      return 0;
    case "moving-cover":
    case "flow-cover":
      return 1;
    case "animated-cover":
      return 2;
    case "crumpled-paper":
      return 3;
    case "oil-paint":
      return 4;
    case "retro":
      return 5;
    default:
      return 0;
  }
}

export function CoverArtWallpaperEffect({
  artworkDataUrl,
  styleMode,
  reducedMotion = false,
  suspended = false,
  motionBlurEnabled = true,
  motionBlurIntensity = 0.65,
  qualityProfile = "auto",
  targetFps = 60,
  depthEnabled = false,
  motionDirection = "auto",
  accentColor = "#E88EAA",
  aliveSourceMode = "auto",
  aliveIntensity = 0.75,
  aliveSpeed = 0.85,
  aliveCustomVideoUrl = "",
  nativeMotionUrl = null,
  oilPaintIntensity = 0.78,
  oilPaintScale = 1.0,
  retroDistortionIntensity = RETRO_DEFAULTS.retroDistortionIntensity,
  retroContourDensity = RETRO_DEFAULTS.retroContourDensity,
  retroLiquidSpeed = RETRO_DEFAULTS.retroLiquidSpeed,
  retroHighlightIntensity = RETRO_DEFAULTS.retroHighlightIntensity,
  retroColorIntensity = RETRO_DEFAULTS.retroColorIntensity,
  retroBackgroundDarkness = RETRO_DEFAULTS.retroBackgroundDarkness,
  retroGrainIntensity = RETRO_DEFAULTS.retroGrainIntensity,
  retroMotionIntensity = RETRO_DEFAULTS.retroMotionIntensity,
}: CoverArtWallpaperEffectProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [failedRenderer, setFailedRenderer] = useState<{
    styleMode: WallpaperCoverStyle;
    artworkDataUrl: string | null;
    useVideoLayer: boolean;
  } | null>(null);
  const [failedVideoKey, setFailedVideoKey] = useState<string | null>(null);

  const isAliveMode = styleMode === "animated-cover";
  const candidateVideoUrl =
    aliveSourceMode === "custom" ? aliveCustomVideoUrl : nativeMotionUrl;
  const currentVideoKey = `${aliveSourceMode}::${candidateVideoUrl ?? ""}::${artworkDataUrl ?? ""}`;
  const videoFailed = failedVideoKey === currentVideoKey;

  const aliveResolution = useMemo(() => {
    if (!isAliveMode) {
      return { backend: "atmos-motion" as const, videoUrl: null, reason: "" };
    }
    return resolveAliveMotionSource({
      sourceMode: aliveSourceMode,
      nativeMotionUrl,
      customVideoUrl: aliveCustomVideoUrl,
      artworkDataUrl,
      videoFailed,
      reducedMotion,
    });
  }, [
    isAliveMode,
    aliveSourceMode,
    nativeMotionUrl,
    aliveCustomVideoUrl,
    artworkDataUrl,
    videoFailed,
    reducedMotion,
  ]);

  const useVideoLayer =
    isAliveMode &&
    (aliveResolution.backend === "native-video" || aliveResolution.backend === "custom-video") &&
    Boolean(aliveResolution.videoUrl);
  const fallbackMode =
    failedRenderer !== null &&
    failedRenderer.styleMode === styleMode &&
    failedRenderer.artworkDataUrl === artworkDataUrl &&
    failedRenderer.useVideoLayer === useVideoLayer;

  // Keep video playback synchronized with suspended / visibility / reduced-motion state
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !useVideoLayer) return;
    if (suspended || reducedMotion) {
      video.pause();
    } else {
      void video.play().catch(() => {
        setFailedVideoKey(currentVideoKey);
      });
    }
  }, [useVideoLayer, suspended, reducedMotion, currentVideoKey]);

  const directionVector = useMemo<[number, number]>(
    () =>
      motionDirection === "left"
        ? [-1, 0]
        : motionDirection === "right"
          ? [1, 0]
          : motionDirection === "up"
            ? [0, -1]
            : motionDirection === "down"
              ? [0, 1]
              : motionDirection === "up-left"
                ? [-0.707, -0.707]
                : motionDirection === "up-right"
                  ? [0.707, -0.707]
                  : motionDirection === "down-left"
                    ? [-0.707, 0.707]
                    : motionDirection === "down-right" || motionDirection === "diagonal"
                      ? [0.707, 0.707]
                      : [1, 0],
    [motionDirection],
  );
  const tintRgb = useMemo(() => hexToRgbNorm(accentColor), [accentColor]);

  // Mutable config ref so prop updates don't recompile WebGL2 shaders or lose track crossfades
  const configRef = useRef({
    styleMode,
    reducedMotion,
    suspended,
    motionBlurEnabled,
    motionBlurIntensity,
    qualityProfile,
    targetFps,
    directionVector,
    motionDirection,
    tintRgb,
    aliveIntensity,
    aliveSpeed,
    oilPaintIntensity,
    oilPaintScale,
    retroDistortionIntensity,
    retroContourDensity,
    retroLiquidSpeed,
    retroHighlightIntensity,
    retroColorIntensity,
    retroBackgroundDarkness,
    retroGrainIntensity,
    retroMotionIntensity,
    staticOverride: isAliveMode && aliveResolution.backend === "static",
  });

  useEffect(() => {
    configRef.current = {
      styleMode,
      reducedMotion,
      suspended,
      motionBlurEnabled,
      motionBlurIntensity,
      qualityProfile,
      targetFps,
      directionVector,
      motionDirection,
      tintRgb,
      aliveIntensity,
      aliveSpeed,
      oilPaintIntensity,
      oilPaintScale,
      retroDistortionIntensity,
      retroContourDensity,
      retroLiquidSpeed,
      retroHighlightIntensity,
      retroColorIntensity,
      retroBackgroundDarkness,
      retroGrainIntensity,
      retroMotionIntensity,
      staticOverride: isAliveMode && aliveResolution.backend === "static",
    };
  }, [
    styleMode,
    reducedMotion,
    suspended,
    motionBlurEnabled,
    motionBlurIntensity,
    qualityProfile,
    targetFps,
    directionVector,
    motionDirection,
    tintRgb,
    aliveIntensity,
    aliveSpeed,
    oilPaintIntensity,
    oilPaintScale,
    retroDistortionIntensity,
    retroContourDensity,
    retroLiquidSpeed,
    retroHighlightIntensity,
    retroColorIntensity,
    retroBackgroundDarkness,
    retroGrainIntensity,
    retroMotionIntensity,
    isAliveMode,
    aliveResolution.backend,
  ]);

  const glStateRef = useRef<{
    loadArtwork: (url: string) => void;
    resize: () => void;
    requestRedraw: () => void;
  } | null>(null);

  useEffect(() => {
    if (styleMode === "none" || !artworkDataUrl || useVideoLayer || fallbackMode) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl2", {
      alpha: true,
      antialias: false,
      powerPreference: "high-performance",
    });
    if (!gl || typeof gl.createShader !== "function") {
      const id = window.setTimeout(() => setFailedRenderer({ styleMode, artworkDataUrl, useVideoLayer }), 0);
      return () => window.clearTimeout(id);
    }

    const deferFallback = () => {
      const id = window.setTimeout(() => setFailedRenderer({ styleMode, artworkDataUrl, useVideoLayer }), 0);
      return () => window.clearTimeout(id);
    };

    const compile = (type: number, src: string) => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    };

    const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      return deferFallback();
    }
    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return deferFallback();
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return deferFallback();
    }

    const vbo = gl.createBuffer();
    const curTex = gl.createTexture();
    const prevTex = gl.createTexture();
    if (!vbo || !curTex || !prevTex) {
      if (vbo) gl.deleteBuffer(vbo);
      if (curTex) gl.deleteTexture(curTex);
      if (prevTex) gl.deleteTexture(prevTex);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return deferFallback();
    }

    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW,
    );
    const posLoc = gl.getAttribLocation(program, "a_pos");

    const configureTex = (t: WebGLTexture) => {
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    };
    configureTex(curTex);
    configureTex(prevTex);
    // Seed 1x1 dark pixel on prevTex
    gl.bindTexture(gl.TEXTURE_2D, prevTex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([9, 9, 11, 255]),
    );

    let activeTex = curTex;
    let standbyTex = prevTex;
    let imgW = 1;
    let imgH = 1;
    let prevImgW = 1;
    let prevImgH = 1;
    let imageReady = false;
    let crossfade = 1.0;
    let crossfadeStartMs = 0;
    let disposed = false;
    let rafId = 0;
    let activeLoadId = 0;
    let activeImgElement: HTMLImageElement | null = null;
    let retroAnalysis: RetroArtworkAnalysis = {
      meanLuma: 0.42,
      edgeDensity: 0.25,
      centerSubjectStrength: 0.45,
      adaptiveWarpScale: 1.0,
      adaptiveHighlightBoost: 1.0,
      primaryRgb: [0.647, 0.42, 1.0],
      secondaryRgb: [0.78, 0.34, 0.42],
    };

    const loadArtwork = (url: string) => {
      const loadId = ++activeLoadId;
      if (activeImgElement) {
        activeImgElement.onload = null;
        activeImgElement.onerror = null;
      }
      const img = new Image();
      activeImgElement = img;
      img.onload = () => {
        if (disposed || loadId !== activeLoadId) return;
        const hadPrev = imageReady;
        if (hadPrev) {
          prevImgW = imgW;
          prevImgH = imgH;
          const tmp = activeTex;
          activeTex = standbyTex;
          standbyTex = tmp;
        }
        imgW = Math.max(1, img.naturalWidth || 1);
        imgH = Math.max(1, img.naturalHeight || 1);
        retroAnalysis = getOrAnalyzeImageForRetro(url, img);
        gl.bindTexture(gl.TEXTURE_2D, activeTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        imageReady = true;
        if (hadPrev && !configRef.current.reducedMotion) {
          crossfade = 0.0;
          crossfadeStartMs = performance.now();
        } else {
          crossfade = 1.0;
        }
        requestRedraw();
      };
      img.onerror = () => {
        if (!disposed && loadId === activeLoadId) {
          setFailedRenderer({ styleMode, artworkDataUrl, useVideoLayer });
        }
      };
      img.src = url;
    };

    const resize = () => {
      const parent = canvas.parentElement;
      const w = parent?.clientWidth || window.innerWidth || 1280;
      const h = parent?.clientHeight || window.innerHeight || 720;
      const deviceDpr = window.devicePixelRatio || 1;
      const limits = getAliveRenderLimits(
        configRef.current.qualityProfile,
        configRef.current.targetFps,
      );
      const renderSize = getRenderSurfaceSize(
        w,
        h,
        deviceDpr,
        limits.maxWidth,
        limits.maxHeight,
      );
      canvas.width = renderSize.width;
      canvas.height = renderSize.height;
      gl.viewport(0, 0, canvas.width, canvas.height);
      requestRedraw();
    };

    const requestRedraw = () => {
      if (disposed || rafId !== 0) return;
      rafId = requestAnimationFrame(render);
    };

    const uTex = gl.getUniformLocation(program, "u_tex");
    const uPrevTex = gl.getUniformLocation(program, "u_prevTex");
    const uRes = gl.getUniformLocation(program, "u_res");
    const uCoverScale = gl.getUniformLocation(program, "u_coverScale");
    const uPrevCoverScale = gl.getUniformLocation(program, "u_prevCoverScale");
    const uCrossfade = gl.getUniformLocation(program, "u_crossfade");
    const uTime = gl.getUniformLocation(program, "u_time");
    const uBass = gl.getUniformLocation(program, "u_bass");
    const uMid = gl.getUniformLocation(program, "u_mid");
    const uMode = gl.getUniformLocation(program, "u_mode");
    const uMotionBlur = gl.getUniformLocation(program, "u_motionBlur");
    const uBlurSamples = gl.getUniformLocation(program, "u_blurSamples");
    const uDirection = gl.getUniformLocation(program, "u_direction");
    const uAutoDirection = gl.getUniformLocation(program, "u_autoDirection");
    const uTint = gl.getUniformLocation(program, "u_tint");
    const uAliveIntensity = gl.getUniformLocation(program, "u_aliveIntensity");
    const uAliveSpeed = gl.getUniformLocation(program, "u_aliveSpeed");
    const uOilIntensity = gl.getUniformLocation(program, "u_oilIntensity");
    const uOilScale = gl.getUniformLocation(program, "u_oilScale");
    const uRetroDistortion = gl.getUniformLocation(program, "u_retroDistortion");
    const uRetroContour = gl.getUniformLocation(program, "u_retroContour");
    const uRetroSpeed = gl.getUniformLocation(program, "u_retroSpeed");
    const uRetroHighlight = gl.getUniformLocation(program, "u_retroHighlight");
    const uRetroColor = gl.getUniformLocation(program, "u_retroColor");
    const uRetroDarkness = gl.getUniformLocation(program, "u_retroDarkness");
    const uRetroGrain = gl.getUniformLocation(program, "u_retroGrain");
    const uRetroMotion = gl.getUniformLocation(program, "u_retroMotion");
    const uRetroAdaptiveWarp = gl.getUniformLocation(program, "u_retroAdaptiveWarp");
    const uRetroAdaptiveBoost = gl.getUniformLocation(program, "u_retroAdaptiveBoost");
    const uRetroPrimary = gl.getUniformLocation(program, "u_retroPrimary");
    const uRetroSecondary = gl.getUniformLocation(program, "u_retroSecondary");

    const startMs = performance.now();
    let smoothBass = 0;
    let smoothMid = 0;
    let lastTs = startMs;
    let lastDrawMs = 0;

    const render = (now: number) => {
      rafId = 0;
      if (disposed) return;
      const cfg = configRef.current;
      const limits = getAliveRenderLimits(cfg.qualityProfile, cfg.targetFps);
      const minFrameMs = 1000 / limits.targetFps;

      if (crossfade < 1.0 && !cfg.reducedMotion && !cfg.suspended) {
        crossfade = Math.min(1.0, (now - crossfadeStartMs) / 650);
      }

      // A not-yet-loaded or failed image must not keep a detached canvas
      // alive in a permanent requestAnimationFrame loop.
      const canAnimate = imageReady && !cfg.reducedMotion && !cfg.suspended && !cfg.staticOverride;
      const needsContinuous =
        canAnimate &&
        (crossfade < 1.0 ||
          cfg.styleMode === "moving-cover" ||
          cfg.styleMode === "animated-cover" ||
          (cfg.styleMode === "retro" &&
            cfg.retroMotionIntensity > 0.01 &&
            cfg.retroLiquidSpeed > 0.01));

      if (imageReady && lastDrawMs !== 0 && needsContinuous && now - lastDrawMs < minFrameMs) {
        rafId = requestAnimationFrame(render);
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      if (imageReady) {
        lastDrawMs = now;
        const audio = getLatestAudioFeatures();
        const k = 1 - Math.exp(-dt * 10);
        smoothBass += ((audio?.bass ?? 0) - smoothBass) * k;
        smoothMid += ((audio?.mid ?? 0) - smoothMid) * k;

        gl.useProgram(program);
        gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
        gl.enableVertexAttribArray(posLoc);
        gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, activeTex);
        gl.uniform1i(uTex, 0);

        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, standbyTex);
        gl.uniform1i(uPrevTex, 1);

        gl.uniform2f(uRes, canvas.width, canvas.height);
        const coverScale = getCoverUvScale(canvas.width, canvas.height, imgW, imgH);
        const prevScale = getCoverUvScale(canvas.width, canvas.height, prevImgW, prevImgH);
        gl.uniform2f(uCoverScale, coverScale[0], coverScale[1]);
        gl.uniform2f(uPrevCoverScale, prevScale[0], prevScale[1]);
        gl.uniform1f(uCrossfade, crossfade);
        gl.uniform1f(uTime, cfg.reducedMotion ? 0 : (now - startMs) / 1000);
        gl.uniform1f(uBass, cfg.reducedMotion ? 0 : smoothBass);
        gl.uniform1f(uMid, cfg.reducedMotion ? 0 : smoothMid);
        gl.uniform1i(uMode, modeToInt(cfg.styleMode, cfg.staticOverride));

        const blurStrength =
          cfg.motionBlurEnabled && !cfg.reducedMotion
            ? Math.max(0.1, Math.min(1, cfg.motionBlurIntensity))
            : 0;
        const blurSamples =
          cfg.qualityProfile === "power-saver"
            ? 2
            : cfg.qualityProfile === "high-performance"
              ? 5
              : 3;
        gl.uniform1f(uMotionBlur, blurStrength);
        gl.uniform1i(uBlurSamples, blurSamples);
        gl.uniform2f(uDirection, cfg.directionVector[0], cfg.directionVector[1]);
        gl.uniform1f(uAutoDirection, cfg.motionDirection === "auto" ? 1 : 0);
        gl.uniform3f(uTint, cfg.tintRgb[0], cfg.tintRgb[1], cfg.tintRgb[2]);
        gl.uniform1f(uAliveIntensity, cfg.aliveIntensity);
        gl.uniform1f(uAliveSpeed, cfg.aliveSpeed);
        gl.uniform1f(uOilIntensity, cfg.oilPaintIntensity);
        gl.uniform1f(uOilScale, cfg.oilPaintScale);
        gl.uniform1f(uRetroDistortion, cfg.retroDistortionIntensity);
        gl.uniform1f(uRetroContour, cfg.retroContourDensity);
        gl.uniform1f(uRetroSpeed, cfg.retroLiquidSpeed);
        gl.uniform1f(uRetroHighlight, cfg.retroHighlightIntensity);
        gl.uniform1f(uRetroColor, cfg.retroColorIntensity);
        gl.uniform1f(uRetroDarkness, cfg.retroBackgroundDarkness);
        gl.uniform1f(uRetroGrain, cfg.retroGrainIntensity);
        gl.uniform1f(uRetroMotion, cfg.retroMotionIntensity);
        gl.uniform1f(uRetroAdaptiveWarp, retroAnalysis.adaptiveWarpScale);
        gl.uniform1f(uRetroAdaptiveBoost, retroAnalysis.adaptiveHighlightBoost);
        gl.uniform3f(
          uRetroPrimary,
          retroAnalysis.primaryRgb[0],
          retroAnalysis.primaryRgb[1],
          retroAnalysis.primaryRgb[2],
        );
        gl.uniform3f(
          uRetroSecondary,
          retroAnalysis.secondaryRgb[0],
          retroAnalysis.secondaryRgb[1],
          retroAnalysis.secondaryRgb[2],
        );

        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }

      if (needsContinuous) {
        rafId = requestAnimationFrame(render);
      }
    };

    // The following effects perform the initial resize and artwork upload once.
    // Keeping initialization separate avoids decoding/uploading the same cover twice.
    glStateRef.current = { loadArtwork, resize, requestRedraw };

    window.addEventListener("resize", resize);
    const resizeObserver =
      typeof ResizeObserver !== "undefined" && canvas.parentElement
        ? new ResizeObserver(resize)
        : null;
    if (canvas.parentElement) resizeObserver?.observe(canvas.parentElement);

    const onContextLost = (event: Event) => {
      event.preventDefault();
      if (!disposed) {
        setFailedRenderer({ styleMode, artworkDataUrl, useVideoLayer });
      }
    };
    canvas.addEventListener("webglcontextlost", onContextLost);

    const startId = window.setTimeout(() => {
      rafId = requestAnimationFrame(render);
    }, 0);

    return () => {
      disposed = true;
      glStateRef.current = null;
      if (activeImgElement) {
        activeImgElement.onload = null;
        activeImgElement.onerror = null;
      }
      window.clearTimeout(startId);
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      resizeObserver?.disconnect();
      gl.deleteTexture(curTex);
      gl.deleteTexture(prevTex);
      gl.deleteBuffer(vbo);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, [styleMode, artworkDataUrl, useVideoLayer, fallbackMode]); // eslint-disable-line react-hooks/exhaustive-deps

  // Hot-swap artwork & surface size without tearing down the WebGL2 context
  useEffect(() => {
    if (artworkDataUrl && !useVideoLayer && !fallbackMode) {
      glStateRef.current?.loadArtwork(artworkDataUrl);
    }
  }, [artworkDataUrl, useVideoLayer, fallbackMode]);

  useEffect(() => {
    if (!useVideoLayer) {
      glStateRef.current?.resize();
    }
  }, [qualityProfile, targetFps, useVideoLayer]);

  useEffect(() => {
    if (!useVideoLayer && !fallbackMode && styleMode !== "none") {
      glStateRef.current?.requestRedraw();
    }
  }, [
    styleMode,
    useVideoLayer,
    fallbackMode,
    targetFps,
    reducedMotion,
    suspended,
    motionBlurEnabled,
    motionBlurIntensity,
    directionVector,
    motionDirection,
    tintRgb,
    aliveIntensity,
    aliveSpeed,
    oilPaintIntensity,
    oilPaintScale,
    retroDistortionIntensity,
    retroContourDensity,
    retroLiquidSpeed,
    retroHighlightIntensity,
    retroColorIntensity,
    retroBackgroundDarkness,
    retroGrainIntensity,
    retroMotionIntensity,
    aliveResolution.backend,
  ]);

  if (styleMode === "none" || (!artworkDataUrl && !useVideoLayer)) {
    return null;
  }

  if (useVideoLayer && aliveResolution.videoUrl) {
    return (
      <div
        data-alive-backend={aliveResolution.backend}
        data-render-target="1920x1080"
        className="pointer-events-none absolute inset-0 z-[1] overflow-hidden bg-[#080910]"
      >
        <video
          ref={videoRef}
          key={aliveResolution.videoUrl}
          src={aliveResolution.videoUrl}
          poster={artworkDataUrl ?? undefined}
          autoPlay={!suspended && !reducedMotion}
          loop
          muted
          playsInline
          onError={() => setFailedVideoKey(currentVideoKey)}
          className={`h-full w-full object-cover ${depthEnabled && !reducedMotion ? "atmos-depth-canvas" : ""}`}
        />
      </div>
    );
  }

  if (fallbackMode) {
    // Never substitute an unprocessed song cover when WebGL2 or a shader fails.
    // Keep the Atmos scene visually coherent without revealing album artwork.
    return (
      <div
        data-alive-backend="neutral-fallback"
        data-cover-style={styleMode}
        className="pointer-events-none absolute inset-0 overflow-hidden bg-[#080910]"
        style={{
          background: `radial-gradient(ellipse at 22% 24%, ${accentColor}24, transparent 56%), radial-gradient(ellipse at 78% 82%, ${accentColor}12, transparent 48%), linear-gradient(135deg, #080910, #15121C 55%, #090A11)`,
        }}
      />
    );
  }

  return (
    <canvas
      ref={canvasRef}
      data-alive-backend={isAliveMode ? aliveResolution.backend : styleMode}
      data-render-target="1920x1080"
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 z-[1] h-full w-full ${depthEnabled && !reducedMotion ? "atmos-depth-canvas" : ""}`}
    />
  );
}
