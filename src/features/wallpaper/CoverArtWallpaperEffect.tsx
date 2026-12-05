import { useEffect, useRef, useState } from "react";
import { getLatestAudioFeatures } from "@/lib/audioFeatureBus";
import type { WallpaperCoverStyle } from "@/types/contracts";
import { getWallpaperCanvasSize, getWallpaperFrameInterval, wallpaperStyleToShaderMode } from "./wallpaperShaderUtils";

interface CoverArtWallpaperEffectProps {
  artworkDataUrl: string | null;
  styleMode: WallpaperCoverStyle;
  reducedMotion?: boolean;
  suspended?: boolean;
  targetFps?: number;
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
uniform int u_mode; // 0=fit, 1=move, 2=alive, 3=oil-paint, 4=crumpled-paper, 5=canvas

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

// Full-screen color extension. The original cover remains pixel-perfect and in its
// native aspect ratio; the surrounding desktop is filled from the artwork palette
// and sampled edge colors, never by stretching or blurring the source.
vec3 expandedArtworkBackdrop(vec2 mappedUv, vec2 screenUv) {
  vec2 edgeUv = clamp(mappedUv, 0.0, 1.0);
  vec3 edge = texture(u_tex, edgeUv).rgb;
  vec3 center = texture(u_tex, vec2(0.5)).rgb;
  vec3 palette = mix(center, edge, 0.46);
  vec3 corner = mix(palette, edge, 0.22);
  float wash = noise(screenUv * vec2(2.8, 2.2) + vec2(1.7, 3.1));
  vec3 color = mix(palette, corner, wash * 0.42);
  float vignette = smoothstep(0.18, 0.78, length(screenUv - 0.5));
  color *= 0.78 + (1.0 - vignette) * 0.22;
  float grain = (noise(screenUv * u_res * 0.11) - 0.5) * 0.018;
  return clamp(color + vec3(grain), 0.0, 1.0);
}

vec2 hash22(vec2 p) {
  return vec2(
    hash21(p + vec2(17.1, 43.7)),
    hash21(p + vec2(91.7, 12.3))
  );
}

// A Voronoi crease network gives the paper surface folded facets rather than
// the old low-frequency cloudy shading.
float paperFoldHeight(vec2 uv) {
  // Large, irregular facets imitate a physically crumpled sheet rather than
  // a regular tiled emboss. Feature points are jittered independently per cell.
  vec2 p = uv * vec2(5.4, 4.1);
  vec2 cell = floor(p);
  vec2 local = fract(p);
  float nearest = 10.0;
  float secondNearest = 10.0;

  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 offset = vec2(float(x), float(y));
      vec2 id = cell + offset;
      vec2 feature = offset + vec2(0.12) + hash22(id) * 0.76;
      float d = length(feature - local);
      if (d < nearest) {
        secondNearest = nearest;
        nearest = d;
      } else if (d < secondNearest) {
        secondNearest = d;
      }
    }
  }

  float edgeGap = max(0.0, secondNearest - nearest);
  float sharpCrease = 1.0 - smoothstep(0.012, 0.095, edgeGap);
  float broadWrinkle = noise(p * 0.62 + vec2(2.3, 7.1)) * 0.26;
  float crushedPlane = noise(p * vec2(0.42, 0.35) + vec2(8.7, 1.9)) * 0.19;
  float paperTooth = noise(p * vec2(19.0, 15.0)) * 0.045;
  return sharpCrease * 0.78 + broadWrinkle + crushedPlane + paperTooth;
}

