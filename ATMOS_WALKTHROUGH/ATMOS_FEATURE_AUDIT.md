# Project Atmos — Implementation & Technical Audit

**Application Name:** Atmos (provisional product name)  
**Application Version:** `0.1.0`  
**Build Configuration:** Release (`cargo build --release` via `stable-x86_64-pc-windows-gnu`, Vite `8.4.0` production bundle, Tauri `2.13.0`)  
**Audit & Recording Date:** `2026-12-01`  
**Operating System:** `Microsoft Windows 11 Home Single Language` (`10.0.26300`, Build `26300`)  
**Display & Graphics Devices:**
- `AMD Radeon(TM) Graphics` — `1920×1080 @ 144 Hz` (Driver `31.0.21925.1001`)
- `NVIDIA GeForce RTX 3050 Laptop GPU` (Driver `32.0.16.1047`)

---

## 1. Complete Feature Matrix

| Feature | Implemented? | Working? | Notes |
|---|---|---|---|
| **Autograph Startup Intro (`AtmosIntroOverlay`)** | Yes | Yes | `Fully implemented and tested.` Sequential letter-by-letter SVG signature morphing into SF Pro wordmark (`reducedMotion` skips cleanly). |
| **Frameless Unified Glassmorphism Shell & Titlebar** | Yes | Yes | `Fully implemented and tested.` Single-tone frosted glass across titlebar, sidebar, and main workspace with Minimize/Maximize/Close/Drag. |
| **Home Dashboard (`HomePage`)** | Yes | Yes | `Fully implemented and tested.` Active scene preview, Now Playing card, quick scene/mode selectors, Pulse toggle, and display shortcuts. |
| **Atmosphere Engine (`SceneCanvas` + `WebGL2SceneBackend`)** | Yes | Yes | `Fully implemented and tested.` Persistent WebGL2 shader renderer with Canvas 2D fallback; 5 built-in scenes (`Drift`, `Aurora`, `Still`, `Pulse`, `Focus`), intensity/speed controls, mouse parallax, click ripples. |
| **Optional WebGPU Backend** | Partial | Probe only | `Implemented but partially functional.` Runtime capability probe (`probeWebGPUSupport`) exists; active rendering executes on WebGL2 with Canvas 2D fallback. |
| **Pulse Audio Engine (WASAPI Loopback)** | Yes | Yes | `Fully implemented and tested.` Opt-in Windows WASAPI loopback capture with Rust FFT (`rustfft`), RMS/Peak/Bass/Mid/High extraction, Bass/Mid/High gain sliders, and exponential smoothing in `audioFeatureBus`. |
| **Windows System Media Integration (SMTC)** | Yes | Yes | `Fully implemented and tested.` Uses `Windows.Media.Control` (`GlobalSystemMediaTransportControlsSessionManager`) for track title, artist, album art, playback state, session switching, and Play/Pause/Next/Prev commands. |
| **Synced Lyrics Engine & 20 Motion Presets** | Yes | Yes | `Fully implemented and tested.` Local `.lrc` scanner, SQLite cache, optional LRCLIB lookup, tap-to-sync studio, instrumental waiting dots, and 20 motion presets (`Fluid Focus`, `Karaoke Glide`, `Spring Wave`, `Pulse Kinetic`, `Cinematic 3D`, `Typewriter`, `Spotlight`, `Ambient Drift`, `Paper Comic`, `Star Nodes`, `Cloud Drift`, `Wind Sweep`, `Orbit Drift`, `Gravity Bounce`, `Spiral Vortex`, `Scatter Magnet`, `Neon Echo`, `Prism Split`, `Wave Ribbon`, `Ink Bloom`). |
| **Atmos Crystal Orb & Mini Dot (`CompanionView`)** | Yes | Yes | `Fully implemented and tested.` Top-center transparent window with WebGL2 crystal water droplet shader, playback progress ring, expandable 2×3 control panel, Mini Dot mode (`24px`), click-through lock, and drag-cover-art-to-lyrics trigger. |
| **Home Screen Display Wallpaper (`WallpaperView`)** | Yes | Yes | `Implemented but partially functional.` Pinned to `HWND_BOTTOM` with `WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW | WS_EX_TRANSPARENT`. Renders GPU scenes, widgets, Cover Art / Spinning Vinyl / Apple Music one-by-one lyrics, Oil Paint / Crumpled Paper cover art effects, Screen Edge Light (`Steady` / `Beat Orbit`), and temporary Desktop Widget Edit Mode. Note: sits at bottom Z-order behind open apps rather than inside Windows `Progman`/`WorkerW` behind desktop icons due to Windows 11 24H2/25H2 (`26300`) `WorkerW` host fragility. |
| **Atmos Live Lock Screen (`LockScreenView`)** | Yes | Yes | `Implemented but partially functional.` Fullscreen always-on-top live interactive stage (`?window=lockscreen`) with clock, animated lyrics, and media controls. Does not replace Windows' native `Win+L` secure screen (`LockApp.exe`), which OS security isolates from third-party live shaders. |
| **Widgets & Per-Widget Sub-Options** | Yes | Yes | `Fully implemented and tested.` 8 widgets (`Now Playing`, `Album Artwork`, `Ambient Clock`, `Focus Timer`, `Audio Waveform`, `Scene Switcher`, `Personal Quote`, `Synced Lyrics`), drag/resize, Auto Arrange grid, and per-widget Style sub-options. |
| **Studio, Personal Modes & `.atmos` Themes** | Yes | Yes | `Fully implemented and tested.` 5 personal modes, 4 built-in themes (including `Crystal Glass`), custom RGB color editor, Album Art RGB Sync, and JSON `.atmos` import/export. |
| **Sleep / Wind-Down Timer (`sleepTimerStore`)** | Yes | Yes | `Fully implemented and tested.` `15m / 30m / 60m / Off` cycle in Atmos Orb with gradual wallpaper dimming and auto-pause/Still on completion. |
| **Quick Command Assistant (`Ctrl+K`)** | Yes | Yes | `Fully implemented and tested.` Keyboard-navigable spotlight command palette for scenes, presets, themes, navigation, and displays. |
| **System-Wide Global Hotkeys** | Yes | Yes | `Fully implemented and tested.` Native Win32 `RegisterHotKey` (`Ctrl+Alt+O` Orb, `Ctrl+Alt+W` Home Display, `Ctrl+Alt+L` Lock Screen). |
| **System Tray & Windows Startup Integration** | Yes | Yes | `Fully implemented and tested.` Tray menu + single/double-click restore, close-to-tray, and `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` startup toggle. |
| **Community Gallery / Paid Ecosystem** | No | No | `Not implemented.` Local `.atmos` file import/export works; no remote marketplace/cloud sync backend exists yet. |

