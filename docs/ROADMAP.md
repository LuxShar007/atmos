# Project Atmos — Complete Development Roadmap

> **Provisional Product Name Notice:** *Atmos* is an internal provisional project name pending trademark and commercial clearance.
> **Core Principle:** The core desktop application is free forever (targeted license: MPL-2.0). Future optional ecosystem services stay strictly outside the core architecture.

---

## Milestone Overview

| Milestone | Phase | Primary Focus | Target State |
| --- | --- | --- | --- |
| **M0** | Foundation | Repo, Tauri 2, React + TS, Rust setup, Design System, Docs | Implemented |
| **M1** | Desktop Infrastructure | Main window, Companion window, Tray, SQLite settings, Typed IPC | Implemented |
| **M2** | Media Integration | Windows GSMTC media sessions, metadata, artwork, playback controls | Implemented |
| **M3** | Atmosphere Engine | Scene architecture, Drift, Aurora, Still, Pulse, Focus, transitions, palette extraction | Implemented |
| **M4** | Pulse Engine | Opt-in WASAPI loopback, FFT band analysis, waveform, reactive visuals | Implemented (Adapter + Engine) |
| **M5** | Personalization | Widget Engine, Scene Studio, `.atmos` theme format, SQLite, Personal Modes | Implemented (Core Slice) |
| **M6** | Public Beta | Installer packaging, hardware/Windows 10+11 matrix, security audit, release | Planned |
| **M7** | Community Ecosystem | Theme SDK, Widget SDK, marketplace, supporter membership, optional cloud sync | Planned |
| **Future** | Expansion | Licensed lyrics module, macOS/Linux platform adapters, WebGL scenes | Planned |

---

## MILESTONE 0 — FOUNDATION

### Objectives
Establish a clean, maintainable, cross-layer repository with verified Tauri 2 + React + TypeScript + Rust tooling, an Apple-inspired design system, and foundational documentation.

### Subtasks
- Initialize Git repository with strict `.gitignore` and MPL-2.0 license draft.
- Scaffold Vite + React 19 + TypeScript (strict mode) + Tailwind CSS v4 + Motion frontend.
- Scaffold Tauri 2 Rust crate (`src-tauri/`) with modular directory structure and window capabilities.
- Define design tokens (`src/styles/tokens.css`) for near-black backgrounds, deep graphite surfaces, electric violet accents, lavender highlights, typography, spacing, radii, shadows, and motion curves.
- Write initial `ROADMAP.md`, `ARCHITECTURE.md`, `PRIVACY.md`, `CONTRIBUTING.md`, `DEVELOPMENT.md`.

### Dependencies
- Node.js >= 20, npm >= 10, Rust stable toolchain (`rustc` >= 1.77.2), Microsoft WebView2 Runtime, Windows C++ / MinGW-w64 linker.

### Acceptance Criteria
- `npm run typecheck`, `npm run lint`, and `npm run build` succeed cleanly with zero `any` suppressions.
- `cargo check`, `cargo clippy -- -D warnings`, and `cargo fmt --check` pass.
- Design system primitives render crisply without placeholder chrome.

### Risks & Mitigations
- *Windows GNU vs MSVC toolchain differences:* Document `x86_64-pc-windows-msvc` as primary CI/release target and support `x86_64-pc-windows-gnu` (with `WebView2Loader.dll` bundling) when MSVC Build Tools are absent locally.

### Testing Requirements
- TypeScript compiler verification, ESLint ruleset validation, Cargo workspace check, CI workflow syntax check.

---

## MILESTONE 1 — DESKTOP INFRASTRUCTURE

### Objectives
Deliver native Windows multi-window desktop behavior, system tray controls, typed frontend-backend IPC, SQLite settings persistence, and clean application lifecycle management.

### Subtasks
- Configure primary `main` application window (`1240x800`, minimum `960x640`, dark theme) and secondary `companion` floating window (`decorations: false`, `transparent: true`, `skipTaskbar`, `alwaysOnTop`, non-focus-stealing defaults).
- Scope Tauri 2 capabilities separately for `main` (`capabilities/default.json`) and `companion` (`capabilities/companion.json`) with least privilege and strict CSP.
- Implement System Tray menu: *Open Atmos*, *Toggle Desktop Companion*, *Change Scene* submenu, *Enable/Disable Pulse*, and *Exit Atmos*.
- Implement SQLite persistence with versioned schema migrations (`src-tauri/src/storage/migrations.rs`).
- Build typed IPC commands and event emitters (`src/services/tauriBridge.ts` <-> `src-tauri/src/commands/`).
- Implement graceful shutdown ensuring capture threads and tray resources clean up cleanly.

