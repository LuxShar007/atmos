export const FULLSCREEN_VERTEX_SHADER = `#version 300 es
precision highp float;

out vec2 v_uv;

void main() {
  vec2 pos = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  v_uv = pos;
  gl_Position = vec4(pos * 2.0 - 1.0, 0.0, 1.0);
}
`;

export const BACKDROP_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 v_uv;
out vec4 outColor;

uniform vec2 u_resolution;
uniform float u_time;
uniform int u_sceneFrom;
uniform int u_sceneTo;
uniform float u_sceneMix;

uniform vec3 u_primary;
uniform vec3 u_secondary;
uniform vec3 u_tertiary;

uniform float u_intensity;
uniform float u_idleFactor;
uniform vec2 u_parallax;

uniform float u_audioBass;
uniform float u_audioMid;
uniform float u_audioHigh;
uniform float u_audioRms;

uniform int u_octaves;
uniform float u_glowEnabled;
uniform vec3 u_ripple;
uniform sampler2D u_spectrumTex;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);

  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));

  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p, int octaves) {
  float sum = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    if (i >= octaves) break;
    sum += amp * valueNoise(p);
    p = rot * p * 2.02 + vec2(7.13, 3.71);
    amp *= 0.5;
  }
  return sum;
}

vec3 baseCanvasColor() {
  return vec3(0.031, 0.031, 0.041);
}

vec3 renderDrift(vec2 uv, vec2 aspectUv) {
  float t = u_time * (0.14 + u_idleFactor * 0.06);
  vec2 p = aspectUv * 1.45 + u_parallax * 0.14;

  float n1 = fbm(p + vec2(t * 0.42, -t * 0.28), u_octaves);
  float n2 = fbm(p * 1.35 + vec2(-n1 * 0.9 - t * 0.25, n1 * 0.75 + t * 0.22), u_octaves);
  float field = smoothstep(0.18, 0.86, n1 * 0.55 + n2 * 0.55);

  float spot1 = exp(-dot(aspectUv - vec2(-0.35 + sin(t) * 0.16, 0.18 + cos(t * 0.8) * 0.14) - u_parallax * 0.09, aspectUv - vec2(-0.35 + sin(t) * 0.16, 0.18 + cos(t * 0.8) * 0.14) - u_parallax * 0.09) * 1.9);
  float spot2 = exp(-dot(aspectUv - vec2(0.38 + cos(t * 0.7) * 0.14, -0.22 + sin(t * 0.9) * 0.12) + u_parallax * 0.06, aspectUv - vec2(0.38 + cos(t * 0.7) * 0.14, -0.22 + sin(t * 0.9) * 0.12) + u_parallax * 0.06) * 2.3);

  float pulseGain = 1.0 + u_audioBass * 0.45 + u_audioRms * 0.22;
  vec3 col = baseCanvasColor();
  col += u_primary * (field * 0.28 + spot1 * 0.24) * u_intensity * pulseGain;
  col += u_secondary * (pow(field, 1.5) * 0.16 + spot2 * 0.20) * u_intensity * (1.0 + u_audioMid * 0.35);
  col += u_tertiary * (n2 * spot1 * 0.14 * u_glowEnabled) * u_intensity;

  float horizonGlow = smoothstep(0.0, 0.85, 1.0 - abs(uv.y - 0.52) * 1.7) * 0.05 * u_intensity;
  col += mix(u_primary, u_secondary, 0.4) * horizonGlow;
  return col;
}

