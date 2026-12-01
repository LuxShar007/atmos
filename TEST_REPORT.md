# Atmos — Release-Readiness Test & Audit Report

**Date:** 2026-12-01  
**Target Environment:** Microsoft Windows 11 Home Single Language (`10.0.26300`, Build `26300`)  
**GPUs Present:** `AMD Radeon(TM) Graphics` (`1920x1080 @ 144 Hz`, Driver `31.0.21925.1001`) + `NVIDIA GeForce RTX 3050 Laptop GPU` (Driver `32.0.16.1047`)

---

## 1. Automated Verification Results (All Executed After Final Edits)

### 1.1 TypeScript & ESLint
- `npm run typecheck` (`tsc -p tsconfig.json --noEmit && tsc -p tsconfig.node.json --noEmit`): **PASSED (exit 0)**
- `npm run lint` (`eslint .`): **PASSED (exit 0)**

### 1.2 Frontend Unit & Integration Tests (`npm run test` / Vitest `5.1.2`)
**Result:** **9 test files passed, 26 tests passed, 0 failed** (`Duration: 27.06s`)
- `src/lib/themeValidator.test.ts` — 3 passed
- `src/lib/lrcParser.test.ts` — 3 passed
- `src/lib/focusTimerStore.test.ts` — 1 passed
- `src/lib/colorExtractor.test.ts` — 2 passed
- `src/lib/hardwareCapabilities.test.ts` — 4 passed
- `src/hooks/useLyricsEngine.test.ts` — 4 passed *(seek detection, intermittent stale SMTC suppression, pause/resume freeze, track change + playbackRate scaling)*
- `src/features/scenes/gpu/benchmark.test.ts` — 2 passed *(average FPS, 1% low FPS, P50/P95/P99 frame times, dropped frames)*
- `src/features/scenes/gpu/SceneEngineController.test.ts` — 6 passed
- `src/app/MainApp.test.tsx` — 1 passed

### 1.3 Rust Formatting, Clippy & Unit Tests
- `cargo fmt --manifest-path src-tauri/Cargo.toml --check`: **PASSED (exit 0)**
- `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings`: **PASSED (exit 0)**
- `cargo test --manifest-path src-tauri/Cargo.toml`: **19 passed, 0 failed, 0 ignored** (`finished in 0.10s`)
  - `storage::sqlite::tests` (6 passed): includes `upgrades_v1_database_preserving_user_settings_and_widgets` and `preserves_valid_settings_when_single_field_is_corrupted_or_unknown`
  - `media::tests` (2 passed): `interpolates_playing_timeline_with_rate_and_clamps_to_duration`, `does_not_advance_when_paused_or_stale_age`
  - `commands::tests` (1 passed): `resolves_multi_monitor_bounds_and_handles_display_removal_and_restoration`
  - `themes::validator::tests` (4 passed): includes `rejects_oversized_malformed_and_unsupported_schema_imports` and `rejects_invalid_values_and_unsafe_paths_in_atmos_imports`
  - `audio::analyzer::tests` (2 passed)
  - `lyrics::tests` (2 passed)
  - `platform::windows::windows_audio::tests` (1 passed)
  - `state::tests` (1 passed)

### 1.4 Production Frontend Bundle (`npm run build`)
- `vite build`: **PASSED (exit 0, 3.08s, 2686 modules transformed)**
- Main chunk: `dist/assets/index-Sz_004Fo.js` (`503.97 kB` / `157.35 kB` gzip)

---

## 2. Measured Multi-Surface WebView2 Resource Usage

Measured against running `src-tauri/target/release/atmos-desktop.exe` scoped by `app.atmos.desktop` user-data directory after 5 seconds of startup:
- **Host Process (`atmos-desktop.exe`):** `51.2 MB` Working Set, `11.1 MB` Private Memory, `0.578s` CPU
- **WebView2 Child Processes (8 processes):**
  - `PID=6596`: `301.9 MB` WS / `716.2 MB` PM / `3.047s` CPU
  - `PID=16560`: `104.3 MB` WS / `32.0 MB` PM / `1.688s` CPU
  - `PID=19484`: `87.2 MB` WS / `40.9 MB` PM / `0.688s` CPU
  - `PID=16232`: `84.6 MB` WS / `39.6 MB` PM / `0.906s` CPU
  - `PID=19620`: `64.1 MB` WS / `27.0 MB` PM / `0.469s` CPU
  - `PID=20148`: `38.7 MB` WS / `11.4 MB` PM / `0.344s` CPU
  - `PID=13448`: `19.4 MB` WS / `7.3 MB` PM / `0.203s` CPU
  - `PID=12864`: `10.0 MB` WS / `2.5 MB` PM / `0.016s` CPU
- **Combined Total:** `761.4 MB` Working Set / `888.0 MB` Private Memory

`MainApp.tsx`, `CompanionView.tsx`, and `WallpaperView.tsx` all bind `useWindowSuspended()` to `SceneCanvas` `suspended` so hidden/minimized surfaces pause WebGL2 frame loops.

---

## 3. Verified vs. Incomplete / Manual-Verification Items

### Verified in This Audit
- SQLite v1 -> v3 transactional migration & per-field settings preservation (`merge_settings_json`)
- Media timeline `playbackRate` support, SMTC `LastUpdatedTime` interpolation, seek detection, pause freeze, and track-change reset
- WebView2 surface suspension across `main`, `companion`, and `wallpaper`
- Accurate `20` lyrics motion presets count & honest `WallpaperView` / `LockScreenView` capability boundaries in `ATMOS_WALKTHROUGH/ATMOS_FEATURE_AUDIT.md`
- `1% low FPS`, `P99 frame time`, and `audioToVisualLatencyMs` metrics in `benchmark.ts`
- Default GPU probing (`powerPreference: "default"`) in `hardwareCapabilities.ts` to avoid forcing dGPU unnecessarily
- Physical-pixel multi-monitor bounds & display removal/restoration fallback (`commands/mod.rs`)
- `.atmos` import size/JSON/range/hex/path/URI validation (`validator.rs`)
- `THIRD_PARTY_NOTICES.md` and `docs/RELEASE_INFRASTRUCTURE.md`

### Incomplete / Requires Interactive Desktop Session
- **Live GPU Switch & 2-Monitor Physical Unplug Test:** Multi-monitor fallback logic is unit-tested in Rust, and `BenchmarkView` / `computeBenchmarkStats` is unit-tested in Vitest; interactive visual inspection across dual-GPU switching (AMD iGPU vs NVIDIA RTX 3050) and physical HDMI/DP hot-unplugging in a live desktop session was not executed from this headless shell.
- **Native Windows Integrations (Scoped Out):** True behind-icons `WorkerW` wallpaper parenting and Windows `Win+L` (`LockApp.exe`) replacement remain unimplemented by design; `WallpaperView` uses `HWND_BOTTOM` and `LockScreenView` is an in-app fullscreen stage.
- **Installer Signing & Updater:** Documented in `docs/RELEASE_INFRASTRUCTURE.md`; requires an Authenticode / Trusted Signing certificate and Ed25519 updater keypair at release time.