### Dependencies
- Milestone 0 complete.

### Acceptance Criteria
- Closing the main window or toggling from the tray manages window visibility cleanly without orphan processes.
- Companion window opens/closes reliably, persists visibility/always-on-top preferences, and does not steal focus when toggled.
- Click-through remains disabled unless explicitly verified with safe OS hit-testing.

### Risks & Mitigations
- *WebView2 transparent window quirks on older Windows 10 GPUs:* Default companion surface to subtle translucent graphite with graceful fallback and configurable transparency.

### Testing Requirements
- Rust unit tests for SQLite migrations, settings round-trips, and state initialization.
- Manual/automated desktop window launch verification and tray menu inspection.

---

## MILESTONE 2 — MEDIA INTEGRATION

### Objectives
Integrate natively with Windows system media sessions so Atmos reflects live playback from Spotify, browsers, VLC, Apple Music, and other GSMTC-compatible players without ever fabricating track data.

### Subtasks
- Implement `platform/windows/media.rs` backed by `Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager`.
- Enumerate all active sessions, track the active session ID and source application ID (`SourceAppUserModelId`).
- Extract title, artist, album title, playback status, timeline position/duration (where reported), and playback capability flags (`Play`, `Pause`, `Next`, `Previous`).
- Retrieve and safely encode album artwork thumbnails (`IRandomAccessStreamReference`) as bounded base64 data URIs with size limits.
- Subscribe to session list changes, media property changes, and playback info updates, emitting `media-updated` events to both windows.
- Render explicit unavailable / idle states when no media player is active or when running outside Windows Tauri runtime.

### Dependencies
- Milestone 1 typed event pipeline; `windows` crate `Media_Control`, `Storage_Streams`, `Foundation_Collections` features.

### Acceptance Criteria
- Real playing media from Windows apps updates the Home, Atmosphere, Media, and Companion Widget UI automatically.
- Play/Pause/Next/Previous buttons appear/enable strictly according to session capability flags.
- Zero mock track data is shown in production UI.

### Risks & Mitigations
- *WinRT COM apartment / STA vs MTA threading:* Run GSMTC calls on a dedicated async/WinRT worker thread with clean channel commands and bounded retries.
- *Missing timeline updates from browsers:* Handle unavailable position/duration gracefully (`null`) instead of interpolating false progress.

### Testing Requirements
- Rust unit tests for media DTO mapping, capability flags, and thumbnail byte limits.
- Frontend component tests verifying unavailable-session rendering and capability-gated buttons.
- Live Windows test against an active browser/player media session.

---

## MILESTONE 3 — ATMOSPHERE ENGINE

### Objectives
Build the modular scene rendering system that gives Atmos its distinct visual identity with smooth transitions, performance controls, and album-art color harmony.

### Subtasks
- Design `SceneDefinition` and `SceneRenderer` abstractions (`src/features/scenes/`).
- Implement initial built-in scenes:
  1. **Drift** — slow-moving layered atmospheric particles with organic drift vectors.
  2. **Aurora** — flowing multi-band ribbons and subtle atmospheric luminance waves.
  3. **Still** — quiet, minimal ambient gradient field with subtle breathing grain.
  4. **Pulse** — music-reactive atmospheric field (connects smoothly to real Pulse features when active, calm baseline when idle).
  5. **Focus** — distraction-free low-contrast deep graphite workspace vignette.
- Implement smooth cross-fade scene transitions and configurable FPS cap (`60 FPS`, `30 FPS`) plus `reducedMotion` support.
- Build offscreen canvas album-art dominant palette extraction (`src/lib/colorExtractor.ts`) to optionally tint active scenes from real artwork.
- Persist selected scene and scene parameters to SQLite.

### Dependencies
- Milestone 1 persistence; Milestone 2 artwork stream (optional tinting).

