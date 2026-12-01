# Atmos — Engineering Audit Notes (Priorities 1–12)

Internal developer notes documenting the root causes, targeted fixes, and verification scope for the release-readiness audit.

## Priority 1 — SQLite Persistence Migrations
- **Problem:** `AppSettings` lacked struct-level `#[serde(default)]`, and `SqliteStore::load_settings()` used `serde_json::from_str::<AppSettings>(&json).unwrap_or_default()`, which silently wiped *all* user settings if any single field was missing or had an incompatible/corrupted value. `apply_migrations` also ran SQL batches outside per-migration transactions.
- **Fix:** Added per-migration transactions and Migration v3 (`settings_schema_upgrade_v3`) in `src-tauri/src/storage/migrations.rs`, added `#[serde(default)]` to `AppSettings`, and implemented `merge_settings_json()` in `src-tauri/src/storage/sqlite.rs` to merge valid keys individually onto `AppSettings::default()`.
- **Regression Tests:** `upgrades_v1_database_preserving_user_settings_and_widgets` and `preserves_valid_settings_when_single_field_is_corrupted_or_unknown`.

## Priority 2 — Windows Media Timeline Synchronization
- **Problem:** Windows SMTC `TimelineProperties.Position()` often remains static between play/pause/seek events, causing `PollTick` or `useLyricsEngine` to snap backward or ignore `PlaybackRate`. Track changes and pauses with stale OS timestamps also caused clock jitter.
- **Fix:** Added `playback_rate` to `MediaState` (`src-tauri/src/media/mod.rs`, `src/types/contracts.ts`), added `LastUpdatedTime` delta interpolation (`interpolate_smtc_position`) and expanded `PollTick` change signatures in `src-tauri/src/platform/windows/media.rs`, and implemented `reconcileLyricsClockAnchor` + `estimatePlaybackMs` in `src/hooks/useLyricsEngine.ts`.
- **Regression Tests:** `media::tests::*` (Rust) and `src/hooks/useLyricsEngine.test.ts` (4 Vitest cases).

## Priority 3 — Three WebView2 Surfaces Audit (`main`, `companion`, `wallpaper`)
- **Measurement:** Measured running `atmos-desktop.exe` (`51.2 MB` WS, `11.1 MB` PM) + 8 `msedgewebview2.exe` child processes (`761.4 MB` total WS, `888.0 MB` total PM across active surfaces).
- **Problem:** `CompanionView` and `WallpaperView` wired `useWindowSuspended()` to pause `SceneCanvas` when hidden, but `MainApp.tsx` did not pass `suspended={windowSuspended}` to its background `SceneCanvas`, keeping WebGL2 rendering active while minimized to tray.
- **Fix:** Wired `useWindowSuspended()` to `SceneCanvas` `suspended` prop in `src/app/MainApp.tsx`.

## Priority 4 & 5 — `WallpaperView` / `LockScreenView` & Lyrics Preset Count
- **Problem:** `ATMOS_WALKTHROUGH/ATMOS_FEATURE_AUDIT.md` misstated `16 motion presets` while listing 20, and documentation needed crisp separation of actual `HWND_BOTTOM` / fullscreen stage behavior vs incomplete `WorkerW` / `Win+L` native OS integrations.
- **Fix:** Verified 20 presets in `src/features/lyrics/lyricsMotions.ts`, corrected `ATMOS_WALKTHROUGH/ATMOS_FEATURE_AUDIT.md` to `20`, and verified no UI strings claim `WorkerW` parenting or `Win+L` security replacement.

## Priority 6 & 7 — Reproducible Benchmark & Dual-GPU Selection
- **Problem:** `benchmark.ts` lacked `low1PercentFps`, `p99FrameMs`, and `audioToVisualLatencyMs`. `hardwareCapabilities.ts` passed `powerPreference: "high-performance"` during initial WebGL2/WebGPU capability probing, needlessly waking the NVIDIA RTX 3050 dGPU on hybrid laptops.
- **Fix:** Added `low1PercentFps`, `p99FrameMs`, and `audioToVisualLatencyMs` to `src/features/scenes/gpu/benchmark.ts` (+ `benchmark.test.ts`). Changed `detectWebGL2Info()` to `powerPreference: "default"` and `probeWebGPUSupport()` to default adapter selection in `src/lib/hardwareCapabilities.ts`.

## Priority 8 — Multi-Monitor, DPI Scaling, Display Removal/Restoration
- **Problem:** `toggle_wallpaper_internal` converted physical origin `(pos.x, pos.y)` by dividing by `scale_factor`, which can drift on mixed-DPI multi-monitor layouts, and changing `wallpaper_monitor_index` in `update_app_settings` did not reposition an already-open wallpaper window.
- **Fix:** Added `resolve_monitor_bounds` (`PhysicalMonitorRect`) using `tauri::PhysicalPosition` / `PhysicalSize` and live repositioning in `update_app_settings` (`src-tauri/src/commands/mod.rs`), plus `resolves_multi_monitor_bounds_and_handles_display_removal_and_restoration`.

## Priority 9 — `.atmos` Theme Import Audit
- **Problem:** Needed explicit verification against oversized payloads, malformed JSON, out-of-range numeric fields, invalid hex, and path/URI injection.
- **Fix:** Added `file://` and `data:` checks to `validate_safe_text` and added regression tests in `src-tauri/src/themes/validator.rs`.

## Priority 10, 11, 12 — Notices, Release Infrastructure & Test Report
- Generated `THIRD_PARTY_NOTICES.md`, `docs/RELEASE_INFRASTRUCTURE.md`, and `TEST_REPORT.md` from actual observed dependency metadata and command outputs.