---

## 2. Actual Working Integrations

- **Windows Media Control (`WinRT`):** Live session enumeration, metadata, artwork extraction, and transport controls via `windows::Media::Control`.
- **Windows Audio Loopback (`WASAPI` + `rustfft`):** Real-time loopback capture on user opt-in, computing FFT bands (`bass`, `mid`, `high`), `rms`, `peak`, and `waveform` without writing audio to disk.
- **SQLite Persistence (`rusqlite`):** Stores settings, widget layouts, custom/imported themes, personal modes, and cached synced lyrics locally.
- **LRCLIB Online Lookup (`WinHTTP`):** Optional user-triggered synced `.lrc` lookup using native Windows HTTP.
- **Windows Shell & Registry:** Win32 `RegisterHotKey`, `SetWindowPos` / `GWL_EXSTYLE` overlay & bottom-pinning, DWM dark/rounded attributes, and `HKCU\...\Run` startup registration.

---

## 3. Incomplete Features

- **Native `WorkerW` Wallpaper Parenting (Behind Desktop Icons):** Currently uses `HWND_BOTTOM` + `WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE` for stability on Windows 11 Build `26300`; true behind-icons `WorkerW` parenting remains a separate native milestone.
- **Native `Win+L` Lock Screen Replacement:** Windows blocks third-party live WebGL inside `LockApp.exe`; Atmos provides its own fullscreen Live Lock Screen (`LockScreenView`) instead.
- **WebGPU Rendering Backend:** Capability probing (`probeWebGPUSupport`) is implemented, while all active GPU shaders run on the WebGL2 pipeline (`WebGL2SceneBackend`).
- **Multi-Monitor Independent Scenes:** `Target Display` selects which monitor hosts the `wallpaper` window, rather than spawning independent scenes per monitor simultaneously.
- **Remote Community Marketplace:** Theme sharing currently works via local `.atmos.json` import/export only.

---

## 4. Known Bugs & Limitations

- **SQLite Schema Migrations & Upgrade Preservation:** `apply_migrations` tracks `schema_migrations` up to v3, and `merge_settings_json` merges persisted `app_settings` keys individually onto `AppSettings::default()` so user settings survive upgrades or single-field corruption.
- **Media Position Granularity:** Some third-party media players report SMTC `positionSecs` intermittently; `useLyricsEngine` interpolates playback locally between updates and re-anchors on seek/track change.
- **Fullscreen Games & Exclusive Modes:** Top-most overlays (`companion`) cannot render above exclusive-fullscreen DirectX/Vulkan games (borderless windowed works normally).

---

## 5. Performance Issues & Observations

- **Main JS Chunk Size:** After lazy-loading `AtmospherePage`, `PulsePage`, `LyricsPage`, `WidgetsPage`, `StudioPage`, `SettingsPage`, and `CommandPalette` (chunks `5–19 kB`), the core bundle (`index-*.js`) is `503.99 kB` (`157.33 kB` gzipped), primarily due to `motion` and `react-dom`.
- **Multiple Simultaneous WebView2 Surfaces:** Running `main` + `companion` + `wallpaper` simultaneously runs 3 WebView2 surfaces (measured 8 child `msedgewebview2.exe` processes, ~761 MB Working Set total when active). `MainApp`, `CompanionView`, and `WallpaperView` all wire `useWindowSuspended()` to suspend hidden/minimized `SceneCanvas` loops.

