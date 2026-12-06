import { useEffect, useMemo, useRef, useState } from "react";
import { getLatestAudioFeatures } from "@/lib/audioFeatureBus";
import { getCoverUvScale, getRenderSurfaceSize } from "@/lib/coverArtSizing";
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
uniform vec2 u_coverScale;
uniform float u_time;
uniform float u_bass;
uniform float u_mid;
uniform int u_mode; // 0=fill, 1=moving-fill, 2=animated-fill, 3=crumpled-paper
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

// Aspect-preserving cover mapping. Excess source edges are cropped to fill the display.
vec2 fitCoverUv(vec2 uv) {
  return (uv - 0.5) * u_coverScale + 0.5;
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

void main() {
  vec2 texUv = vec2(v_uv.x, 1.0 - v_uv.y);
  vec2 px = 1.0 / max(vec2(64.0), u_res);
  vec2 activeDirection = u_autoDirection > 0.5
    ? normalize(vec2(cos(u_time * 0.13), sin(u_time * 0.17)))
    : u_direction;
  vec2 coverUv = fitCoverUv(texUv);

  if (u_mode == 0) {
    // Fill the complete Full-HD surface. Crop excess edges; never stretch or letterbox.
    outColor = vec4(texture(u_tex, clamp(coverUv, 0.002, 0.998)).rgb, 1.0);
    return;
  }

  if (u_mode == 1) {
    // Gentle directional pan across a continuously full-bleed cover image.
    vec2 pan = activeDirection * sin(u_time * 0.18) * 0.006;
    vec2 panVelocity = activeDirection * (0.006 * 0.18 * cos(u_time * 0.18));
    vec2 movingUv = fitCoverUv(texUv - pan);
    outColor = vec4(sampleMotionBlur(movingUv, panVelocity * (u_motionBlur * 16.0)), 1.0);
    return;
  }

  if (u_mode == 2) {
    // Atmos Flow: animate the full-bleed artwork internally without exposing empty edges.
    vec2 baseUv = coverUv;
    float gx = luma(texture(u_tex, clamp(baseUv + vec2(px.x * 3.0, 0.0), 0.002, 0.998)).rgb)
             - luma(texture(u_tex, clamp(baseUv - vec2(px.x * 3.0, 0.0), 0.002, 0.998)).rgb);
    float gy = luma(texture(u_tex, clamp(baseUv + vec2(0.0, px.y * 3.0), 0.002, 0.998)).rgb)
             - luma(texture(u_tex, clamp(baseUv - vec2(0.0, px.y * 3.0), 0.002, 0.998)).rgb);

    float nFlow = noise(baseUv * 3.5 + vec2(u_time * 0.08, -u_time * 0.06)) - 0.5;
    vec2 tangent = vec2(-gy, gx) * 1.4 + vec2(cos(nFlow * 6.283), sin(nFlow * 6.283)) * 0.14 + activeDirection * 0.12;
    float flowStrength = 0.022 + u_bass * 0.02 + u_mid * 0.012;

    float p0 = fract(u_time * 0.14);
    float p1 = fract(p0 + 0.5);
    float blend = abs(2.0 * p0 - 1.0);
    vec2 uvA = clamp(baseUv - tangent * (p0 * flowStrength), 0.002, 0.998);
    vec2 uvB = clamp(baseUv - tangent * (p1 * flowStrength), 0.002, 0.998);
    vec2 flowVelocity = tangent * flowStrength * 4.0;
    vec3 colA = sampleMotionBlur(uvA, flowVelocity * u_motionBlur);
    vec3 colB = sampleMotionBlur(uvB, flowVelocity * u_motionBlur);
    vec3 alive = mix(colA, colB, blend);

    float sweep = pow(max(0.0, sin((v_uv.x + v_uv.y) * 2.4 - u_time * 0.65) * 0.5 + 0.5), 4.0);
    vec3 aura = sampleBlurred(baseUv, 0.012);
    alive = mix(alive, alive + aura * 0.14, sweep * (0.18 + u_bass * 0.22));
    alive = mix(alive, u_tint, sweep * 0.035);
    outColor = vec4(clamp(alive, 0.0, 1.0), 1.0);
    return;
  }

  // Crumpled paper remains available, applied across the full-bleed image.
  float crease1 = noise(v_uv * vec2(7.0, 5.0));
  float crease2 = noise(v_uv * vec2(15.0, 13.0) + 4.2);
  vec2 distort = vec2(crease1 - 0.5, crease2 - 0.5) * 0.018;
  vec3 base = texture(u_tex, clamp(coverUv + distort, 0.002, 0.998)).rgb;
  float fold = abs(crease1 - 0.5) * 2.0;
  float paperShade = 0.85 + fold * 0.28 - (crease2 - 0.5) * 0.14;
  vec3 paper = clamp(base * paperShade, 0.0, 1.0);
  outColor = vec4(paper, 1.0);
}
`;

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
    case "crumpled-paper":
      return 3;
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

    const deferFallback = () => {
      const id = window.setTimeout(() => setFallbackMode(true), 0);
      return () => window.clearTimeout(id);
    };

    const compile = (type: number, src: string) => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.error("Atmos cover-art shader compilation failed:", gl.getShaderInfoLog(shader));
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
      console.error("Atmos cover-art shader program failed to link:", gl.getProgramInfoLog(program));
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return deferFallback();
    }

    const vbo = gl.createBuffer();
    const tex = gl.createTexture();
    if (!vbo || !tex) {
      if (vbo) gl.deleteBuffer(vbo);
      if (tex) gl.deleteTexture(tex);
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
    img.onerror = () => {
      if (!disposed) {
        console.error("Atmos cover-art image could not be decoded; switching to the CSS fallback.");
        setFallbackMode(true);
      }
    };
    img.src = artworkDataUrl;

    const uTex = gl.getUniformLocation(program, "u_tex");
    const uRes = gl.getUniformLocation(program, "u_res");
    const uCoverScale = gl.getUniformLocation(program, "u_coverScale");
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
      // Preserve the screen aspect ratio while capping GPU work at 1920×1080.
      const renderSize = getRenderSurfaceSize(w, h, deviceDpr);
      canvas.width = renderSize.width;
      canvas.height = renderSize.height;
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    resize();
    window.addEventListener("resize", resize);
    const resizeObserver =
      typeof ResizeObserver !== "undefined" && canvas.parentElement
        ? new ResizeObserver(resize)
        : null;
    if (canvas.parentElement) resizeObserver?.observe(canvas.parentElement);

    const onContextLost = (event: Event) => {
      event.preventDefault();
      if (!disposed) {
        console.error("Atmos cover-art WebGL context was lost; switching to the CSS fallback.");
        setFallbackMode(true);
      }
    };
    canvas.addEventListener("webglcontextlost", onContextLost);

    const startMs = performance.now();
    let smoothBass = 0;
    let smoothMid = 0;
    let lastTs = startMs;
    const minFrameMs =
      qualityProfile === "power-saver"
        ? 1000 / 24
        : qualityProfile === "high-performance"
          ? 1000 / 60
          : 1000 / 45;
    let lastDrawMs = 0;

    const render = (now: number) => {
      if (disposed) return;

      const needsContinuous =
        !imageReady ||
        (!reducedMotion &&
          !suspended &&
          (styleMode === "moving-cover" || styleMode === "animated-cover"));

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
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.uniform1i(uTex, 0);
        gl.uniform2f(uRes, canvas.width, canvas.height);
        const coverScale = getCoverUvScale(canvas.width, canvas.height, imgW, imgH);
        gl.uniform2f(uCoverScale, coverScale[0], coverScale[1]);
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
        gl.uniform2f(uDirection, directionVector[0], directionVector[1]);
        gl.uniform1f(uAutoDirection, motionDirection === "auto" ? 1 : 0);
        gl.uniform3f(uTint, tintRgb[0], tintRgb[1], tintRgb[2]);

        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }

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
      canvas.removeEventListener("webglcontextlost", onContextLost);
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
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-black/10" />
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