vec3 renderAurora(vec2 uv, vec2 aspectUv) {
  float t = u_time * (0.20 + u_idleFactor * 0.08);
  vec2 p = aspectUv + u_parallax * 0.11;

  float warp = fbm(vec2(p.x * 1.2 + t * 0.25, p.y * 0.9 - t * 0.14), u_octaves);
  vec3 auroraAccum = vec3(0.0);

  for (int band = 0; band < 3; band++) {
    float fb = float(band);
    float centerY = 0.44 + fb * 0.10 + sin(p.x * (1.9 + fb * 0.55) + t * (0.85 + fb * 0.22) + warp * 3.1) * (0.11 + u_audioMid * 0.05);
    float dist = abs(uv.y - centerY);
    float ribbon = exp(-dist * (9.0 - fb * 1.4 - u_audioBass * 2.2));
    float shimmer = 0.70 + 0.30 * sin(p.x * (4.1 + fb * 1.3) - t * 0.95 + warp * 5.2 + fb * 1.9);
    vec3 bandColor = band == 0
      ? mix(u_primary, vec3(0.18, 0.83, 0.75), 0.48)
      : (band == 1 ? mix(u_secondary, u_tertiary, 0.5) : u_primary);
    auroraAccum += bandColor * ribbon * shimmer * (0.34 - fb * 0.06);
  }

  float nightSky = smoothstep(0.05, 0.95, uv.y) * 0.06;
  vec3 col = baseCanvasColor() + vec3(0.015, 0.022, 0.036) * nightSky;
  col += auroraAccum * u_intensity * (1.0 + u_audioRms * 0.38);
  col += u_secondary * auroraAccum * 0.28 * u_glowEnabled * u_audioHigh;
  return col;
}

vec3 renderStill(vec2 uv, vec2 aspectUv) {
  vec2 center = vec2(0.0, 0.06) + u_parallax * 0.03;
  float halo = exp(-dot(aspectUv - center, aspectUv - center) * 1.65);
  float horizon = exp(-pow((uv.y - 0.50) * 7.2, 2.0));
  float mist = fbm(aspectUv * 0.8 + vec2(u_time * 0.018, 0.0), min(3, u_octaves));

  vec3 col = baseCanvasColor();
  col += mix(u_primary, u_secondary, 0.45) * halo * 0.20 * u_intensity;
  col += u_secondary * horizon * 0.16 * u_intensity;
  col += u_tertiary * mist * 0.04 * u_intensity * u_glowEnabled;
  return col;
}

vec3 renderPulse(vec2 uv, vec2 aspectUv) {
  float t = u_time * 0.48;
  vec2 p = aspectUv + u_parallax * 0.12;
  float r = length(p);
  float angle = atan(p.y, p.x);

  float specCoord = clamp(r * 0.72, 0.02, 0.98);
  float spec = texture(u_spectrumTex, vec2(specCoord, 0.5)).r;
  float specAng = texture(u_spectrumTex, vec2(fract(angle / 6.2831853 + 0.5), 0.5)).r;

  float field = fbm(p * 1.7 + vec2(cos(angle) * u_audioMid * 0.3, t * 0.32), u_octaves);
  float waveSpeed = t * 1.45;
  float ring = sin(r * (11.0 + u_audioBass * 4.5) - waveSpeed + field * 2.4);
  float ringGlow = pow(max(0.0, ring), 3.0) * exp(-r * 1.75);

  float coreGlow = exp(-r * (2.6 - u_audioBass * 0.9)) * (0.30 + u_audioBass * 0.55 + u_audioRms * 0.25);
  float outerHalo = exp(-abs(r - (0.38 + u_audioBass * 0.12 + spec * 0.08)) * 11.5);

  vec3 col = baseCanvasColor();
  col += mix(u_primary, u_secondary, spec) * (coreGlow + field * 0.18) * u_intensity;
  col += mix(u_secondary, u_tertiary, specAng) * (ringGlow * (0.28 + spec * 0.48) + outerHalo * (0.16 + u_audioHigh * 0.34)) * u_intensity;
  col += u_primary * coreGlow * 0.22 * u_glowEnabled * u_intensity;
  return col;
}