// Mode 3: structure-aligned Kuwahara pigment blocks with directional bristles
// and a restrained impasto relief pass.
vec3 renderOilPaint(vec2 coverUv, vec2 px, float time) {
  // Detect image contours and align each stroke tangent to the local subject.
  float gx = luma(texture(u_tex, clamp(coverUv + vec2(px.x * 3.0, 0.0), 0.002, 0.998)).rgb)
           - luma(texture(u_tex, clamp(coverUv - vec2(px.x * 3.0, 0.0), 0.002, 0.998)).rgb);
  float gy = luma(texture(u_tex, clamp(coverUv + vec2(0.0, px.y * 3.0), 0.002, 0.998)).rgb)
           - luma(texture(u_tex, clamp(coverUv - vec2(0.0, px.y * 3.0), 0.002, 0.998)).rgb);
  float directionNoise = noise(coverUv * 5.0 + vec2(2.4, 5.8)) - 0.5;
  float theta = atan(gy, gx) + 1.5707963 + directionNoise * 0.28;
  float ct = cos(theta);
  float st = sin(theta);
  mat2 rot = mat2(ct, -st, st, ct);

  // Larger source-pixel neighborhoods create visible pigment blocks and brush
  // marks at 3K artwork resolution instead of an almost imperceptible softening.
  vec3 m[4];
  vec3 s[4];
  for (int q = 0; q < 4; q++) {
    m[q] = vec3(0.0);
    s[q] = vec3(0.0);
  }
  vec2 stepUv = 12.0 / max(u_imgSize, vec2(64.0));
  float counts = 0.0;
  // Nine source-space samples per quadrant give the directional Kuwahara pass
  // a denser local variance estimate while keeping brush size stable at 1080p.
  for (int j = 1; j <= 3; j++) {
    for (int i = 1; i <= 3; i++) {
      vec2 baseOff = vec2(float(i) * 0.95, float(j) * 0.72) * stepUv;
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
    vec3 variance = abs(s[q] / counts - mean * mean);
    float score = variance.r + variance.g + variance.b;
    if (score < minVar) {
      minVar = score;
      paintCol = mean;
    }
  }

  vec3 source = texture(u_tex, clamp(coverUv, 0.002, 0.998)).rgb;
  // Preserve high-contrast edges (faces, line art and lettering) while allowing
  // low-detail regions to retain the stronger painterly pigment treatment.
  float edgeStrength = length(vec2(gx, gy));
  float edgeProtection = smoothstep(0.028, 0.14, edgeStrength);
  float sourceRetention = mix(0.16, 0.72, edgeProtection);
  paintCol = mix(paintCol, source, sourceRetention);
  float lum = luma(paintCol);
  paintCol = mix(vec3(lum), paintCol, 1.12);

  // Directional bristle texture and raised impasto ridges are sampled in
  // source-image space, so their scale remains consistent across monitor sizes.
  // Work in brush-sized source-image cells instead of sub-pixel frequencies.
  // This keeps bristles stable at both 1080p and 4K backing-store resolutions.
  vec2 brushCoords = rot * ((coverUv - vec2(0.5)) * u_imgSize / vec2(84.0, 40.0));
  float bristle = noise(brushCoords * vec2(0.62, 1.35)) * 0.64
                + noise(brushCoords * vec2(0.88, 2.10)) * 0.36;
  float bristleDx = noise(brushCoords + vec2(0.018, 0.0)) - bristle;
  float bristleDy = noise(brushCoords + vec2(0.0, 0.018)) - bristle;
  float canvasWeave = (noise(brushCoords * vec2(1.7, 3.1)) - 0.5) * 0.018;
  vec3 normal = normalize(vec3(
    -(gx * 2.0 + bristleDx * 1.15),
    -(gy * 2.0 + bristleDy * 1.15),
    1.0
  ));
  // A slow, periodic light drift makes raised oil strokes catch light without moving the painted subject.
  float lightDrift = sin(time * 0.22);
  vec3 lightDir = normalize(vec3(-0.48 + lightDrift * 0.12, 0.62 + cos(time * 0.22) * 0.08, 0.78));
  vec3 halfVec = normalize(lightDir + vec3(0.0, 0.0, 1.0));
  float diffuse = clamp(dot(normal, lightDir), 0.48, 1.10);
  float specular = pow(max(0.0, dot(normal, halfVec)), 26.0) * (0.16 + u_bass * 0.06);
  float pigment = 0.98 + (noise(brushCoords * 0.74) - 0.5) * 0.055;
  float ridges = (bristle - 0.5) * 0.028;

  return clamp(paintCol * pigment * (0.82 + diffuse * 0.24 + canvasWeave + ridges)
    + vec3(1.0, 0.94, 0.84) * specular, 0.0, 1.0);
}

void main() {
  vec2 texUv = vec2(v_uv.x, 1.0 - v_uv.y);
  vec2 px = 1.0 / max(vec2(64.0), u_res);

  if (u_mode == 0) {
    // FIT: keep the complete cover in frame. The rest of the desktop receives
    // a sharp, color-matched edge extension instead of a blurred enlargement.
    vec4 contained = fitContainUv(texUv, u_res, u_imgSize, 0.995);
    vec2 imageUv = clamp(contained.xy, 0.0, 1.0);
    vec3 front = texture(u_tex, imageUv).rgb;
    vec3 backdrop = expandedArtworkBackdrop(contained.xy, texUv);
    float mask = 1.0 - smoothstep(-0.002, 0.004, contained.z);
    outColor = vec4(mix(backdrop, front, mask), 1.0);
    return;
  }

  if (u_mode == 1) {
    // MOVE: the album image itself stays fixed. Only an internal light ribbon
    // and soft highlight travel across the artwork, similar to a subtle cover
    // animation; no whole-image pan or crop is applied.
    vec4 contained = fitContainUv(texUv, u_res, u_imgSize, 0.995);
    vec2 imageUv = clamp(contained.xy, 0.0, 1.0);
    vec3 base = texture(u_tex, imageUv).rgb;
    float sweepPosition = fract(u_time * 0.095);
    float sweepDelta = (imageUv.x * 0.82 + imageUv.y * 0.18 - sweepPosition) * 15.0;
    float sweep = exp(-(sweepDelta * sweepDelta));
    float wave = 0.5 + 0.5 * sin(imageUv.y * 17.0 - u_time * 1.55
                                + noise(imageUv * 7.5) * 2.4);
    float ribbon = sweep * (0.16 + wave * 0.12 + u_bass * 0.10);
    float shimmer = pow(max(0.0, sin(imageUv.y * 31.0 - u_time * 2.0)), 12.0) * sweep;
    vec3 moved = base * (1.0 + ribbon * 0.55)
               + vec3(0.72, 0.82, 1.0) * ribbon
               + vec3(0.96, 0.94, 0.86) * shimmer * 0.08;
    vec3 backdrop = expandedArtworkBackdrop(contained.xy, texUv);
    float mask = 1.0 - smoothstep(-0.002, 0.004, contained.z);
    outColor = vec4(mix(backdrop, clamp(moved, 0.0, 1.0), mask), 1.0);
    return;
  }

  if (u_mode == 2) {
    // ALIVE: a restrained, seamless internal flow distorts the texture field
    // inside the fixed cover boundary. The outer artwork never translates.
    vec4 contained = fitContainUv(texUv, u_res, u_imgSize, 0.995);
    vec2 baseUv = clamp(contained.xy, 0.0, 1.0);
    float gx = luma(texture(u_tex, clamp(baseUv + vec2(px.x * 3.0, 0.0), 0.0, 1.0)).rgb)
             - luma(texture(u_tex, clamp(baseUv - vec2(px.x * 3.0, 0.0), 0.0, 1.0)).rgb);
    float gy = luma(texture(u_tex, clamp(baseUv + vec2(0.0, px.y * 3.0), 0.0, 1.0)).rgb)
             - luma(texture(u_tex, clamp(baseUv - vec2(0.0, px.y * 3.0), 0.0, 1.0)).rgb);
    float flowNoise = noise(baseUv * 4.0 + vec2(u_time * 0.07, -u_time * 0.05));
    vec2 tangent = vec2(-gy, gx) * 1.35
                 + vec2(cos(flowNoise * 6.283), sin(flowNoise * 6.283)) * 0.22;
    float strength = 0.012 + u_bass * 0.009 + u_mid * 0.006;
    float phaseA = fract(u_time * 0.12);
    float phaseB = fract(phaseA + 0.5);
    float blend = abs(2.0 * phaseA - 1.0);
    vec2 uvA = clamp(baseUv - tangent * (phaseA * strength), 0.002, 0.998);
    vec2 uvB = clamp(baseUv - tangent * (phaseB * strength), 0.002, 0.998);
    vec3 alive = mix(texture(u_tex, uvA).rgb, texture(u_tex, uvB).rgb, blend);
    float lightSweep = pow(max(0.0, sin((baseUv.x + baseUv.y) * 2.7 - u_time * 0.55) * 0.5 + 0.5), 5.0);
    alive += sampleBlurred(baseUv, 0.009) * lightSweep * (0.045 + u_bass * 0.05);
    vec3 backdrop = expandedArtworkBackdrop(contained.xy, texUv);
    float mask = 1.0 - smoothstep(-0.002, 0.004, contained.z);
    outColor = vec4(mix(backdrop, clamp(alive, 0.0, 1.0), mask), 1.0);
    return;
  }

  if (u_mode == 3) {
    // OIL PAINT: fill the display edge-to-edge while preserving source aspect ratio.
    // The slow moving light plays across the impasto, not the painted subject.
    vec2 imageUv = clamp(fitCoverUv(texUv, u_res, u_imgSize), 0.002, 0.998);
    vec3 oil = renderOilPaint(imageUv, 1.0 / max(u_imgSize, vec2(64.0)), u_time);
    outColor = vec4(oil, 1.0);
    return;
  }

  if (u_mode == 5) {
    // CANVAS: a seamless procedural motion pass. The cover stays fixed while
    // soft stage lights and a narrow diagonal highlight travel within its edges.
    vec4 contained = fitContainUv(texUv, u_res, u_imgSize, 0.995);
    vec2 imageUv = clamp(contained.xy, 0.0, 1.0);
    vec3 base = texture(u_tex, imageUv).rgb;
    float loopPhase = fract(u_time * 0.055);
    float diagonal = imageUv.x * 0.72 + imageUv.y * 0.28;
    float beam = exp(-pow((diagonal - loopPhase) * 10.5, 2.0));
    float ambient = 0.5 + 0.5 * sin(imageUv.y * 9.0 - u_time * 0.42
                                  + noise(imageUv * 5.5) * 1.3);
    float glow = beam * (0.12 + ambient * 0.09 + u_bass * 0.07);
    float grain = (noise(imageUv * u_imgSize * 0.035 + vec2(u_time * 0.01)) - 0.5) * 0.012;
    vec3 cinematic = base * (1.0 + glow * 0.32) + vec3(0.82, 0.88, 1.0) * glow;
    cinematic += vec3(grain);
    vec3 backdrop = expandedArtworkBackdrop(contained.xy, texUv);
    float mask = 1.0 - smoothstep(-0.002, 0.004, contained.z);
    outColor = vec4(mix(backdrop, clamp(cinematic, 0.0, 1.0), mask), 1.0);
    return;
  }

  // CRUMPLED PAPER: map the whole image to a folded sheet. Voronoi creases
  // produce connected ridges, facet shadows and paper tooth under fixed light.
  vec4 contained = fitContainUv(texUv, u_res, u_imgSize, 0.995);
  vec2 imageUv = clamp(contained.xy, 0.002, 0.998);
  vec3 source = texture(u_tex, imageUv).rgb;

  float foldHeight = paperFoldHeight(imageUv);
  vec2 foldGradient = vec2(dFdx(foldHeight), dFdy(foldHeight));
  vec2 paperWarp = clamp(imageUv + foldGradient * 0.0012, 0.002, 0.998);
  source = texture(u_tex, paperWarp).rgb;
  vec3 paperNormal = normalize(vec3(-foldGradient * 145.0, 1.0));
  vec3 paperLight = normalize(vec3(-0.64, 0.73, 0.62));
  float diffuse = max(0.0, dot(paperNormal, paperLight));
  float ridge = smoothstep(0.72, 1.02, foldHeight);
  float valley = 1.0 - smoothstep(0.08, 0.33, foldHeight);
  float fibre = noise(imageUv * u_imgSize * 0.72) - 0.5;
  float fineFibre = noise(imageUv * u_imgSize * 1.8) - 0.5;
  vec3 paperTint = mix(source, vec3(0.93, 0.90, 0.83), 0.065);
  vec3 folded = paperTint * (0.46 + diffuse * 0.70 - valley * 0.28);
  folded += vec3(1.0, 0.98, 0.90) * ridge * 0.18;
  folded += vec3((fibre * 0.045) + (fineFibre * 0.016));
  vec3 backdrop = expandedArtworkBackdrop(contained.xy, texUv);
  float mask = 1.0 - smoothstep(-0.002, 0.004, contained.z);
  outColor = vec4(mix(backdrop, clamp(folded, 0.0, 1.0), mask), 1.0);
}`;

export function CoverArtWallpaperEffect({
  artworkDataUrl,
  styleMode,
  reducedMotion = false,
  suspended = false,
  targetFps = 60,
}: CoverArtWallpaperEffectProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [fallbackMode, setFallbackMode] = useState(false);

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
      const id = window.setTimeout(() => setFallbackMode(true), 0);
      return () => window.clearTimeout(id);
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
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    let imgW = 1;
    let imgH = 1;
    let imageReady = false;
    let disposed = false;
    let rafId = 0;

    const img = new Image();
    img.onload = () => {
      if (disposed) return;
      setFallbackMode(false);
      imgW = Math.max(1, img.naturalWidth || 1);
      imgH = Math.max(1, img.naturalHeight || 1);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.generateMipmap(gl.TEXTURE_2D);
      imageReady = true;
    };
    img.onerror = () => {
      if (!disposed) setFallbackMode(true);
    };
    img.src = artworkDataUrl;

    const uTex = gl.getUniformLocation(program, "u_tex");
    const uRes = gl.getUniformLocation(program, "u_res");
    const uImg = gl.getUniformLocation(program, "u_imgSize");
    const uTime = gl.getUniformLocation(program, "u_time");
    const uBass = gl.getUniformLocation(program, "u_bass");
    const uMid = gl.getUniformLocation(program, "u_mid");
    const uMode = gl.getUniformLocation(program, "u_mode");

    const resize = () => {
      const parent = canvas.parentElement;
      const w = parent?.clientWidth || window.innerWidth || 1280;
      const h = parent?.clientHeight || window.innerHeight || 720;
      // Use a 1920px long-edge backing store by default; CSS scales it to the monitor.
      const size = getWallpaperCanvasSize(w, h, window.devicePixelRatio || 1);
      canvas.width = size.width;
      canvas.height = size.height;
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
    let lastFrameMs = 0;
    const frameIntervalMs = getWallpaperFrameInterval(
      styleMode === "oil-paint" ? Math.min(targetFps, 30) : targetFps,
    );

    const render = (now: number) => {
      if (disposed) return;
      if (lastFrameMs > 0 && now - lastFrameMs < frameIntervalMs - 0.5) {
        rafId = requestAnimationFrame(render);
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      lastFrameMs = now;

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
        gl.uniform1i(uMode, wallpaperStyleToShaderMode(styleMode));

        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }

      const needsContinuous =
        !imageReady ||
        (!reducedMotion &&
          !suspended &&
          (styleMode === "moving-cover" || styleMode === "animated-cover" || styleMode === "oil-paint" || styleMode === "canvas"));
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
  }, [artworkDataUrl, styleMode, reducedMotion, suspended, targetFps]);

  if (styleMode === "none" || !artworkDataUrl) {
    return null;
  }

  if (fallbackMode) {
    const fallbackFilter =
      styleMode === "oil-paint"
        ? "saturate(1.55) contrast(1.2) sepia(0.12)"
        : styleMode === "crumpled-paper"
          ? "saturate(0.78) contrast(1.16) sepia(0.16)"
          : "none";

    return (
      <div className="pointer-events-none absolute inset-0 overflow-hidden bg-black">
        <style>{`
          @keyframes atmos-cover-sweep {
            0% { transform: translate3d(-115%, 0, 0) skewX(-14deg); opacity: 0.12; }
            45% { opacity: 0.8; }
            100% { transform: translate3d(115%, 0, 0) skewX(-14deg); opacity: 0.12; }
          }
          @keyframes atmos-cover-alive {
            0%, 100% { transform: translate3d(-1.2%, 0.5%, 0) scale(1); opacity: 0.18; }
            50% { transform: translate3d(1.2%, -0.5%, 0) scale(1.025); opacity: 0.48; }
          }
        `}</style>
        <img
          src={artworkDataUrl}
          alt=""
          className={"h-full w-full " + (styleMode === "oil-paint" ? "object-cover" : "object-contain")}
          style={{ filter: fallbackFilter }}
        />

        {styleMode === "moving-cover" && (
          <div
            aria-hidden="true"
            className="absolute inset-y-0 left-0 w-[42%]"
            style={{
              background: "linear-gradient(90deg, transparent, rgba(226,236,255,0.28), rgba(255,255,255,0.08), transparent)",
              animation: "atmos-cover-sweep 5.5s ease-in-out infinite",
              mixBlendMode: "screen",
            }}
          />
        )}

        {styleMode === "animated-cover" && (
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              background: "radial-gradient(ellipse at 38% 42%, rgba(210,224,255,0.24), transparent 44%), linear-gradient(125deg, transparent 30%, rgba(255,255,255,0.10) 48%, transparent 64%)",
              animation: "atmos-cover-alive 7s ease-in-out infinite",
              mixBlendMode: "screen",
            }}
          />
        )}

        {styleMode === "oil-paint" && (
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              opacity: 0.26,
              mixBlendMode: "soft-light",
              backgroundImage: "repeating-linear-gradient(24deg, rgba(255,245,218,0.25) 0px, rgba(255,245,218,0.25) 1px, transparent 1px, transparent 7px), repeating-linear-gradient(112deg, rgba(24,18,12,0.18) 0px, rgba(24,18,12,0.18) 1px, transparent 1px, transparent 9px)",
            }}
          />
        )}

        {styleMode === "crumpled-paper" && (
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              opacity: 0.42,
              mixBlendMode: "soft-light",
              backgroundImage: "radial-gradient(ellipse at 18% 22%, rgba(255,255,255,0.42), transparent 24%), radial-gradient(ellipse at 76% 31%, rgba(18,14,10,0.34), transparent 28%), radial-gradient(ellipse at 42% 76%, rgba(255,255,255,0.3), transparent 23%), linear-gradient(32deg, transparent 47%, rgba(20,16,12,0.42) 49%, rgba(255,255,255,0.28) 51%, transparent 54%), linear-gradient(148deg, transparent 46%, rgba(20,16,12,0.3) 48%, rgba(255,255,255,0.24) 50%, transparent 53%)",
            }}
          />
        )}
      </div>
    );
  }

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[1] h-full w-full"
    />
  );
}
