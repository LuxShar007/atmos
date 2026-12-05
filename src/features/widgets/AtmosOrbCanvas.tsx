import { useEffect, useRef, useState } from "react";
import { getLatestAudioFeatures } from "@/lib/audioFeatureBus";

interface AtmosOrbCanvasProps {
  accentHex?: string;
  highlightHex?: string;
  playing: boolean;
  reducedMotion: boolean;
  suspended?: boolean;
  size?: number;
}

function hexToRgbNorm(hex: string | undefined, fallback: [number, number, number]): [number, number, number] {
  if (!hex) return fallback;
  const clean = hex.replace("#", "").trim();
  if (clean.length !== 6) return fallback;
  const n = Number.parseInt(clean, 16);
  if (Number.isNaN(n)) return fallback;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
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

uniform float u_time;
uniform float u_bass;
uniform float u_mid;
uniform float u_playing;
uniform vec3 u_accent;
uniform vec3 u_highlight;

float wave(vec2 p, float t) {
  float w1 = sin(p.x * 5.2 + t * 1.45 + cos(p.y * 4.1 - t * 1.1));
  float w2 = cos(p.y * 6.4 - t * 1.25 + sin(p.x * 4.8 + t * 0.85));
  float w3 = sin((p.x + p.y) * 7.5 + t * 1.9);
  return (w1 + w2 * 0.8 + w3 * 0.5) / 2.3;
}

void main() {
  vec2 p = v_uv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) {
    discard;
  }

  // Spherical normal for crystal water refraction & Fresnel rim
  float z = sqrt(max(0.0, 1.0 - r * r));
  vec3 normal = normalize(vec3(p.x, p.y, z));

  float energy = 1.0 + u_bass * 0.9 + u_mid * 0.5 + u_playing * 0.25;
  float t = u_time * (0.75 + u_playing * 0.28);

  // Moving internal water caustics & liquid waves
  vec2 refracted = p * (0.82 - 0.14 * z) + normal.xy * 0.12;
  float h1 = wave(refracted * 1.25, t * energy);
  float h2 = wave(refracted * 2.1 + vec2(h1 * 0.35, -h1 * 0.25), -t * 0.9 * energy);
  float caustic = pow(clamp(0.5 + 0.5 * h2, 0.0, 1.0), 2.6);

  // Crystal-clear water body + subtle tinted liquid depth
  vec3 deepWater = mix(vec3(0.08, 0.12, 0.20), u_accent * 0.65, 0.45);
  vec3 liquidFlow = mix(deepWater, u_highlight, caustic * (0.58 + u_bass * 0.28));

  // Fresnel rim glow
  float fresnel = pow(1.0 - max(0.0, normal.z), 2.4);
  vec3 rimColor = mix(vec3(0.86, 0.94, 1.0), u_highlight, 0.45);

  // Specular glass droplet highlights (top-left primary + bottom-right bounce)
  vec3 lightDir1 = normalize(vec3(-0.45, 0.58, 0.68));
  vec3 viewDir = vec3(0.0, 0.0, 1.0);
  vec3 half1 = normalize(lightDir1 + viewDir);
  float spec1 = pow(max(0.0, dot(normal, half1)), 42.0);

  vec3 lightDir2 = normalize(vec3(0.55, -0.52, 0.55));
  vec3 half2 = normalize(lightDir2 + viewDir);
  float spec2 = pow(max(0.0, dot(normal, half2)), 20.0) * 0.38;

  vec3 color = liquidFlow * (0.68 + 0.32 * z)
    + rimColor * fresnel * 0.72
    + vec3(1.0) * (spec1 * 0.95 + spec2);

  // Crystal transparency: clearer in center, luminous at rim & caustics
  float alpha = clamp(0.66 + fresnel * 0.30 + caustic * 0.16 + spec1 * 0.24, 0.0, 0.98);
  float edgeAA = 1.0 - smoothstep(0.955, 1.0, r);

  outColor = vec4(color, alpha * edgeAA);
}`;

export function AtmosOrbCanvas({
  accentHex,
  highlightHex,
  playing,
  reducedMotion,
  suspended = false,
  size = 72,
}: AtmosOrbCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [contextGeneration, setContextGeneration] = useState(0);
  const livePropsRef = useRef({ accentHex, highlightHex, playing, reducedMotion, suspended, size });
  livePropsRef.current = { accentHex, highlightHex, playing, reducedMotion, suspended, size };
  const animationRef = useRef<{
    rafId: number;
    draw: ((nowMs: number) => void) | null;
  }>({ rafId: 0, draw: null });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let disposed = false;
    let contextLost = false;
    const onContextLost = (event: Event) => {
      event.preventDefault();
      contextLost = true;
      applyFallbackAppearance();
    };
    const onContextRestored = () => {
      if (!disposed) setContextGeneration((value) => value + 1);
    };
    canvas.addEventListener("webglcontextlost", onContextLost, false);
    canvas.addEventListener("webglcontextrestored", onContextRestored, false);

    const applyFallbackAppearance = () => {
      canvas.style.background = `radial-gradient(ellipse at 28% 20%, rgba(255,255,255,0.82) 0%, rgba(255,255,255,0.20) 11%, transparent 28%), radial-gradient(ellipse at 68% 78%, ${highlightHex ?? "rgba(190,180,255,0.72)"} 0%, transparent 42%), radial-gradient(circle at 48% 54%, ${accentHex ?? "rgba(82,110,170,0.84)"} 0%, rgba(12,18,34,0.9) 72%)`;
      canvas.style.boxShadow = "inset 0 0 0 1px rgba(255,255,255,0.42), inset 0 -9px 18px rgba(0,0,0,0.28)";
      canvas.style.borderRadius = "50%";
    };

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(size * dpr);
    canvas.height = Math.floor(size * dpr);

    const gl = canvas.getContext("webgl2", {
      alpha: true,
      antialias: true,
      premultipliedAlpha: false,
      powerPreference: "high-performance",
    });

    if (!gl) {
      // CSS remains visible on systems without WebGL2.
      applyFallbackAppearance();
      // Graceful 2D fallback if WebGL2 is unavailable
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const grad = ctx.createRadialGradient(size * 0.35, size * 0.3, 4, size * 0.5, size * 0.5, size * 0.5);
      grad.addColorStop(0, "rgba(255,255,255,0.85)");
      grad.addColorStop(0.5, highlightHex ?? "rgba(184,169,255,0.45)");
      grad.addColorStop(1, "rgba(255,255,255,0.12)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, size / 2 - 1, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    const compileShader = (type: number, source: string): WebGLShader | null => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, source);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        console.error("[Atmos Orb] WebGL shader compilation failed.", gl.getShaderInfoLog(sh));
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };

    const vs = compileShader(gl.VERTEX_SHADER, VERT_SRC);
    const fs = compileShader(gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      applyFallbackAppearance();
      return;
    }

    const program = gl.createProgram();
    if (!program) {
      applyFallbackAppearance();
      return;
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error("[Atmos Orb] WebGL program linking failed.", gl.getProgramInfoLog(program));
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      applyFallbackAppearance();
      return;
    }

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW,
    );

    const aPos = gl.getAttribLocation(program, "a_pos");
    const uTime = gl.getUniformLocation(program, "u_time");
    const uBass = gl.getUniformLocation(program, "u_bass");
    const uMid = gl.getUniformLocation(program, "u_mid");
    const uPlaying = gl.getUniformLocation(program, "u_playing");
    const uAccent = gl.getUniformLocation(program, "u_accent");
    const uHighlight = gl.getUniformLocation(program, "u_highlight");



    let lastFrameMs = 0;
    const startMs = performance.now();
    const animation = animationRef.current;

    const draw = (nowMs: number) => {
      const latest = livePropsRef.current;
      if (disposed || contextLost || gl.isContextLost()) {
        animation.rafId = 0;
        return;
      }
      if (document.visibilityState === "hidden" || latest.suspended) {
        animation.rafId = 0;
        return;
      }
      if (!latest.reducedMotion && nowMs - lastFrameMs < 1000 / 60) {
        animation.rafId = requestAnimationFrame(draw);
        return;
      }
      lastFrameMs = nowMs;
      const elapsed = latest.reducedMotion ? 1.2 : (nowMs - startMs) / 1000;
      const audio = getLatestAudioFeatures();

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

      gl.uniform1f(uTime, elapsed);
      gl.uniform1f(uBass, audio ? audio.bass : 0);
      gl.uniform1f(uMid, audio ? audio.mid : 0);
      const accentRgb = hexToRgbNorm(latest.accentHex, [0.56, 0.72, 1.0]);
      const highlightRgb = hexToRgbNorm(latest.highlightHex, [0.86, 0.92, 1.0]);
      gl.uniform1f(uPlaying, latest.playing ? 1 : 0);
      gl.uniform3f(uAccent, accentRgb[0], accentRgb[1], accentRgb[2]);
      gl.uniform3f(uHighlight, highlightRgb[0], highlightRgb[1], highlightRgb[2]);

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      if (!latest.reducedMotion && !latest.suspended) {
        animation.rafId = requestAnimationFrame(draw);
      } else {
        animation.rafId = 0;
      }
    };
    animation.draw = draw;

    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        cancelAnimationFrame(animation.rafId);
        animation.rafId = 0;
        return;
      }
      const latest = livePropsRef.current;
      if (latest.suspended || !animation.draw) return;
      if (latest.reducedMotion) {
        animation.draw(performance.now());
      } else if (!animation.rafId) {
        animation.rafId = requestAnimationFrame(animation.draw);
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      disposed = true;
      cancelAnimationFrame(animation.rafId);
      animation.rafId = 0;
      animation.draw = null;
      document.removeEventListener("visibilitychange", onVisibilityChange);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.removeEventListener("webglcontextrestored", onContextRestored);
      if (!gl.isContextLost()) {
        gl.deleteBuffer(buf);
        gl.deleteProgram(program);
        gl.deleteShader(vs);
        gl.deleteShader(fs);
      }
    };
  }, [size, contextGeneration]);

  // Suspend/resume the existing renderer without destroying its WebGL resources.
  useEffect(() => {
    const animation = animationRef.current;
    if (suspended || document.visibilityState === "hidden" || !animation.draw) {
      cancelAnimationFrame(animation.rafId);
      animation.rafId = 0;
      return;
    }
    if (reducedMotion) {
      cancelAnimationFrame(animation.rafId);
      animation.rafId = 0;
      animation.draw(performance.now());
      return;
    }
    if (!animation.rafId) {
      animation.rafId = requestAnimationFrame(animation.draw);
    }
  }, [accentHex, highlightHex, playing, reducedMotion, suspended, size, contextGeneration]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: `${size}px`, height: `${size}px` }}
      className="pointer-events-none block rounded-full"
    />
  );
}