vec3 renderNotorious(vec2 uv, vec2 aspectUv) {
  float t = u_time * (0.12 + u_idleFactor * 0.08);
  float energy = 1.0 + u_audioBass * 0.16 + u_audioRms * 0.10;
  vec2 p = aspectUv * vec2(1.12, 1.0) + u_parallax * 0.045;
  float warpA = fbm(p * 2.1 + vec2(t * 0.34, -t * 0.22), 4);
  float warpB = fbm(p * 3.4 + vec2(-t * 0.18, t * 0.27) + warpA * 0.65, 4);
  vec2 warped = p + vec2(warpA - 0.48, warpB - 0.5) * (0.34 + u_audioMid * 0.035);

  float contourField = fbm(warped * 3.1 + vec2(t * 0.10, -t * 0.08), 4);
  float contour = abs(fract(contourField * 8.0 + warpA * 0.8) - 0.5);
  float thinLine = 1.0 - smoothstep(0.018, 0.075, contour);
  float broadFlow = 1.0 - smoothstep(0.02, 0.22, abs(contourField - 0.48));
  float glint = pow(max(0.0, 1.0 - abs(contour - 0.035) * 22.0), 5.0);
  float edge = smoothstep(1.15, 0.28, length(aspectUv));

  vec3 chrome = mix(vec3(0.16, 0.15, 0.19), vec3(0.82, 0.79, 0.88), clamp(0.24 + thinLine * 0.72 + glint * 0.5, 0.0, 1.0));
  chrome = mix(chrome, vec3(0.50, 0.34, 0.48), clamp(warpA * 0.34, 0.0, 0.34));
  vec3 violet = vec3(0.43, 0.32, 0.78);
  vec3 crimson = vec3(0.24, 0.045, 0.085);

  float centerLens = exp(-dot(aspectUv * vec2(0.78, 1.05), aspectUv * vec2(0.78, 1.05)) * 1.15);
  float lensRim = exp(-abs(length(aspectUv * vec2(0.78, 1.05)) - (0.54 + (warpA - 0.5) * 0.12)) * 24.0);
  vec3 col = vec3(0.006, 0.005, 0.009);
  col += chrome * thinLine * (0.11 + broadFlow * 0.22) * u_intensity * energy;
  col += mix(violet, vec3(0.82, 0.78, 0.96), glint) * glint * 0.22 * u_intensity;
  col += crimson * broadFlow * (0.10 + u_audioBass * 0.07) * u_intensity;
  col += mix(u_secondary, vec3(0.82, 0.79, 0.90), 0.55) * lensRim * 0.20 * u_intensity;
  col += vec3(0.20, 0.13, 0.28) * centerLens * 0.025;
  col *= mix(0.58, 1.0, edge);
  return col;
}

vec3 renderFocus(vec2 uv, vec2 aspectUv) {
  vec2 keyPos = vec2(0.46, 0.34) + u_parallax * 0.04;
  float keyLight = exp(-dot(aspectUv - keyPos, aspectUv - keyPos) * 1.45);
  float softFill = exp(-dot(aspectUv - vec2(-0.55, -0.35), aspectUv - vec2(-0.55, -0.35)) * 1.8);
  float centerWeight = smoothstep(1.3, 0.15, length(aspectUv));

  vec3 col = vec3(0.029, 0.030, 0.037);
  col += mix(u_secondary, u_primary, 0.35) * keyLight * 0.15 * u_intensity;
  col += u_primary * softFill * 0.07 * u_intensity;
  col *= (0.78 + 0.22 * centerWeight);
  col += u_secondary * 0.02 * (uv.y * 0.5 + 0.5) * u_glowEnabled;
  return col;
}

vec3 evaluateScene(int mode, vec2 uv, vec2 aspectUv) {
  if (mode == 0) return renderDrift(uv, aspectUv);
  if (mode == 1) return renderAurora(uv, aspectUv);
  if (mode == 2) return renderStill(uv, aspectUv);
  if (mode == 3) return renderPulse(uv, aspectUv);
  if (mode == 4) return renderFocus(uv, aspectUv);
  return renderNotorious(uv, aspectUv);
}

void main() {
  float aspect = u_resolution.x / max(1.0, u_resolution.y);
  vec2 aspectUv = vec2((v_uv.x - 0.5) * aspect, v_uv.y - 0.5);

  vec3 color;
  if (u_sceneMix >= 0.999 || u_sceneFrom == u_sceneTo) {
    color = evaluateScene(u_sceneTo, v_uv, aspectUv);
  } else {
    float smoothMix = u_sceneMix * u_sceneMix * (3.0 - 2.0 * u_sceneMix);
    vec3 cFrom = evaluateScene(u_sceneFrom, v_uv, aspectUv);
    vec3 cTo = evaluateScene(u_sceneTo, v_uv, aspectUv);
    color = mix(cFrom, cTo, smoothMix);
  }

  // Interactive pointer shockwave bloom on click/drag
  if (u_ripple.z >= 0.0 && u_ripple.z < 1.6) {
    vec2 rippleAspect = vec2((u_ripple.x - 0.5) * aspect, u_ripple.y - 0.5);
    float d = length(aspectUv - rippleAspect);
    float radius = u_ripple.z * 0.85;
    float ring = exp(-abs(d - radius) * 26.0) * (1.0 - u_ripple.z / 1.6);
    float flash = exp(-d * 4.5) * max(0.0, 1.0 - u_ripple.z * 1.8) * 0.25;
    color += mix(u_primary, u_secondary, 0.5) * (ring * 0.34 + flash) * u_intensity;
  }

  // Subtle vignette framing for OLED depth
  float vig = smoothstep(1.38, 0.22, length(aspectUv * vec2(0.85, 1.0)));
  color *= mix(0.68, 1.0, vig);

  // Subtle 8-bit micro-dithering prevents banding on dark graphite gradients
  float dither = (hash21(gl_FragCoord.xy) - 0.5) / 255.0;
  color = clamp(color + dither, 0.0, 1.0);

  outColor = vec4(color, 1.0);
}
`;

export const PARTICLE_VERTEX_SHADER = `#version 300 es
precision highp float;