### Acceptance Criteria
- Switching between Drift, Aurora, Still, Pulse, and Focus transitions smoothly with zero layout shift.
- Scene preferences survive app restarts via SQLite.
- `reducedMotion` immediately switches renderers to static/ultra-low-motion frames.

### Risks & Mitigations
- *High GPU/CPU draw on battery or integrated graphics:* Throttle `requestAnimationFrame` via frame budget accumulator, scale particle count to viewport area, and pause offscreen canvases when window is hidden/minimized.

### Testing Requirements
- Unit tests for scene registry validation, palette extraction clamping, and FPS throttling logic.
- Visual/runtime check of smooth rendering and frame pacing in WebView2.

---

## MILESTONE 4 — PULSE ENGINE

### Objectives
Deliver a local, opt-in, privacy-preserving real-time audio visualizer driven by Windows WASAPI loopback capture.

### Subtasks
- Implement Windows output endpoint enumeration and WASAPI loopback capture in `src-tauri/src/platform/windows/windows_audio.rs`.
- Enforce explicit opt-in default (`enabled: false` at launch) and clean start/stop lifecycle from UI or Tray.
- Implement local DSP pipeline (`src-tauri/src/audio/analyzer.rs`) using Hann windowing and `rustfft`:
  - Overall RMS intensity and peak level.
  - Sub-bass/Bass (`20–250 Hz`), Mid (`250–2500 Hz`), and High (`2500–16000 Hz`) band energies.
  - 64-bin downsampled waveform envelope.
- Discard raw PCM buffers immediately after each analysis frame; never record, persist, or upload samples.
- Stream compact `AudioFeatures` frames (`~30–60 Hz` throttled) over Tauri events when Pulse is running; emit zero frames when idle.
- Build Pulse Engine UI (`src/features/pulse/`) with explicit opt-in consent notice, endpoint picker, sensitivity & animation intensity sliders, live waveform, frequency meters, and reactive particle visualization.

### Dependencies
- Milestone 1 event stream & settings; `wasapi` / `windows` audio APIs; `rustfft`.

### Acceptance Criteria
- Pulse never captures audio until the user enables it.
- Disabling Pulse stops the capture thread and immediately clears active visualizer state.
- Audio visualization reflects real system playback only (flat/silent when muted or no audio plays, clearly labeled disabled when off).

### Risks & Mitigations
- *WASAPI loopback emits zero packets during silence:* Emit quiet decay/silence frames only while capture is explicitly enabled, keeping CPU usage near zero.
- *Format variations (44.1kHz/48kHz/96kHz, stereo/multichannel, float32/PCM16):* Normalize mix format dynamically per endpoint.

### Testing Requirements
- Rust unit tests for FFT frequency band separation (synthetic sine wave verification for bass, mid, high bins without needing audio hardware) and buffer discard / normalization invariants.
- Live Windows WASAPI loopback test verifying start, stop, device switch, and silent behavior.

---

## MILESTONE 5 — PERSONALIZATION

### Objectives
Enable users to personalize their desktop via modular floating widgets, Scene Studio theme customization, declarative `.atmos` theme packages, and Personal Modes.

### Subtasks
- Build Presence / Widget Engine (`src/features/widgets/`):
  - Initial widgets: *Now Playing*, *Album Artwork*, *Ambient Clock*, *Focus Timer*, *Audio Waveform*, *Scene Switcher*, *Personal Quote*.
  - Dragging, resizing, visibility toggles, individual widget settings, theme inheritance, and SQLite position/size persistence.
  - Isolated rendering inside both the preview canvas and the Desktop Companion window.
- Build Scene Studio (`src/features/studio/`):
  - Theme selector, accent color picker, typography selector, animation intensity, widget layout controls, and live preview.
  - Declarative `.atmos` JSON theme validator (`src-tauri/src/themes/validator.rs` + `src/lib/themeValidator.ts`) with strict schema validation and zero script execution.
  - Theme import/export commands persisted in SQLite (`imported_themes` metadata).
- Build Personal Modes (*Listening*, *Studying*, *Gaming*, *Working*, *Personal*) with per-mode scene, theme, and widget visibility presets and manual mode switching (plus optional playback-state auto-switch foundation).

### Dependencies
- Milestones 1–4.

### Acceptance Criteria
- Users can customize themes, drag/resize/toggle widgets, export/import `.atmos` packages, and switch Personal Modes with instant visual updates persisted in SQLite.
- Malformed or unsafe `.atmos` files (oversized payloads, invalid hex colors, script tags, unsupported fonts) are rejected with descriptive validation errors.

