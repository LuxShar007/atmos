# Project Atmos — System Architecture

> **Provisional Name Notice:** *Atmos* is a provisional internal project name pending commercial clearance.

---

## 1. High-Level Overview

Atmos is a local-first Windows desktop application built with **Tauri 2**, **Rust**, **React 19**, **TypeScript**, **Tailwind CSS v4**, and **SQLite**.

The architecture enforces strict boundaries between:

1. **Presentation & Rendering Layer (`src/`)** — Design system, application screens, WebGL2 shader/particle visual effects engine (with Canvas 2D fallback and optional WebGPU adapter probing), floating widget layout engine, and Scene Studio.
2. **Typed IPC Boundary (`src/types/contracts.ts` <-> `src-tauri/src/commands/` & `events.rs`)** — Strongly typed command invocations and event streams with zero untyped `any` contracts.
3. **Domain Core (`src-tauri/src/`)** — OS-agnostic state, SQLite storage & migrations, `.atmos` theme validation, audio DSP feature extraction, media DTOs, widget layouts, and scene metadata.
4. **Platform Adapters (`src-tauri/src/platform/windows/`)** — Isolated Windows API integrations (`GlobalSystemMediaTransportControlsSessionManager`, WASAPI loopback capture, Win32 window behavior).

```
┌─────────────────────────────────────────────────────────────────────────┐
│                        Frontend (WebView2 / React)                      │
│  ┌───────────────────────────────┐  ┌────────────────────────────────┐  │
│  │ Main Window ("main")          │  │ Desktop Companion ("companion")│  │
│  │ Home · Atmosphere · Pulse     │  │ Transparent floating host      │  │
│  │ Studio · Widgets · Settings   │  │ Isolated widget surface        │  └───────────────────────────────┘  └────────────────────────────────┘  │
│            ▲           │                        ▲            │          │
│            │ Events    │ Invoke                 │ Events     │ Invoke   │
└────────────┼───────────┼────────────────────────┼────────────┼──────────┘
             │           ▼                        │            ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                       Tauri 2 IPC & Security Layer                      │
│   capabilities/default.json (main)  |  capabilities/companion.json      │
└────────────┬───────────────────────────────────────┬────────────────────┘
             │                                       │
┌────────────▼───────────────────────────────────────▼────────────────────┐
│                          Rust Core (`src-tauri`)                        │
│  state.rs · events.rs · commands/ · storage/ (SQLite) · themes/ · scene/│
│  widgets/ · audio/ (DSP + FFT) · media/ (OS-agnostic models)            │
└────────────┬───────────────────────────────────────┬────────────────────┘
             │                                       │
┌────────────▼───────────────────┐   ┌───────────────▼────────────────────┐
│  platform/windows/media.rs     │   │ platform/windows/windows_audio.rs  │
│  WinRT GSMTC Session Manager   │   │ WASAPI Output Loopback (Opt-In)    │
└────────────────────────────────┘   └────────────────────────────────────┘
```

---

## 2. Directory Responsibilities