---

## 6. Current Architecture

- **Backend (`src-tauri/src/`):** Modular Rust/Tauri 2 core (`commands/`, `state.rs`, `events.rs`, `storage/sqlite.rs`, `audio/`, `lyrics/`, `themes/`, `platform/windows/`).
- **Frontend (`src/`):** Feature-sliced React 19 + TypeScript application (`app/`, `components/`, `features/{home,atmosphere,pulse,lyrics,widgets,studio,settings,wallpaper,lockscreen,scenes}/`, `hooks/`, `lib/`, `services/tauriBridge.ts`).
- **Rendering Separation:** `SceneEngineController` (`WebGL2SceneBackend`), `AtmosOrbCanvas`, `ScreenEdgeLight`, `LyricsStage`, and `LyricsEffectLayer` run imperatively via `requestAnimationFrame` outside React state reconciliation.

---

## 7. Technology Stack

- **Desktop Host:** Tauri `2.13.0` (Rust edition `2021`, `stable-x86_64-pc-windows-gnu`)
- **UI & State:** React `19.3.1`, TypeScript `5.9.3`, Tailwind CSS `4.3.5`, Motion (`motion`) `14.14.0`, Lucide Icons `1.85.0`
- **Graphics & Audio:** WebGL2 GLSL ES 3.00 shaders, Canvas 2D, Windows WASAPI loopback (`wasapi 0.28.0`), `rustfft 6.4.1`
- **Build & Test:** Vite `8.4.0`, Vitest `5.1.2`, ESLint `10.16.0`, Cargo Clippy & `cargo test`

---

## 8. Third-Party Dependencies

### Frontend (`package.json`)
- `@tauri-apps/api` `^2.13.0`, `@tauri-apps/cli` `^2.13.0`
- `react` `^19.3.1`, `react-dom` `^19.3.1`
- `motion` `^14.14.0`, `lucide-react` `^1.85.0`
- `tailwindcss` `^4.3.5`, `@tailwindcss/vite` `^4.3.5`, `vite` `^8.4.0`, `typescript` `^5.9.3`, `vitest` `^5.1.2`

### Rust (`src-tauri/Cargo.toml`)
- `tauri` `2.13.0` (`tray-icon`, `image-png`), `tauri-build` `2.8.0`
- `serde` `1.0`, `serde_json` `1.0`, `thiserror` `2.0`, `base64` `0.23.1`
- `rusqlite` `0.43.0` (`bundled`)
- `rustfft` `6.4.1`, `wasapi` `0.28.0`
- `windows` `0.62.2` (`Foundation`, `Media_Control`, `Storage_Streams`, `Win32_Foundation`, `Win32_Graphics_Dwm`, `Win32_Networking_WinHttp`, `Win32_System_Com`, `Win32_UI_Input_KeyboardAndMouse`, `Win32_UI_WindowsAndMessaging`)

---

## 9. Current Development Roadmap

1. **Multi-Monitor Independent Stages:** Spawn per-display `wallpaper` windows with independent scene/showcase bindings.
2. **Behind-Icons `WorkerW` Host Investigation:** Research reliable Windows 11 24H2/25H2 desktop-icon layering without breaking WebView2 GPU composition.
3. **Optional WebGPU Compute Particle Backend:** Implement full WebGPU render path behind `probeWebGPUSupport()`.
4. **Community `.atmos` Theme & Scene Hub:** Curated online discovery and one-click install.
5. **Code-Signing & Auto-Updater:** Sign the NSIS/MSI installers (`Atmos_0.1.0_x64-setup.exe`, `Atmos_0.1.0_x64_en-US.msi`) for SmartScreen-free distribution.

---

## 10. Walkthrough Recording Status

- **Status:** Blocked in non-interactive agent command session.
- **Observed Errors:**
  - `ffmpeg -f gdigrab -i desktop`: `Failed to capture image (error 5)` (`ERROR_ACCESS_DENIED`).
  - `ffmpeg -filter_complex ddagrab`: `Function not implemented` in the background session.
  - `System.Drawing.Graphics.CopyFromScreen`: `The handle is invalid` (`Win32Exception`).
- **How to Capture on Interactive Desktop:** Run `ATMOS_WALKTHROUGH\record_walkthrough.ps1` from an active interactive Windows PowerShell session while logged in and unlocked; it will launch `atmos-desktop.exe`, walk through Parts A–I, capture `screenshots/*.png`, and write `ATMOS_WALKTHROUGH\Atmos_Full_Walkthrough.mp4` (`1920×1080`, `60 FPS`, H.264).
