# Project Atmos — GPU Rendering & Performance Architecture

> **Provisional Name Notice:** *Atmos* is a provisional internal project name pending commercial clearance.

---

## 1. Rendering Pipeline & Backend Selection

Atmos preserves native WebView2 hardware acceleration (never passing GPU-disabling Chromium flags) and selects the best rendering backend at runtime via [`hardwareCapabilities.ts`](../src/lib/hardwareCapabilities.ts) and [`SceneEngineController.ts`](../src/features/scenes/gpu/SceneEngineController.ts):

1. **WebGL2 Primary GPU Baseline (`WebGL2SceneBackend`)**
   - Uses GLSL ES 3.00 (`#version 300 es`) procedural shaders and point-sprite particle fields.
   - **Zero-VBO Fullscreen Triangle (`gl_VertexID`):** Renders atmospheric backdrop gradients, domain-warped FBM fluid advection, aurora interference curtains, acoustic wave rings, vignette framing, and 8-bit luminance dithering (eliminating OLED gradient banding) in a single fullscreen pass without diagonal seam overdraw.
   - **Static GPU Particle Buffers:** Pre-allocates static `ARRAY_BUFFER` attributes (`a_seed`, `a_motion`) once per buffer size growth and drives all curl-noise motion, depth parallax, bokeh sizing, and audio bass radial displacement purely inside the vertex/fragment shaders (`drawArrays(gl.POINTS, ...)`). Skips the particle pass entirely on static `Still`.
   - **Reusable Spectrum Texture (`64x1` `R8`):** Uploads WASAPI/FFT waveform energy to the GPU via `gl.texSubImage2D` into a pre-allocated texture and typed `Uint8Array(64)` with zero per-frame allocations.
   - **Smooth Palette & Scene Transitions:** Interpolates theme colors, album-art extracted palettes, and crossfading scenes (`u_sceneFrom` -> `u_sceneTo` via smoothstep `u_sceneMix`) on existing GPU shader programs without recompiling shaders or dropping buffers.
   - **Explicit Cleanup & Context Loss Recovery:** Handles `webglcontextlost` / `webglcontextrestored` listeners and deletes programs, VAOs, VBOs, and textures in `dispose()`.
2. **Optional WebGPU Evaluation (`probeWebGPUSupport`)**
   - Safely probes `navigator.gpu?.requestAdapter()` without throwing or blocking startup when unavailable.
   - Exposed diagnostically in hardware capabilities and Settings (`WebGPU Ready` when an adapter is present). Scene execution continues on the ubiquitous WebGL2 backend for maximum driver stability across Windows 10/11 GPUs and headless test environments.
3. **Graceful Canvas 2D Fallback (`renderSceneFrame`)**
   - Automatically engages if WebGL2 context initialization fails or is unavailable (e.g., restricted environments or unit tests).

---

## 2. React-Isolated State & Zero-Render Audio Streaming

Atmos strictly separates application state from render-loop state:

- **`audioFeatureBus` (`src/lib/audioFeatureBus.ts`):** Native Rust `atmos://audio-features` events (~40 Hz from `rustfft` + WASAPI loopback) are published directly to `SceneEngineController` and the `PulsePage` visualizer canvas without calling root React `setState`.
- **Throttled UI Meters:** Only tiny isolated leaf widgets (`PulseSpectrumMeters`, `AudioWaveformContent`) subscribe at throttled ~75–80 ms UI intervals, eliminating full-tree React reconciliation during audio reactivity.
- **Elapsed-Time Pacing (`requestAnimationFrame`):** All shader and particle motion advances by clamped delta time (`dt <= 0.05s`) rather than frame counters, paired with phase-locked frame deadline scheduling so `30` / `60` FPS targets do not quantize awkwardly on 120 Hz or 144 Hz displays.

---

## 3. Adaptive Quality Profiles

Configured in **Settings -> Quality** (persisted in SQLite with automatic backward-compatible migration default `auto`):

| Profile | Target Frame Rate | DPR Cap | FBM Shader Octaves | Particle Budget | Parallax & Glow | GPU Hint |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`auto`** | Hardware detected (`power-saver`, `balanced`, or `high-performance`) | Auto | Auto | Auto | Auto | Adaptive |
| **`power-saver`** | 30 FPS | 1.0x | 2 | 42 | Disabled | `low-power` |
| **`balanced`** | 60 FPS | 1.5x | 3 | 96 | Enabled | `high-performance` |
| **`high-performance`** | Monitor refresh (`60` / `120` / `144` Hz) | 1.5x (iGPU) / 2.0x (dGPU) | 4 | 180 | Enabled | `high-performance` |

Auto-detection downgrades cleanly to `power-saver` when software rasterizers (`SwiftShader`, `llvmpipe`, `Basic Render Driver`) or low-core/memory environments are detected, and scales `high-performance` only when a high-refresh monitor (`>= 105 Hz`) is paired with capable hardware.