layout(location = 0) in vec4 a_seed;   // x0, y0, depth, phase
layout(location = 1) in vec2 a_motion; // vx, vy

uniform vec2 u_resolution;
uniform float u_dpr;
uniform float u_time;
uniform int u_sceneMode;
uniform float u_intensity;
uniform float u_idleFactor;
uniform vec2 u_parallax;

uniform float u_audioBass;
uniform float u_audioMid;
uniform float u_audioHigh;

uniform vec3 u_primary;
uniform vec3 u_secondary;
uniform vec3 u_tertiary;

out vec3 v_color;
out float v_alpha;

void main() {
  float depth = a_seed.z;
  float phase = a_seed.w;
  float motionRate = mix(0.28, 1.0, u_idleFactor);

  float speedBoost = 1.0;
  if (u_sceneMode == 1) {
    speedBoost = 1.15;
  } else if (u_sceneMode == 3) {
    speedBoost = 1.25 + u_audioBass * 1.8;
  } else if (u_sceneMode == 4) {
    speedBoost = 0.25;
  }

  vec2 basePos = fract(a_seed.xy + a_motion * u_time * motionRate * speedBoost);
  vec2 curlOffset = vec2(
    sin(u_time * 0.42 + phase + basePos.y * 5.2),
    cos(u_time * 0.36 + phase * 1.3 + basePos.x * 4.4)
  ) * (0.018 * depth);

  vec2 pos01 = fract(basePos + curlOffset + u_parallax * (0.018 * depth));

  if (u_sceneMode == 3 && (u_audioBass + u_audioMid) > 0.02) {
    vec2 fromCenter = pos01 - vec2(0.5);
    float dist = max(0.04, length(fromCenter));
    pos01 += (fromCenter / dist) * (u_audioBass * 0.032 * depth);
  }

  vec2 clip = pos01 * 2.0 - 1.0;
  gl_Position = vec4(clip, 0.0, 1.0);

  float sizeScale = (u_sceneMode == 4) ? 0.65 : 1.0;
  float audioSize = 1.0 + u_audioHigh * 0.42 + u_audioBass * 0.28;
  gl_PointSize = clamp((2.6 + depth * 7.2) * u_dpr * sizeScale * audioSize, 2.0, 22.0);

  float colorSelect = fract(phase * 0.6180339);
  v_color = mix(u_primary, mix(u_secondary, u_tertiary, step(0.65, colorSelect)), colorSelect);

  float pulseFade = 0.72 + 0.28 * sin(u_time * 0.9 + phase * 2.0);
  float sceneAlphaScale = (u_sceneMode == 4) ? 0.38 : (u_sceneMode == 2 ? 0.0 : 1.0);
  v_alpha = (0.14 + depth * 0.38) * pulseFade * u_intensity * sceneAlphaScale * (1.0 + u_audioMid * 0.45);
}
`;

export const PARTICLE_FRAGMENT_SHADER = `#version 300 es
precision mediump float;

in vec3 v_color;
in float v_alpha;
out vec4 outColor;

void main() {
  vec2 d = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(d, d);
  if (r2 > 1.0 || v_alpha <= 0.002) {
    discard;
  }
  float soft = exp(-r2 * 4.6) * (1.0 - r2);
  outColor = vec4(v_color * soft, soft * v_alpha);
}
`;
