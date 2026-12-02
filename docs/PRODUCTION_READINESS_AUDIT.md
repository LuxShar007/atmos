# Atmos — Production Readiness Audit

**Date:** 2026-12-02  
**Source Repository:** `https://github.com/LuxShar007/atmos`  
**Release Repository:** `https://github.com/LuxShar007/atmos-releases`  
**Website:** `website/` (migrating from Vercel to Cloudflare Pages)

---

## 1. React Frontend (`src/`)
- **Current Implementation:** React 19 + TypeScript + Vite + Motion + Tailwind CSS v4. Lazy-loads secondary tabs (`AtmospherePage`, `PulsePage`, `LyricsPage`, `WidgetsPage`, `StudioPage`, `SettingsPage`) and `CommandPalette`.
- **Actual Working Functionality:** Navigation, state snapshot hydration via `tauriBridge`, scene/theme/mode switching, keyboard palette (`Ctrl+K`), update modal, and browser preview fallback.
- **Known Limitations:** Separate WebView2 windows (`main`, `companion`, `wallpaper`, `lockscreen`) each boot their own React tree from `index.html?window=...`.
- **Failure Scenarios:** Missing Tauri IPC runtime gracefully falls back to browser preview mode.
- **Missing Tests:** Multi-window IPC event synchronization under rapid minimize/restore cycles.
- **Security Risks:** Low; `withGlobalTauri: false`, strict TypeScript, no `dangerouslySetInnerHTML`.
- **Performance Risks:** Four potential WebView2 surfaces sharing one JS bundle (`~514 kB` main chunk) if opened simultaneously.
- **Recommended Improvements:** Keep hidden canvases suspended via `useWindowSuspended()`; audit multi-surface memory footprint.

## 2. Rust / Tauri Backend (`src-tauri/`)
- **Current Implementation:** Tauri `2.13.0`, Rust `2021` (`rust-version = 1.77.2`), `AppState` managing SQLite, media worker, WASAPI audio engine, tray icon, and Win32 global hotkeys.
- **Actual Working Functionality:** Tray menu/click restore, global hotkeys (`Ctrl+Alt+O/W/L`), multi-monitor physical bounds resolution, `.atmos` validation, and IPC commands.
- **Known Limitations / Bugs Found:**
  - `src-tauri/src/lib.rs` had a duplicate `else if window.label() == "lockscreen"` branch in `on_window_event`.
  - No single-instance guard: launching `atmos-desktop.exe` twice creates competing tray icons, hotkey hooks, and SQLite access.
  - `RunEvent::Exit` does not explicitly stop active WASAPI capture before process teardown.
- **Recommended Improvements:** Add Win32 single-instance mutex guard, remove duplicate `lockscreen` branch, and explicitly stop audio capture on exit.

## 3. Windows Media Adapter (`src-tauri/src/platform/windows/media.rs`, `src-tauri/src/media/mod.rs`)
- **Current Implementation:** WinRT `GlobalSystemMediaTransportControlsSessionManager` (GSMTC) worker thread + `350ms` `PollTick` fallback + `LastUpdatedTime` interpolation (`interpolate_smtc_position`) + `playback_rate` support + 512 KB artwork cap.
- **Actual Working Functionality:** Session enumeration, play/pause/next/previous transport commands, track metadata, artwork data URLs, timeline interpolation.
- **Known Limitations:** Different players (Spotify, Chrome/Edge YouTube Music, VLC, Apple Music) emit GSMTC `TimelineProperties` and `PlaybackRate` inconsistently; some browser players omit `EndTime` (`0`) or artwork.
- **Failure Scenarios:** Player closed/restarted mid-song -> `CurrentSessionChanged` or `PollTick` recovers to `NoSession` or next active session.
- **Missing Tests:** Automated integration tests against live WinRT COM players (requires interactive Windows session).
- **Security Risks:** Artwork capped at `512 KB` and restricted to `image/*` MIME types.

## 4. WASAPI Audio Engine (`src-tauri/src/platform/windows/windows_audio.rs`, `src-tauri/src/audio/analyzer.rs`)
- **Current Implementation:** Opt-in WASAPI shared-mode loopback capture (`PollingShared` with `autoconvert: true`), `rustfft` frequency-band extraction (`bass`, `mid`, `high`, `rms`, `peak`, `waveform`), raw audio cleared immediately after feature extraction.
- **Actual Working Functionality:** Disabled by default (`PulseStatus::Disabled`), enumerates render endpoints, computes bounded `[0..1]` numerical features at ~40 Hz.
- **Known Limitations / Bugs Found:**
  - On device disconnect/Bluetooth switch (`AUDCLNT_E_DEVICE_INVALIDATED`), the capture loop ignores `Err(...)` from `get_next_packet_size()` / `read_from_device_to_deque()`, leaving `PulseStatus::Active` stuck emitting zeros instead of transitioning to recovery or switching to the new default device.
- **Security & Privacy:** Raw audio never touches disk or network and scratch buffers are zeroed immediately.
- **Recommended Improvements:** Detect capture stream invalidation, attempt clean default-device rebind when `selected_device_id` is `None`, or emit `PulseStatus::Unavailable` with recovery guidance.