---

## 4. Intelligent Resource & Power Management

- **Window & Tray Suspension:** Rust emits `atmos://window-visibility` on minimize, hide-to-tray, focus change, and Companion show/hide; combined with `document.visibilityState`, `SceneEngineController` immediately cancels `requestAnimationFrame` when hidden/minimized and freezes scene clocks until restored.
- **Static Scene / Reduced-Motion Zero-Loop Exit:** Under `reducedMotion` or non-audio-reactive `Still` (once initial transition completes), `SceneEngineController` draws one crisp frame on parameter changes and stops scheduling `requestAnimationFrame` entirely.
- **Pulse Off Zero-Polling:** When audio capture is disabled, WASAPI loopback capture is stopped in Rust and `PulsePage` draws its static baseline once with no active loop.
- **Idle Motion Softening:** After 45 seconds without pointer interaction or active audio playback, motion velocity smoothly scales down (`idleFactor -> 0.35`) to reduce GPU duty cycle, resuming immediately on interaction or audio signal.

---

## 5. Measured Benchmark Results & Honest Limitations

Measured using the built-in benchmark harness (`?benchmark=1` via `BenchmarkView.tsx` and `benchmark.ts`) inside Microsoft Edge (Chromium / ANGLE Direct3D11 backend — matching Windows WebView2) on an AMD Radeon integrated GPU (`ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001636) Direct3D11 vs_5_0 ps_5_0, D3D11)`, `amd gcn-5` WebGPU adapter, 16 logical CPUs, 8 GB RAM):

### Run 1 — Monitor 60 Hz Standard Vsync

| Scene | Resolution | Quality Profile | Target FPS | Measured Avg FPS | p50 / p95 Frame (ms) | Dropped Frames | JS Heap (MB) | Cold / Warm Init (ms) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `drift` | 1280x720 | `power-saver` | 30 | 30.0 | 34.7 / 34.9 | 0 | 2.70 | 1238.0 (cold PSO) |
| `drift` | 1280x720 | `balanced` | 60 | 60.1 | 14.0 / 20.9 | 0 | 3.00 | 16.2 |
| `drift` | 1280x720 | `high-performance` | 60 | 60.1 | 14.0 / 20.9 | 0 | 2.99 | 13.8 |
| `aurora` | 1920x1080 | `balanced` | 60 | 60.1 | 14.0 / 21.1 | 0 | 2.66 | 15.9 |
| `aurora` | 1920x1080 | `high-performance` | 60 | 60.1 | 14.0 / 21.0 | 0 | 3.01 | 12.5 |
| `focus` | 1280x720 | `balanced` | 60 | 60.1 | 14.0 / 21.0 | 0 | 3.37 | 12.9 |
| `pulse` (live 40 Hz audio) | 1280x720 | `balanced` | 60 | 60.1 | 13.9 / 20.9 | 0 | 3.38 | 10.9 |
| `pulse` (live 40 Hz audio) | 1920x1080 | `high-performance` | 60 | 60.1 | 14.0 / 20.9 | 0 | 3.14 | 11.9 |

- **Static / Reduced-Motion Check:** Verified `stillEnteredStaticPause: true`, `reducedMotionEnteredStaticPause: true`, and `glErrorsDetected: 0`.
- **144 Hz Display Timing Run:** On a benchmark run where refresh sampling resolved `144 Hz`, `high-performance` scaled cleanly to **144.0 FPS** (`p50: 6.9 ms`, `droppedFrames: 0` at 720p `drift`) and **141.7 FPS** (`p95: 7.2 ms`, 1 dropped frame at 1080p `pulse`), while `balanced` maintained **60.1 FPS** via phase-locked deadline pacing instead of stalling to 48 FPS due to vsync quantization.

### Known Hardware / Platform Caveats

- **Cold D3D11 Shader Compile (~1.2–1.6 s):** The very first WebGL2 shader compilation on a cold GPU cache incurs a ~1.2–1.6 s ANGLE HLSL compile delay once; subsequent scene initializations reuse compiled shaders in **10.9–16.2 ms**.
- **Integrated GPU 1080p+ @ 144 Hz Headroom:** To prevent integrated APUs from saturating command queues on high-DPI panels, `high-performance` automatically caps DPR to `1.5x` on non-discrete GPUs (`2.0x` on discrete NVIDIA/Radeon/Arc GPUs) and bounds procedural FBM octaves to `4`.
- **Optional WebGPU Path:** WebGPU adapter presence is probed and reported, while actual drawing remains on WebGL2 so custom shader visuals work consistently across all Windows WebView2 drivers without dual shader maintenance.
- **System Telemetry Scope:** Built-in unit/headless tests validate GPU object lifecycle, fallback paths, and frame-time telemetry in Edge (`Direct3D11`); exact power draw (`W`) on battery vs plugged-in states was not measured via hardware power meters.
