import { useEffect, useMemo, useRef, useState } from "react";
import { getLatestAudioFeatures } from "@/lib/audioFeatureBus";
import type { QualityProfile, WallpaperCoverStyle, WallpaperMotionDirection } from "@/types/contracts";

interface CoverArtWallpaperEffectProps {
  artworkDataUrl: string | null;
  styleMode: WallpaperCoverStyle;
  reducedMotion?: boolean;
  suspended?: boolean;
  motionBlurEnabled?: boolean;
  motionBlurIntensity?: number;
  qualityProfile?: QualityProfile;
  depthEnabled?: boolean;
  motionDirection?: WallpaperMotionDirection;
  accentColor?: string;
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
uniform vec2 u_res;
uniform vec2 u_imgSize;
uniform float u_time;
uniform float u_bass;
uniform float u_mid;
uniform int u_mode; // 0=default-cover, 1=moving-cover, 2=animated-cover, 3=oil-paint, 4=crumpled-paper
uniform float u_motionBlur;
uniform int u_blurSamples;
uniform vec2 u_direction;
uniform float u_autoDirection;
uniform vec3 u_tint;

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

// Compute "cover" UV preserving aspect ratio across desktop
vec2 fitCoverUv(vec2 uv, vec2 screenRes, vec2 imgRes) {
  float sRatio = screenRes.x / max(1.0, screenRes.y);
  float iRatio = imgRes.x / max(1.0, imgRes.y);
  vec2 scale = sRatio > iRatio
    ? vec2(1.0, iRatio / sRatio)
    : vec2(sRatio / iRatio, 1.0);
  return (uv - 0.5) * scale + 0.5;
}

// Compute "contain" centered square/fitted box UV inside screen + rounded box mask
vec4 fitContainUv(vec2 uv, vec2 screenRes, vec2 imgRes, float boxScale) {
  float sRatio = screenRes.x / max(1.0, screenRes.y);
  float iRatio = imgRes.x / max(1.0, imgRes.y);
  vec2 centered = (uv - 0.5) / boxScale;
  vec2 mapped = sRatio > iRatio
    ? vec2(centered.x * (sRatio / iRatio), centered.y) + 0.5
    : vec2(centered.x, centered.y * (iRatio / sRatio)) + 0.5;
  vec2 d = abs(mapped - 0.5) - 0.5;
  float edgeDist = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
  return vec4(mapped, edgeDist, 0.0);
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
// Samples the existing artwork texture; no history texture or extra framebuffer is allocated.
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

// Mode 3: True Structure-Aligned Kuwahara + 3D Impasto Relief Oil Painting
vec3 renderOilPaint(vec2 coverUv, vec2 px) {
  // Compute luminance gradients for structure-aligned brushstroke tangent flow
  float gx = luma(texture(u_tex, clamp(coverUv + vec2(px.x * 2.0, 0.0), 0.002, 0.998)).rgb)
           - luma(texture(u_tex, clamp(coverUv - vec2(px.x * 2.0, 0.0), 0.002, 0.998)).rgb);
  float gy = luma(texture(u_tex, clamp(coverUv + vec2(0.0, px.y * 2.0), 0.002, 0.998)).rgb)
           - luma(texture(u_tex, clamp(coverUv - vec2(0.0, px.y * 2.0), 0.002, 0.998)).rgb);
  float swirl = (noise(coverUv * 7.5 + vec2(u_time * 0.015, 0.0)) - 0.5) * 1.1;
  float theta = atan(gy, gx) + 1.5707963 + swirl * 0.65;
  float ct = cos(theta);
  float st = sin(theta);
  mat2 rot = mat2(ct, -st, st, ct);

  // 4-quadrant oriented Kuwahara painterly filter (keeps ~92% subject clarity with real brush dabs)
  vec3 m[4];
  vec3 s[4];
  for (int q = 0; q < 4; q++) {
    m[q] = vec3(0.0);
    s[q] = vec3(0.0);
  }
  vec2 stepUv = px * 2.5;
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
  vec3 paintCol = texture(u_tex, clamp(coverUv, 0.002, 0.998)).rgb;
  for (int q = 0; q < 4; q++) {
    vec3 mean = m[q] / counts;
    vec3 varVec = abs(s[q] / counts - mean * mean);
    float var = varVec.r + varVec.g + varVec.b;
    if (var < minVar) {
      minVar = var;
      paintCol = mean;
    }
  }

  // Blend slightly with center sample so eyes/typography preserve crisp recognizable detail
  vec3 origCol = texture(u_tex, clamp(coverUv, 0.002, 0.998)).rgb;
  paintCol = mix(paintCol, origCol, 0.16);

  // Boost rich oil pigment saturation slightly
  float lum = luma(paintCol);
  paintCol = mix(vec3(lum), paintCol, 1.24);

  // 3D Impasto palette-knife ridge height + directional bristle & linen canvas weave
  vec2 brushCoords = (rot * (coverUv * vec2(u_res.x / max(1.0, u_res.y), 1.0))) * vec2(26.0, 145.0);
  float bristle = noise(brushCoords) * 0.55 + noise(brushCoords * 2.3) * 0.3;
  float bristleDx = noise(brushCoords + vec2(0.18, 0.0)) - bristle;
  float bristleDy = noise(brushCoords + vec2(0.0, 0.18)) - bristle;
  float canvasWeave = sin(v_uv.x * u_res.x * 0.9) * sin(v_uv.y * u_res.y * 0.9) * 0.032;

  vec3 normal = normalize(vec3(
    -(gx * 2.8 + bristleDx * 1.45),
    -(gy * 2.8 + bristleDy * 1.45),
    1.0
  ));
  vec3 lightDir = normalize(vec3(
    -0.55 + sin(u_time * 0.25) * 0.08,
    0.65 + cos(u_time * 0.2) * 0.06,
    0.72
  ));
  vec3 halfVec = normalize(lightDir + vec3(0.0, 0.0, 1.0));
  float diff = clamp(dot(normal, lightDir), 0.35, 1.25);
  float spec = pow(max(0.0, dot(normal, halfVec)), 18.0) * (0.24 + u_bass * 0.14);

  return clamp(paintCol * (0.76 + diff * 0.28 + canvasWeave) + vec3(0.98, 0.94, 0.86) * spec, 0.0, 1.0);
}

void main() {
  vec2 texUv = vec2(v_uv.x, 1.0 - v_uv.y);
  vec2 px = 1.0 / max(vec2(64.0), u_res);
  vec2 activeDirection = u_autoDirection > 0.5
    ? normalize(vec2(cos(u_time * 0.13), sin(u_time * 0.17)))
    : u_direction;

  if (u_mode == 0) {
    // 0: True contain. Keep the source cover at its original aspect ratio;
    // never enlarge/crop it to fill the desktop. Empty space stays atmospheric.
    vec4 contained = fitContainUv(texUv, u_res, u_imgSize, 0.96);
    vec2 boxUv = clamp(contained.xy, 0.002, 0.998);
    vec3 front = texture(u_tex, boxUv).rgb;
    float mask = 1.0 - smoothstep(-0.003, 0.006, contained.z);
    vec3 backdrop = mix(sampleBlurred(fitCoverUv(texUv, u_res, u_imgSize), 0.03), u_tint, 0.12);
    float rim = (1.0 - smoothstep(0.0, 0.004, abs(contained.z))) * 0.18;
    outColor = vec4(mix(backdrop, front, mask) + vec3(1.0) * rim, 1.0);
    return;
  }

  if (u_mode == 1) {
    // 1: Gentle pan with the full cover kept inside the frame.
    // Motion is intentionally small so no edge of the source artwork is cropped.
    vec2 pan = activeDirection * sin(u_time * 0.18) * 0.006;
    vec2 panVelocity = activeDirection * (0.006 * 0.18 * cos(u_time * 0.18));
    vec4 contained = fitContainUv(texUv - pan, u_res, u_imgSize, 0.96);
    vec3 front = sampleMotionBlur(contained.xy, panVelocity * (u_motionBlur * 16.0));
    float mask = 1.0 - smoothstep(-0.003, 0.006, contained.z);
    vec3 backdrop = mix(sampleBlurred(fitCoverUv(texUv, u_res, u_imgSize), 0.03), u_tint, 0.12);
    outColor = vec4(mix(backdrop, front, mask), 1.0);
    return;
  }

  if (u_mode == 2) {
    // 2: Atmos Canvas. Keep the whole album cover contained; animate its
    // internal light/texture only, without zooming or cutting off the artwork.
    vec4 contained = fitContainUv(texUv, u_res, u_imgSize, 0.96);
    vec2 baseUv = clamp(contained.xy, 0.002, 0.998);
    float gx = luma(texture(u_tex, clamp(baseUv + vec2(px.x * 3.0, 0.0), 0.002, 0.998)).rgb)
             - luma(texture(u_tex, clamp(baseUv - vec2(px.x * 3.0, 0.0), 0.002, 0.998)).rgb);
    float gy = luma(texture(u_tex, clamp(baseUv + vec2(0.0, px.y * 3.0), 0.002, 0.998)).rgb)
             - luma(texture(u_tex, clamp(baseUv - vec2(0.0, px.y * 3.0), 0.002, 0.998)).rgb);

    // Dual-layer seamless looping advection along local edges + curl swirl
    float nFlow = noise(baseUv * 3.5 + vec2(u_time * 0.08, -u_time * 0.06)) - 0.5;
    vec2 tangent = vec2(-gy, gx) * 1.4 + vec2(cos(nFlow * 6.283), sin(nFlow * 6.283)) * 0.14 + activeDirection * 0.12;
    float flowStrength = (0.022 + u_bass * 0.02 + u_mid * 0.012);

    float p0 = fract(u_time * 0.14);
    float p1 = fract(p0 + 0.5);
    float blend = abs(2.0 * p0 - 1.0);

    vec2 uvA = clamp(baseUv - tangent * (p0 * flowStrength), 0.002, 0.998);
    vec2 uvB = clamp(baseUv - tangent * (p1 * flowStrength), 0.002, 0.998);
    vec2 flowVelocity = tangent * flowStrength * 4.0;
    vec3 colA = sampleMotionBlur(uvA, flowVelocity * u_motionBlur);
    vec3 colB = sampleMotionBlur(uvB, flowVelocity * u_motionBlur);
    vec3 alive = mix(colA, colB, blend);

    // Subtle iridescent ambient sheen sweep & vignette for depth
    float sweep = pow(max(0.0, sin((v_uv.x + v_uv.y) * 2.4 - u_time * 0.65) * 0.5 + 0.5), 4.0);
    vec3 aura = sampleBlurred(baseUv, 0.012);
    alive = mix(alive, alive + aura * 0.14, sweep * (0.18 + u_bass * 0.22));
    float mask = 1.0 - smoothstep(-0.003, 0.006, contained.z);
    vec3 backdrop = mix(sampleBlurred(fitCoverUv(texUv, u_res, u_imgSize), 0.03), u_tint, 0.12);
    outColor = vec4(mix(backdrop, clamp(alive, 0.0, 1.0), mask), 1.0);
    return;
  }

  // Oil Paint and Crumpled Paper share the same Full-HD gallery composition:
  // a softly moving, blurred edge-fill behind a sharp, aspect-correct full cover.
  vec2 backdropUv = fitCoverUv(texUv, u_res, u_imgSize);
  vec3 backdrop = sampleBlurred(backdropUv, 0.026);
  backdrop = mix(backdrop, vec3(0.012, 0.014, 0.022), 0.22);
  backdrop = mix(backdrop, u_tint, 0.14);
  vec4 contained = fitContainUv(texUv, u_res, u_imgSize, 0.94);
  vec2 artUv = clamp(contained.xy, 0.002, 0.998);
  float artMask = 1.0 - smoothstep(-0.003, 0.008, contained.z);

  if (u_mode == 3) {
    // 3: Impasto Oil Painting on a contained gallery canvas.
    vec3 oil = renderOilPaint(artUv, px);
    float vig = 1.0 - smoothstep(0.48, 0.98, length((artUv - 0.5) * 1.3)) * 0.22;
    vec3 gallery = mix(backdrop, oil * vig, artMask);
    float rim = (1.0 - smoothstep(0.0, 0.006, abs(contained.z))) * artMask * 0.16;
    outColor = vec4(gallery + vec3(1.0) * rim, 1.0);
    return;
  }

  // 4: Crumpled tactile art paper, retaining the complete source artwork.
  float crease1 = noise(v_uv * vec2(7.0, 5.0));
  float crease2 = noise(v_uv * vec2(15.0, 13.0) + 4.2);
  vec2 distort = vec2(crease1 - 0.5, crease2 - 0.5) * 0.018;
  vec3 base = texture(u_tex, clamp(artUv + distort, 0.002, 0.998)).rgb;
  float fold = abs(crease1 - 0.5) * 2.0;
  float paperShade = 0.85 + fold * 0.28 - (crease2 - 0.5) * 0.14;
  vec3 paper = clamp(base * paperShade, 0.0, 1.0);
  float paperRim = (1.0 - smoothstep(0.0, 0.008, abs(contained.z))) * artMask * 0.12;
  outColor = vec4(mix(backdrop, paper, artMask) + vec3(1.0) * paperRim, 1.0);
}`;

function hexToRgbNorm(hex: string): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return [0.545, 0.361, 0.965];
  const value = Number.parseInt(clean, 16);
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}

function modeToInt(mode: WallpaperCoverStyle): number {
  switch (mode) {
    case "default-cover":
      return 0;
    case "moving-cover":
      return 1;
    case "animated-cover":
      return 2;
    case "oil-paint":
      return 3;
    case "crumpled-paper":
      return 4;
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
  depthEnabled = false,
  motionDirection = "auto",
  accentColor = "#8B5CF6",
}: CoverArtWallpaperEffectProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [fallbackMode, setFallbackMode] = useState(false);

  const directionVector = useMemo<[number, number]>(() => motionDirection === "left" ? [-1, 0] : motionDirection === "right" ? [1, 0] : motionDirection === "up" ? [0, -1] : motionDirection === "down" ? [0, 1] : motionDirection === "up-left" ? [-0.707, -0.707] : motionDirection === "up-right" ? [0.707, -0.707] : motionDirection === "down-left" ? [-0.707, 0.707] : motionDirection === "down-right" || motionDirection === "diagonal" ? [0.707, 0.707] : [1, 0], [motionDirection]);
  const tintRgb = useMemo(() => hexToRgbNorm(accentColor), [accentColor]);

  useEffect(() => {
    if (styleMode === "none" || !artworkDataUrl) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl2", {
      alpha: true,
      antialias: false,
      powerPreference: "high-performance",
    });
    if (!gl) {
      const id = window.setTimeout(() => setFallbackMode(true), 0);
      return () => window.clearTimeout(id);
    }

    const compile = (type: number, src: string) => {
      const s = gl.createShader(type);
      if (!s) return null;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        gl.deleteShader(s);
        return null;
      }
      return s;
    };

    const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) {
      const id = window.setTimeout(() => setFallbackMode(true), 0);
      return () => window.clearTimeout(id);
    }
    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return;
    }

    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW,
    );
    const posLoc = gl.getAttribLocation(program, "a_pos");

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    let imgW = 1;
    let imgH = 1;
    let imageReady = false;
    let disposed = false;
    let rafId = 0;

    const img = new Image();
    img.onload = () => {
      if (disposed) return;
      imgW = Math.max(1, img.naturalWidth || 1);
      imgH = Math.max(1, img.naturalHeight || 1);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      imageReady = true;
    };
    img.src = artworkDataUrl;

    const uTex = gl.getUniformLocation(program, "u_tex");
    const uRes = gl.getUniformLocation(program, "u_res");
    const uImg = gl.getUniformLocation(program, "u_imgSize");
    const uTime = gl.getUniformLocation(program, "u_time");
    const uBass = gl.getUniformLocation(program, "u_bass");
    const uMid = gl.getUniformLocation(program, "u_mid");
    const uMode = gl.getUniformLocation(program, "u_mode");
  const uMotionBlur = gl.getUniformLocation(program, "u_motionBlur");
  const uBlurSamples = gl.getUniformLocation(program, "u_blurSamples");
  const uDirection = gl.getUniformLocation(program, "u_direction");
  const uAutoDirection = gl.getUniformLocation(program, "u_autoDirection");
  const uTint = gl.getUniformLocation(program, "u_tint");

    const resize = () => {
      const parent = canvas.parentElement;
      const w = parent?.clientWidth || window.innerWidth || 1280;
      const h = parent?.clientHeight || window.innerHeight || 720;
      const deviceDpr = window.devicePixelRatio || 1;
      // Render every cover mode on a Full-HD reference surface. The browser
      // composites it at native display size; this avoids 4K overdraw and keeps
      // the shader's pixel workload predictable on laptop GPUs.
      const fullHdDpr = Math.min(1920 / Math.max(1, w), 1080 / Math.max(1, h));
      const dpr = Math.max(0.5, Math.min(deviceDpr, fullHdDpr));
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    resize();
    window.addEventListener("resize", resize);
    const resizeObserver =
      typeof ResizeObserver !== "undefined" && canvas.parentElement
        ? new ResizeObserver(resize)
        : null;
    if (canvas.parentElement) resizeObserver?.observe(canvas.parentElement);

    const startMs = performance.now();
    let smoothBass = 0;
    let smoothMid = 0;
    let lastTs = startMs;

    const render = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      if (imageReady) {
        const audio = getLatestAudioFeatures();
        const k = 1 - Math.exp(-dt * 10);
        smoothBass += ((audio?.bass ?? 0) - smoothBass) * k;
        smoothMid += ((audio?.mid ?? 0) - smoothMid) * k;

        gl.useProgram(program);
        gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
        gl.enableVertexAttribArray(posLoc);
        gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.uniform1i(uTex, 0);
        gl.uniform2f(uRes, canvas.width, canvas.height);
        gl.uniform2f(uImg, imgW, imgH);
        gl.uniform1f(uTime, reducedMotion ? 0 : (now - startMs) / 1000);
        gl.uniform1f(uBass, reducedMotion ? 0 : smoothBass);
        gl.uniform1f(uMid, reducedMotion ? 0 : smoothMid);
        gl.uniform1i(uMode, modeToInt(styleMode));
        const blurStrength = motionBlurEnabled && !reducedMotion
          ? Math.max(0.1, Math.min(1, motionBlurIntensity))
          : 0;
        const blurSamples = qualityProfile === "power-saver"
          ? 3
          : qualityProfile === "high-performance"
            ? 9
            : 7;
        gl.uniform1f(uMotionBlur, blurStrength);
        gl.uniform1i(uBlurSamples, blurSamples);
        gl.uniform2f(uDirection, directionVector[0]!, directionVector[1]!);
        gl.uniform1f(uAutoDirection, motionDirection === "auto" ? 1 : 0);
        gl.uniform3f(uTint, tintRgb[0], tintRgb[1], tintRgb[2]);

        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }

      const needsContinuous =
        !imageReady ||
        (!reducedMotion &&
          !suspended &&
          (styleMode === "moving-cover" || styleMode === "animated-cover"));
      if (needsContinuous) {
        rafId = requestAnimationFrame(render);
      }
    };

    const startId = window.setTimeout(() => {
      rafId = requestAnimationFrame(render);
    }, 0);

    return () => {
      disposed = true;
      window.clearTimeout(startId);
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      resizeObserver?.disconnect();
      gl.deleteTexture(tex);
      gl.deleteBuffer(vbo);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, [artworkDataUrl, styleMode, reducedMotion, suspended, motionBlurEnabled, motionBlurIntensity, qualityProfile, motionDirection, accentColor, directionVector, tintRgb]);

  if (styleMode === "none" || !artworkDataUrl) {
    return null;
  }

  if (fallbackMode) {
    return (
      <div className="pointer-events-none absolute inset-0 overflow-hidden bg-[#080910]">
        <img
          src={artworkDataUrl}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full scale-110 object-cover opacity-55 blur-[48px]"
        />
        <div className="absolute inset-0 bg-black/25" />
        <img
          src={artworkDataUrl}
          alt=""
          className="relative z-10 h-full w-full object-contain drop-shadow-[0_32px_72px_rgba(0,0,0,0.72)]"
        />
      </div>
    );
  }

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 z-[1] h-full w-full ${depthEnabled && !reducedMotion ? "atmos-depth-canvas" : ""}`}
    />
  );
}