## 5. WebGL2 Scene Engine (`src/features/scenes/gpu/`)
- **Current Implementation:** `SceneEngineController` + `WebGL2SceneBackend` + Canvas 2D fallback, 5 scenes (`Drift`, `Aurora`, `Still`, `Pulse`, `Focus`), power profiles (`Auto`, `PowerSaver`, `Balanced`, `HighPerformance`), `powerPreference: "default"` during capability probing.
- **Actual Working Functionality:** Persistent WebGL2 context, `webglcontextlost`/`restored` handling, static pause on `Still` / `reducedMotion`, `BenchmarkView` (`averageFps`, `low1PercentFps`, `p95FrameMs`, `p99FrameMs`, `audioToVisualLatencyMs`).
- **Known Limitations:** WebGPU adapter probe is informational only; baseline rendering is WebGL2 + Canvas 2D.

## 6. Companion, Wallpaper & LockScreen Surfaces
- **Current Implementation:**
  - `CompanionView` (`?window=companion`): floating `WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW` orb with Mini Dot mode, drag-and-drop cover tint, sleep timer, optional click-through.
  - `WallpaperView` (`?window=wallpaper`): `HWND_BOTTOM` full-monitor window with scenes, widgets, Cover Art / Spinning Vinyl / Lyrics, Screen Edge Light, and temporary Edit Mode.
  - `LockScreenView` (`?window=lockscreen`): fullscreen always-on-top in-app stage.
- **Known Limitations:** `WallpaperView` is `HWND_BOTTOM` (not `WorkerW` behind desktop icons); `LockScreenView` is an in-app stage (not Windows `Win+L` / `LockApp.exe` security lock).

## 7. Lyrics Engine (`src/hooks/useLyricsEngine.ts`, `src/lib/lrcParser.ts`, `src-tauri/src/lyrics/mod.rs`)
- **Current Implementation:** Local `.lrc` scanner, SQLite cache + offset editor, multi-stage LRCLIB lookup (`clean_track_metadata` + `/api/get` + `/api/search`), `reconcileLyricsClockAnchor` (seek, pause/resume, track change, `playbackRate`), `LyricsStage` with 21 motion presets (including `Star Nodes` and `Fisheye Lens`).
- **Known Limitations:** Word-level sweep on line-only `.lrc` files uses character-weighted estimation (`explicitTiming: false`); true word timestamps require enhanced LRC `<mm:ss.xx>` tags. Duplicate or unsorted LRC timestamps must be sorted/clamped cleanly.

## 8. Widget Engine & Theme Studio
- **Current Implementation:** 8 widgets persisted in SQLite (`widgets` table), Theme Studio with `validate_atmos_theme_json` (`MAX_THEME_BYTES = 128 KB`, schema v1, hex/range/XSS/URI checks).
- **Known Limitations:** No arbitrary CSS or remote font/image loading allowed in `.atmos` themes (intentional security boundary).

## 9. SQLite Storage (`src-tauri/src/storage/`)
- **Current Implementation:** `rusqlite` bundled SQLite with transactional `apply_migrations` (v1–v3) and `merge_settings_json` per-field fallback so upgrades never wipe user settings.

## 10. Automatic Updater & Release Distribution
- **Current Implementation:** `tauri-plugin-updater` (`2.12.0`), `tauri-plugin-process` (`2.3.1`), `updaterService.ts`, `UpdateModal.tsx`, `installer/` (`Atmos-Setup.exe`).
- **Live Audit Findings (2026-12-02):**
  - `LuxShar007/atmos` currently has **1 published `v0.1.0` release** and **1 untagged draft `v0.1.1` release** (`id=465227719`, `tag/untagged-5010803bc9a734d32ec7`) containing `Atmos-Setup.exe`, `Atmos_0.1.1_x64-setup.exe`, `.sig`, `latest.json`, and `SHA256SUMS.txt`.
  - `LuxShar007/atmos-releases` has **`v0.1.0`** (`Atmos-Setup.exe` + `SHA256SUMS.txt`), **no `v0.1.1` release**, and **no `latest.json`**.
  - `.github/workflows/release.yml` currently publishes drafts to `LuxShar007/atmos` with `latest.json` URLs pointing to `LuxShar007/atmos` instead of `LuxShar007/atmos-releases`.
  - **Consequence:** In-app updater checks against `LuxShar007/atmos-releases/releases/latest/download/latest.json` currently fail with `404` (`manifest-unavailable`), and the untagged `v0.1.1` draft on `LuxShar007/atmos` is an inconsistent leftover that must be replaced by a clean dual-repo release pipeline.

## 11. Website (`website/`)
- **Current Implementation:** Standalone React + TypeScript + Vite + Tailwind CSS v4 app in `website/`.
- **Audit Findings:** Contains Vercel artifacts (`website/vercel.json`, `@vercel/speed-insights` in `website/package.json` and `website/src/main.tsx`) that conflict with the Cloudflare Pages migration requirement, and its visual presentation needs a cohesive, cinematic redesign using only genuine screenshots and factual copy.