### Risks & Mitigations
- *Widget off-screen coordinates across multi-monitor DPI changes:* Clamp widget bounds safely inside available viewport coordinates.

### Testing Requirements
- Rust and TypeScript unit tests for `.atmos` theme validation (valid + adversarial payloads), SQLite widget/mode persistence, and mode switching.

---

## MILESTONE 6 — PUBLIC BETA

### Objectives
Harden Atmos for public open-source distribution on Windows 11 and Windows 10 with automated installers, compatibility checks, security auditing, and release automation.

### Subtasks
- Configure Tauri NSIS and MSI installer builds with proper code-signing pipeline hooks, icons, and `WebView2Loader.dll` handling (where GNU builds are used).
- Test compatibility matrix: Windows 11 (23H2/24H2+), Windows 10 (21H2/22H2), multi-DPI monitors, multiple audio output endpoints, Spotify/Chrome/Edge/VLC/Apple Music sessions.
- Conduct full security audit: Tauri capability boundaries, CSP verification, path traversal / import file validation, WASAPI resource release.
- Benchmark CPU, GPU, and RAM usage across 60 FPS, 30 FPS, reduced-motion, and minimized tray-only idle states.
- Prepare GitHub Releases workflow, issue templates, and user documentation.

### Dependencies
- Milestones 0–5 verified end-to-end.

### Acceptance Criteria
- Clean installer build produces working Windows `.exe` / `.msi` package.
- Idle tray-only RAM/CPU overhead remains minimal; active 60 FPS scene meets frame-time targets on baseline integrated GPUs.
- Security audit passes with zero critical or high findings.

### Risks & Mitigations
- *Windows Defender SmartScreen warnings on unsigned open-source binaries:* Document signing status clearly and verify clean SHA-256 checksums in release notes.

### Testing Requirements
- End-to-end smoke test on clean Windows VM, installer/uninstaller verification, resource leak soak tests.

---

## MILESTONE 7 — COMMUNITY ECOSYSTEM

### Objectives
Enable community creators and optional ecosystem extensions while keeping the core open-source application completely free and unencumbered.

### Subtasks
- Publish `@atmos/theme-sdk` schema, CLI validator, and starter templates under `packages/`.
- Document community theme submission repository and curated gallery index (strictly declarative `.atmos` packages).
- Design sandboxed Widget SDK specification (declarative layout + bounded telemetry-free host APIs; no arbitrary native execution).
- Architect optional external ecosystem boundaries (creator marketplace, supporter membership, optional encrypted cloud settings sync) outside the core desktop repository.

### Dependencies
- Milestone 6 Public Beta stability.

### Acceptance Criteria
- Third-party theme authors can scaffold, validate, and export `.atmos` packages offline using documented SDK tools.
- Core application functions identically with or without ecosystem sign-in.

### Risks & Mitigations
- *Supply-chain or malicious package uploads:* Enforce declarative-only schema validation and strict asset MIME/dimension checks.

### Testing Requirements
- Schema compatibility tests across theme format versions; SDK validator test suite.

---

## FUTURE MILESTONES

### Planned Expansions
1. **Licensed Lyrics Integration**
   - Synchronized line and word-level timing, floating companion lyrics widget, translation/transliteration rendering, and language-aware typography.
   - Strictly gated on legally licensed third-party lyrics API agreements; never scrape or bundle copyrighted lyrics.
2. **macOS Platform Adapter** (`src-tauri/src/platform/macos/`)
   - `MPNowPlayingInfoCenter` / MediaRemote integration, CoreAudio / ScreenCaptureKit audio tap, NSWindow vibrancy & space behavior.
3. **Linux Platform Adapter** (`src-tauri/src/platform/linux/`)
   - MPRIS2 D-Bus media integration, PipeWire/PulseAudio monitor loopback capture, Wayland/X11 layer-shell/compositor window handling.
4. **Additional Scene Types & WebGL Shaders**
   - Optional WebGL2 / WebGPU custom procedural shaders alongside Canvas 2D fallback.
5. **Expanded Customization Ecosystem**
   - Scheduled Personal Modes (time-of-day / focus triggers) and rich community widget packs.