### Frontend (`src/`)
- `src/app/` — Window router (`main` vs `companion`), navigation shell, error boundaries.
- `src/components/` — Reusable UI primitives implementing the Atmos design tokens.
- `src/features/home/` — Dashboard summarizing active scene, media state, mode, recent scenes, and quick navigation.
- `src/features/scenes/` — Built-in scene definitions (`drift`, `aurora`, `still`, `pulse`, `focus`), WebGL2 GLSL ES 3.00 fragment/particle shaders (`gpu/shaderPrograms.ts`, `gpu/WebGL2SceneBackend.ts`), unified lifecycle controller (`gpu/SceneEngineController.ts`), Canvas 2D fallback (`sceneRenderers.ts`), and automated GPU benchmark harness (`gpu/benchmark.ts`).
- `src/features/atmosphere/` — Full-canvas scene workspace and real-time parameters.
- `src/features/pulse/` — Explicit opt-in audio reactivity dashboard, device selector, frequency visualizer, and reactive particles.
- `src/features/widgets/` — Modular floating widget catalog, interactive layout host, drag/resize persistence, and companion window view.
- `src/features/studio/` — Theme customization, `.atmos` validator + import/export, and Personal Modes manager.
- `src/features/media/` — Media session inspector and capability-gated transport controls.
- `src/features/settings/` — Window behavior, adaptive quality profile controls (`Auto`, `Power Saver`, `Balanced`, `High`), detected GPU renderer summary, privacy transparency, audio device settings, and planned lyrics status.
- `src/hooks/` — React hooks synchronizing backend events, cached hardware capability detection, and window visibility/suspension state.
- `src/lib/` — Declarative `.atmos` validator, dominant color palette extractor, zero-React-render `audioFeatureBus`, window visibility tracker, hardware capability probe, and formatting utilities.
- `src/services/` — Tauri IPC wrapper (`tauriBridge.ts`) with clean environment detection (desktop vs standalone Vite preview).
- `src/styles/` — Design tokens (`tokens.css`) and Tailwind entry (`index.css`).
- `src/types/` — Shared TypeScript interfaces matching Rust serialization contracts.

### Backend (`src-tauri/src/`)
- `commands/` — Tauri `#[tauri::command]` handlers grouped by domain.
- `platform/windows/` — All WinRT/Win32/WASAPI dependencies isolated behind safe Rust facades.
- `audio/` — Real-time FFT frequency analysis (`rustfft`), Hann windowing, smoothing, and zero-retention buffer lifecycle.
- `media/` — Platform-agnostic `MediaSessionSnapshot`, `PlaybackStatus`, and capability types.
- `scene/` — Built-in scene catalog and parameter bounds validation.
- `widgets/` — Widget type catalog, layout bounds clamping, and defaults.
- `themes/` — Declarative `.atmos` schema validator, built-in theme catalog, import/export sanitizer.
- `storage/` — SQLite connection management, schema migrations (`migrations.rs`), and repository queries (`sqlite.rs`).

---

## 3. Window & Lifecycle Architecture

Atmos runs two independent WebView2 windows backed by a single Rust `AppState`:

1. **`main` Window**
   - Standard dark desktop window (`1240x800`, `minWidth: 960`, `minHeight: 640`).
   - Closing the main window hides it to the system tray (when background tray mode is active) or exits cleanly when requested via Tray *Exit Atmos*.
2. **`companion` Window**
   - Created lazily or toggled from the UI / Tray menu (`?window=companion`).
   - Frameless (`decorations: false`), transparent (`transparent: true`), configurable `alwaysOnTop` and `skipTaskbar`.
   - Configured with `focusable` / non-focus-stealing show logic (`set_focus` is intentionally avoided when showing the companion overlay, and Win32 `SW_SHOWNOACTIVATE` / `WS_EX_NOACTIVATE` helpers prevent focus stealing).
   - Click-through is intentionally **not enabled** until safe hit-test regions are explicitly tested and opted into.

---

## 4. Security & Capability Model

- **Least-Privilege Capabilities:**
  - `src-tauri/capabilities/default.json` applies only to `"main"`.
  - `src-tauri/capabilities/companion.json` applies only to `"companion"` with minimal event/window permissions.
- **Content Security Policy:** Strict `'self'` script/style/connect policy; `img-src 'self' data: blob:` solely for locally decoded album artwork thumbnails.
- **Declarative `.atmos` Format:** Validated via strict serde parsing, version matching, color regex checks, bounded numeric ranges, font allowlists, and payload size caps (<= 128 KB). Zero `eval`, `Function`, HTML injection, or external CSS loading.
- **Audio Privacy:** Capture threads allocate working buffers per session and immediately drop/overwrite raw PCM frames after computing numerical band metrics.
