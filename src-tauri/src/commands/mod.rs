use crate::audio::{PulseConfigPatch, PulseState};
use crate::events;
use crate::licensing::{EntitlementId, LicenseState};
use crate::lyrics::{
    default_music_search_dirs, fetch_lrclib_opt_in, normalize_track_key, scan_local_lrc_for_track,
    TrackLyricsLookupResult, TrackLyricsRecord,
};
use crate::media::{MediaAdapter, MediaCommandAction, MediaState};
use crate::scene::{SceneConfig, SceneId, ScenePatch};
use crate::state::{AppSnapshot, AppState};
use crate::storage::{AppSettings, AppSettingsPatch, PersonalModeId};
use crate::widgets::WidgetConfig;
use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_updater::UpdaterExt;
use std::sync::{atomic::{AtomicU64, Ordering}, Arc};

#[tauri::command]
pub async fn check_for_app_updates(
    app: AppHandle,
    channel: String,
) -> Result<crate::updater::AppUpdateCheck, String> {
    use crate::updater::{resolve_published_manifest, AppUpdateCheck, AppUpdateInfo, UpdateChannel};

    let update_channel = UpdateChannel::parse(&channel)?;
    let channel_name = match update_channel {
        UpdateChannel::Stable => "stable",
        UpdateChannel::Beta => "beta",
    };
    let Some(manifest_url) = resolve_published_manifest(update_channel).await? else {
        let message = match update_channel {
            UpdateChannel::Stable => {
                "No published stable update manifest is available yet. A stable release with latest.json must be published first."
            }
            UpdateChannel::Beta => {
                "No published beta update manifest is available yet. Draft release candidates are not offered to installed apps."
            }
        };
        return Ok(AppUpdateCheck {
            channel: channel_name.to_string(),
            manifest_available: false,
            update: None,
            message: Some(message.to_string()),
        });
    };

    let endpoint = tauri::Url::parse(&manifest_url)
        .map_err(|error| format!("The published update manifest URL is invalid: {error}"))?;
    let updater = app
        .updater_builder()
        .endpoints(vec![endpoint])
        .map_err(|error| format!("Could not configure the update channel: {error}"))?
        .build()
        .map_err(|error| format!("Could not initialise the secure updater: {error}"))?;

    let update = updater
        .check()
        .await
        .map_err(|error| format!("Could not check the published update manifest: {error}"))?;

    let info = update.map(|update| AppUpdateInfo {
        version: update.version,
        body: update.body,
        date: update.date.map(|date| date.to_string()),
        manifest_url,
        signature_present: !update.signature.trim().is_empty(),
    });

    Ok(AppUpdateCheck {
        channel: channel_name.to_string(),
        manifest_available: true,
        update: info,
        message: None,
    })
}

#[tauri::command]
pub async fn install_app_update(
    app: AppHandle,
    channel: String,
    expected_version: String,
) -> Result<(), String> {
    use crate::updater::{resolve_published_manifest, AppUpdateProgress, UpdateChannel};

    let update_channel = UpdateChannel::parse(&channel)?;
    let Some(manifest_url) = resolve_published_manifest(update_channel).await? else {
        return Err("The published update manifest is no longer available.".into());
    };
    let endpoint = tauri::Url::parse(&manifest_url)
        .map_err(|error| format!("The published update manifest URL is invalid: {error}"))?;
    let updater = app
        .updater_builder()
        .endpoints(vec![endpoint])
        .map_err(|error| format!("Could not configure the update channel: {error}"))?
        .build()
        .map_err(|error| format!("Could not initialise the secure updater: {error}"))?;
    let update = updater
        .check()
        .await
        .map_err(|error| format!("Could not re-check the update before installation: {error}"))?
        .ok_or_else(|| "This release is no longer newer than the installed version.".to_string())?;

    if update.version != expected_version {
        return Err(format!(
            "The available release changed from {expected_version} to {}. Check for updates again before installing.",
            update.version
        ));
    }
    if update.signature.trim().is_empty() {
        return Err("The update has no signature. Installation was blocked for security.".into());
    }

    let progress_app = app.clone();
    let finished_app = app.clone();
    let downloaded_bytes = Arc::new(AtomicU64::new(0));
    let progress_counter = Arc::clone(&downloaded_bytes);
    let finished_counter = Arc::clone(&downloaded_bytes);
    progress_app
        .emit(
            "atmos://updater-progress",
            AppUpdateProgress {
                stage: "started".into(),
                downloaded_bytes: 0,
                total_bytes: None,
            },
        )
        .map_err(|error| format!("Could not start update progress reporting: {error}"))?;

    update
        .download_and_install(
            move |chunk_length, total_bytes| {
                let downloaded = progress_counter
                    .fetch_add(chunk_length as u64, Ordering::Relaxed)
                    .saturating_add(chunk_length as u64);
                let _ = progress_app.emit(
                    "atmos://updater-progress",
                    AppUpdateProgress {
                        stage: "progress".into(),
                        downloaded_bytes: downloaded,
                        total_bytes,
                    },
                );
            },
            move || {
                let downloaded = finished_counter.load(Ordering::Relaxed);
                let _ = finished_app.emit(
                    "atmos://updater-progress",
                    AppUpdateProgress {
                        stage: "finished".into(),
                        downloaded_bytes: downloaded,
                        total_bytes: Some(downloaded),
                    },
                );
            },
        )
        .await
        .map_err(|error| format!("The signed update could not be downloaded or installed: {error}"))
}

#[tauri::command]
pub fn get_license_state(state: State<'_, AppState>) -> LicenseState {
    state.license.snapshot()
}

#[tauri::command]
pub fn activate_peach_license(
    app: AppHandle,
    state: State<'_, AppState>,
    license_key: String,
) -> Result<LicenseState, String> {
    let res = state.license.activate(&license_key)?;
    events::emit_snapshot(&app, &state.snapshot());
    Ok(res)
}

#[tauri::command]
pub fn deactivate_peach_device(
    app: AppHandle,
    state: State<'_, AppState>,
    machine_id: Option<String>,
) -> Result<LicenseState, String> {
    let res = state.license.deactivate_device(machine_id.as_deref())?;
    events::emit_snapshot(&app, &state.snapshot());
    Ok(res)
}

#[tauri::command]
pub fn revalidate_peach_license(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<LicenseState, String> {
    let res = state.license.revalidate()?;
    events::emit_snapshot(&app, &state.snapshot());
    Ok(res)
}

#[tauri::command]
pub fn get_app_snapshot(state: State<'_, AppState>) -> AppSnapshot {
    state.snapshot()
}

#[tauri::command]
pub fn set_active_scene(
    app: AppHandle,
    state: State<'_, AppState>,
    scene_id: SceneId,
) -> Result<SceneConfig, String> {
    if matches!(scene_id, SceneId::Aurora | SceneId::Pulse) {
        state
            .license
            .require_entitlement(EntitlementId::PeachPremiumScenes)?;
    }
    let config = state.set_active_scene(scene_id)?;
    events::emit_snapshot(&app, &state.snapshot());
    Ok(config)
}

#[tauri::command]
pub fn update_scene_config(
    app: AppHandle,
    state: State<'_, AppState>,
    patch: ScenePatch,
) -> Result<SceneConfig, String> {
    let config = state.update_scene_config(patch)?;
    events::emit_snapshot(&app, &state.snapshot());
    Ok(config)
}

#[tauri::command]
pub fn refresh_media_state(app: AppHandle, state: State<'_, AppState>) -> MediaState {
    let preferred = state
        .preferred_media_session_id
        .lock()
        .ok()
        .and_then(|g| g.clone());
    let media = state.media_adapter.snapshot(preferred.as_deref());
    events::emit_media(&app, &media);
    media
}

#[tauri::command]
pub fn select_media_session(
    app: AppHandle,
    state: State<'_, AppState>,
    session_id: String,
) -> MediaState {
    if let Ok(mut guard) = state.preferred_media_session_id.lock() {
        *guard = Some(session_id.clone());
    }
    let media = state.media_adapter.snapshot(Some(&session_id));
    events::emit_media(&app, &media);
    media
}

#[tauri::command]
pub fn send_media_command(
    app: AppHandle,
    state: State<'_, AppState>,
    action: MediaCommandAction,
) -> Result<MediaState, String> {
    let preferred = state
        .preferred_media_session_id
        .lock()
        .ok()
        .and_then(|g| g.clone());
    let media = state
        .media_adapter
        .send_command(action, preferred.as_deref())?;
    events::emit_media(&app, &media);
    Ok(media)
}

#[tauri::command]
pub fn set_pulse_enabled(app: AppHandle, state: State<'_, AppState>, enabled: bool) -> PulseState {
    let pulse = state.audio_engine.set_enabled(enabled);
    events::emit_pulse_state(&app, &pulse);
    pulse
}

#[tauri::command]
pub fn update_pulse_config(
    app: AppHandle,
    state: State<'_, AppState>,
    patch: PulseConfigPatch,
) -> Result<PulseState, String> {
    let uses_advanced_eq = patch.selected_device_id.is_some()
        || patch.bass_gain.is_some_and(|v| (v - 1.0).abs() > 0.01)
        || patch.mid_gain.is_some_and(|v| (v - 1.0).abs() > 0.01)
        || patch.high_gain.is_some_and(|v| (v - 1.0).abs() > 0.01);
    if uses_advanced_eq {
        state
            .license
            .require_entitlement(EntitlementId::PeachAdvancedVisualizer)?;
    }
    let pulse = state.audio_engine.update_config(
        patch.selected_device_id,
        patch.sensitivity,
        patch.animation_intensity,
        patch.bass_gain,
        patch.mid_gain,
        patch.high_gain,
    );
    events::emit_pulse_state(&app, &pulse);
    Ok(pulse)
}

#[tauri::command]
pub fn refresh_audio_devices(app: AppHandle, state: State<'_, AppState>) -> PulseState {
    let pulse = state.audio_engine.refresh_devices();
    events::emit_pulse_state(&app, &pulse);
    pulse
}

#[tauri::command]
pub fn save_widget_config(
    app: AppHandle,
    state: State<'_, AppState>,
    widget: WidgetConfig,
) -> Result<Vec<WidgetConfig>, String> {
    if matches!(
        widget.kind,
        crate::widgets::WidgetKind::AudioWaveform
            | crate::widgets::WidgetKind::SceneSwitcher
            | crate::widgets::WidgetKind::PersonalQuote
            | crate::widgets::WidgetKind::LyricsSync
    ) {
        state
            .license
            .require_entitlement(EntitlementId::PeachAdvancedWidgets)?;
    }
    let list = state
        .store
        .upsert_widget(&widget)
        .map_err(|e| format!("Failed to save widget config: {e}"))?;
    events::emit_snapshot(&app, &state.snapshot());
    Ok(list)
}

#[tauri::command]
pub fn reset_widgets_layout(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Vec<WidgetConfig>, String> {
    let list = state
        .store
        .reset_widgets()
        .map_err(|e| format!("Failed to reset widgets: {e}"))?;
    events::emit_snapshot(&app, &state.snapshot());
    Ok(list)
}

#[tauri::command]
pub fn apply_personal_mode(
    app: AppHandle,
    state: State<'_, AppState>,
    mode_id: PersonalModeId,
) -> Result<AppSnapshot, String> {
    let snapshot = state.apply_personal_mode(mode_id)?;
    events::emit_snapshot(&app, &snapshot);
    Ok(snapshot)
}

#[tauri::command]
pub fn select_theme(
    app: AppHandle,
    state: State<'_, AppState>,
    theme_id: String,
) -> Result<AppSnapshot, String> {
    let snapshot = state.snapshot();
    if !snapshot.themes.iter().any(|t| t.theme.id == theme_id) {
        return Err(format!("Unknown theme id `{theme_id}`."));
    }
    state.update_settings(AppSettingsPatch {
        active_theme_id: Some(theme_id),
        ..Default::default()
    })?;
    let updated = state.snapshot();
    events::emit_snapshot(&app, &updated);
    Ok(updated)
}

#[tauri::command]
pub fn import_atmos_theme(
    app: AppHandle,
    state: State<'_, AppState>,
    raw_json: String,
) -> Result<AppSnapshot, String> {
    state
        .license
        .require_entitlement(EntitlementId::PeachThemeStudio)?;
    let saved = state.store.save_imported_theme(&raw_json)?;
    state.update_settings(AppSettingsPatch {
        active_theme_id: Some(saved.theme.id),
        ..Default::default()
    })?;
    let updated = state.snapshot();
    events::emit_snapshot(&app, &updated);
    Ok(updated)
}

#[tauri::command]
pub fn export_atmos_theme(state: State<'_, AppState>, theme_id: String) -> Result<String, String> {
    state
        .license
        .require_entitlement(EntitlementId::PeachThemeStudio)?;
    let snapshot = state.snapshot();
    let theme = snapshot
        .themes
        .into_iter()
        .find(|t| t.theme.id == theme_id)
        .map(|r| r.theme)
        .ok_or_else(|| format!("Theme `{theme_id}` not found."))?;
    serde_json::to_string_pretty(&theme).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn export_atmos_theme_file(
    app: AppHandle,
    state: State<'_, AppState>,
    theme_id: String,
) -> Result<String, String> {
    state
        .license
        .require_entitlement(EntitlementId::PeachThemeStudio)?;
    let snapshot = state.snapshot();
    let theme = snapshot
        .themes
        .into_iter()
        .find(|t| t.theme.id == theme_id)
        .map(|r| r.theme)
        .ok_or_else(|| format!("Theme `{theme_id}` not found."))?;

    let json = serde_json::to_string_pretty(&theme).map_err(|e| e.to_string())?;
    let base_dir = app
        .path()
        .download_dir()
        .or_else(|_| app.path().document_dir())
        .or_else(|_| app.path().app_data_dir())
        .map_err(|e| format!("Unable to locate export folder: {e}"))?;
    std::fs::create_dir_all(&base_dir)
        .map_err(|e| format!("Unable to prepare export folder: {e}"))?;

    let safe_id: String = theme
        .id
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .collect();
    let filename = if safe_id.is_empty() {
        "theme.atmos.json".to_string()
    } else {
        format!("{safe_id}.atmos.json")
    };
    let dest = base_dir.join(filename);
    std::fs::write(&dest, json).map_err(|e| format!("Failed to write theme file: {e}"))?;
    Ok(dest.to_string_lossy().to_string())
}

#[tauri::command]
pub fn update_app_settings(
    app: AppHandle,
    state: State<'_, AppState>,
    patch: AppSettingsPatch,
) -> Result<AppSettings, String> {
    let startup_changed = patch.launch_on_startup;
    let edit_mode_changed = patch.wallpaper_edit_mode;
    let wallpaper_widgets_changed = patch.wallpaper_show_widgets;
    let monitor_changed = patch.wallpaper_monitor_index.is_some();
    if patch
        .wallpaper_monitor_index
        .is_some_and(|idx| idx > Some(0))
    {
        state
            .license
            .require_entitlement(EntitlementId::PeachMultiMonitor)?;
    }
    let settings = state.update_settings(patch)?;
    if let Some(companion) = app.get_webview_window("companion") {
        let _ = companion.set_always_on_top(settings.companion_always_on_top);
        let _ = companion.set_skip_taskbar(settings.companion_skip_taskbar);
        #[cfg(windows)]
        crate::platform::windows::windows_window::set_companion_click_through(
            &companion,
            settings.companion_click_through,
        );
    }
    #[cfg(windows)]
    if let Some(enabled) = startup_changed {
        crate::platform::windows::windows_window::set_windows_startup_enabled(enabled);
    }
    #[cfg(windows)]
    if edit_mode_changed.is_some() || wallpaper_widgets_changed.is_some() {
        if let Some(wp) = app.get_webview_window("wallpaper") {
            let input_enabled = settings.wallpaper_show_widgets || settings.wallpaper_edit_mode;
            crate::platform::windows::windows_window::set_wallpaper_click_through(
                &wp,
                !input_enabled,
            );
        }
    }
    if monitor_changed {
        if let Some(wp) = app.get_webview_window("wallpaper") {
            let bounds = resolve_app_wallpaper_bounds(&app, settings.wallpaper_monitor_index);
            let _ = wp.set_position(tauri::PhysicalPosition::new(bounds.x, bounds.y));
            let _ = wp.set_size(tauri::PhysicalSize::new(bounds.width, bounds.height));
        }
    }
    events::emit_snapshot(&app, &state.snapshot());
    Ok(settings)
}

#[tauri::command]
pub fn show_main_window_cmd(app: AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
    }
}

#[tauri::command]
pub async fn toggle_companion_window(
    app: AppHandle,
    state: State<'_, AppState>,
    visible: Option<bool>,
) -> Result<bool, String> {
    toggle_companion_internal(&app, &state, visible)
}

pub fn toggle_companion_internal(
    app: &AppHandle,
    state: &AppState,
    visible: Option<bool>,
) -> Result<bool, String> {
    let current = state.settings.lock().map(|g| g.clone()).unwrap_or_default();
    let target_visible = visible.unwrap_or(!current.companion_visible);

    if target_visible {
        let orb_width = 88.0;
        let orb_height = 88.0;
        let monitor = app.primary_monitor().ok().flatten().or_else(|| {
            app.get_webview_window("main")
                .and_then(|w| w.current_monitor().ok().flatten())
        });
        let (x, y) = if let Some(mon) = monitor {
            let scale = mon.scale_factor().max(1.0);
            let pos = mon.position();
            let size = mon.size();
            let mon_x = pos.x as f64 / scale;
            let mon_y = pos.y as f64 / scale;
            let mon_w = size.width as f64 / scale;
            (mon_x + (mon_w - orb_width) / 2.0, mon_y + 12.0)
        } else {
            (780.0, 12.0)
        };

        let win = if let Some(existing) = app.get_webview_window("companion") {
            existing
        } else {
            WebviewWindowBuilder::new(
                app,
                "companion",
                WebviewUrl::App("index.html?window=companion".into()),
            )
            .on_navigation(crate::is_trusted_webview_url)
            .title("Atmos Orb")
            .position(x, y)
            .inner_size(orb_width, orb_height)
            .transparent(true)
            .decorations(false)
            .shadow(false)
            .always_on_top(current.companion_always_on_top)
            .skip_taskbar(current.companion_skip_taskbar)
            .resizable(false)
            .visible(false)
            .build()
            .map_err(|e| format!("Failed to create companion orb window: {e}"))?
        };

        let _ = win.set_always_on_top(current.companion_always_on_top);
        let _ = win.set_skip_taskbar(current.companion_skip_taskbar);
        let _ = win.set_position(tauri::LogicalPosition::new(x, y));
        let _ = win.set_size(tauri::LogicalSize::new(orb_width, orb_height));

        #[cfg(windows)]
        {
            crate::platform::windows::windows_window::set_companion_hit_region(&win);
            crate::platform::windows::windows_window::show_without_activating(&win);
            crate::platform::windows::windows_window::set_companion_click_through(
                &win,
                current.companion_click_through,
            );
        }
        #[cfg(not(windows))]
        let _ = win.show();
        events::emit_window_visibility(
            app,
            &events::WindowVisibilityEvent {
                window: "companion".into(),
                visible: true,
                minimized: false,
                focused: false,
            },
        );
    } else if let Some(existing) = app.get_webview_window("companion") {
        let _ = existing.hide();
        events::emit_window_visibility(
            app,
            &events::WindowVisibilityEvent {
                window: "companion".into(),
                visible: false,
                minimized: false,
                focused: false,
            },
        );
    }

    state.update_settings(AppSettingsPatch {
        companion_visible: Some(target_visible),
        ..Default::default()
    })?;

    events::emit_snapshot(app, &state.snapshot());
    Ok(target_visible)
}

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MonitorInfo {
    pub index: usize,
    pub name: String,
    pub width: u32,
    pub height: u32,
    pub is_primary: bool,
}

#[tauri::command]
pub fn list_monitors(app: AppHandle) -> Vec<MonitorInfo> {
    let primary_name = app
        .primary_monitor()
        .ok()
        .flatten()
        .and_then(|m| m.name().cloned());
    app.available_monitors()
        .unwrap_or_default()
        .into_iter()
        .enumerate()
        .map(|(index, mon)| {
            let raw_name = mon
                .name()
                .cloned()
                .unwrap_or_else(|| format!("Display {}", index + 1));
            let is_primary = primary_name.as_deref() == Some(raw_name.as_str())
                || (primary_name.is_none() && index == 0);
            let size = mon.size();
            MonitorInfo {
                index,
                name: format!("Display {} ({}×{})", index + 1, size.width, size.height),
                width: size.width,
                height: size.height,
                is_primary,
            }
        })
        .collect()
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct PhysicalMonitorRect {
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
}

pub fn resolve_monitor_bounds(
    monitors: &[PhysicalMonitorRect],
    requested_index: Option<usize>,
    primary_index: Option<usize>,
) -> PhysicalMonitorRect {
    if let Some(idx) = requested_index {
        if let Some(rect) = monitors.get(idx) {
            return *rect;
        }
    }
    if let Some(p_idx) = primary_index {
        if let Some(rect) = monitors.get(p_idx) {
            return *rect;
        }
    }
    monitors.first().copied().unwrap_or(PhysicalMonitorRect {
        x: 0,
        y: 0,
        width: 1920,
        height: 1080,
    })
}

fn physical_monitor_rect(x: i32, y: i32, width: u32, height: u32) -> PhysicalMonitorRect {
    PhysicalMonitorRect {
        x,
        y,
        width: width.max(320),
        height: height.max(240),
    }
}

fn resolve_app_wallpaper_bounds(
    app: &AppHandle,
    requested_index: Option<usize>,
) -> PhysicalMonitorRect {
    let primary = app.primary_monitor().ok().flatten();
    let list = app.available_monitors().unwrap_or_default();
    let rects: Vec<PhysicalMonitorRect> = list
        .iter()
        .map(|monitor| {
            let position = monitor.position();
            let size = monitor.size();
            physical_monitor_rect(position.x, position.y, size.width, size.height)
        })
        .collect();

    // Only use an indexed display when the user explicitly selected one.
    // Otherwise use the OS primary monitor directly, not list order or a possibly
    // missing/duplicated monitor name. Sizes returned here are physical pixels.
    if let Some(index) = requested_index {
        if let Some(selected) = rects.get(index) {
            return *selected;
        }
    }
    if let Some(primary) = primary {
        let position = primary.position();
        let size = primary.size();
        return physical_monitor_rect(position.x, position.y, size.width, size.height);
    }
    rects.first().copied().unwrap_or(PhysicalMonitorRect {
        x: 0,
        y: 0,
        width: 1920,
        height: 1080,
    })
}

#[tauri::command]
pub async fn toggle_wallpaper_window(
    app: AppHandle,
    state: State<'_, AppState>,
    enabled: Option<bool>,
) -> Result<bool, String> {
    toggle_wallpaper_internal(&app, &state, enabled)
}

pub fn toggle_wallpaper_internal(
    app: &AppHandle,
    state: &AppState,
    enabled: Option<bool>,
) -> Result<bool, String> {
    let current = state.settings.lock().map(|g| g.clone()).unwrap_or_default();
    let target_enabled = enabled.unwrap_or(!current.desktop_wallpaper_enabled);

    if target_enabled {
        // Keep the separate floating Orb out of the desktop wallpaper surface.
        // The wallpaper itself must never reveal or activate the companion overlay.
        if let Some(companion) = app.get_webview_window("companion") {
            let _ = companion.hide();
        }
        let bounds = resolve_app_wallpaper_bounds(app, current.wallpaper_monitor_index);

        let win = if let Some(existing) = app.get_webview_window("wallpaper") {
            existing
        } else {
            WebviewWindowBuilder::new(
                app,
                "wallpaper",
                WebviewUrl::App("index.html?window=wallpaper".into()),
            )
            .on_navigation(crate::is_trusted_webview_url)
            .title("Atmos Wallpaper")
            .position(bounds.x as f64, bounds.y as f64)
            .inner_size(bounds.width as f64, bounds.height as f64)
            .decorations(false)
            .transparent(false)
            .always_on_top(false)
            .skip_taskbar(true)
            .shadow(false)
            .resizable(false)
            .focused(false)
            .visible(false)
            .build()
            .map_err(|e| format!("Failed to create desktop wallpaper window: {e}"))?
        };

        let _ = win.set_skip_taskbar(true);
        let _ = win.set_always_on_top(false);
        let _ = win.set_position(tauri::PhysicalPosition::new(bounds.x, bounds.y));
        let _ = win.set_size(tauri::PhysicalSize::new(bounds.width, bounds.height));

        #[cfg(windows)]
        {
            crate::platform::windows::windows_window::pin_to_desktop_bottom(&win);
            crate::platform::windows::windows_window::set_wallpaper_click_through(
                &win,
                !(current.wallpaper_show_widgets || current.wallpaper_edit_mode),
            );
        }
        #[cfg(not(windows))]
        let _ = win.show();

        events::emit_window_visibility(
            app,
            &events::WindowVisibilityEvent {
                window: "wallpaper".into(),
                visible: true,
                minimized: false,
                focused: false,
            },
        );
    } else if let Some(existing) = app.get_webview_window("wallpaper") {
        let _ = existing.hide();
        events::emit_window_visibility(
            app,
            &events::WindowVisibilityEvent {
                window: "wallpaper".into(),
                visible: false,
                minimized: false,
                focused: false,
            },
        );
    }

    state.update_settings(AppSettingsPatch {
        desktop_wallpaper_enabled: Some(target_enabled),
        companion_visible: if target_enabled { Some(false) } else { None },
        ..Default::default()
    })?;

    events::emit_snapshot(app, &state.snapshot());
    Ok(target_enabled)
}

fn lyrics_quality(source: &str, raw_lrc: &str) -> u8 {
    // A user-authored record is intentionally authoritative. Enhanced LRC word
    // timing outranks provider line-sync, which outranks local line-sync and plain text.
    if source == "manual" {
        return 5;
    }
    let has_word_timing = raw_lrc.contains("]<") || raw_lrc.contains("><");
    if has_word_timing {
        return 4;
    }
    match source {
        "lrclib-lyricsfile" | "lrclib-synced" => 3,
        value if value.starts_with("local:") => 2,
        "lrclib-plain" => 1,
        _ => 1,
    }
}

#[tauri::command]
pub fn get_track_lyrics(
    app: AppHandle,
    state: State<'_, AppState>,
    title: String,
    artist: String,
    album: Option<String>,
    duration_secs: Option<f64>,
    force_online: Option<bool>,
) -> TrackLyricsLookupResult {
    let track_key = normalize_track_key(&title, &artist);
    if track_key.is_empty() {
        return TrackLyricsLookupResult {
            record: None,
            message: Some("No active track metadata".into()),
        };
    }

    let force_online = force_online.unwrap_or(false);
    let cached = state.store.load_lyrics(&track_key);
    let mut fallback = cached.clone();

    // Keep a manual record or already word-synced lyrics immediately. Otherwise
    // retain the cached record on screen while LRCLIB checks for better word timing.
    if !force_online {
        if let Some(record) = fallback.as_ref() {
            if lyrics_quality(&record.source, &record.raw_lrc) >= 4 {
                return TrackLyricsLookupResult {
                    record: Some(record.clone()),
                    message: None,
                };
            }
        }
    }

    // Local .lrc files remain a fallback, not a reason to skip online lookup.
    // Manual refresh intentionally bypasses local scanning and the cache.
    if !force_online && fallback.is_none() {
        let app_lyrics_dir = app
            .path()
            .app_data_dir()
            .unwrap_or_else(|_| std::env::temp_dir().join("atmos"))
            .join("lyrics");
        let search_dirs = default_music_search_dirs(app_lyrics_dir);
        if let Some((raw_lrc, source)) = scan_local_lrc_for_track(&search_dirs, &title, &artist) {
            if let Ok(saved) = state
                .store
                .save_lyrics(&track_key, &title, &artist, &raw_lrc, &source, 0)
            {
                fallback = Some(saved);
            }
        }
    }

    let online_enabled = force_online
        || state
            .settings
            .lock()
            .map(|settings| settings.lyrics_online_lookup)
            .unwrap_or(false);

    if !online_enabled {
        return TrackLyricsLookupResult {
            record: fallback,
            message: Some(
                "Online lyrics lookup is disabled; showing saved or local lyrics when available."
                    .into(),
            ),
        };
    }

    match fetch_lrclib_opt_in(&title, &artist, album.as_deref(), duration_secs) {
        Ok(Some((raw_lrc, source))) => {
            let candidate_quality = lyrics_quality(source, &raw_lrc);
            let fallback_quality = fallback
                .as_ref()
                .map(|record| lyrics_quality(&record.source, &record.raw_lrc))
                .unwrap_or(0);

            if fallback.is_some()
                && (candidate_quality < fallback_quality
                    || (!force_online && candidate_quality == fallback_quality))
            {
                TrackLyricsLookupResult {
                    record: fallback,
                    message: Some(
                        "Keeping the saved lyrics; LRCLIB did not return a higher-quality synchronized version."
                            .into(),
                    ),
                }
            } else {
                match state
                    .store
                    .save_lyrics(&track_key, &title, &artist, &raw_lrc, source, 0)
                {
                    Ok(saved) => TrackLyricsLookupResult {
                        record: Some(saved),
                        message: None,
                    },
                    Err(err) => TrackLyricsLookupResult {
                        record: fallback,
                        message: Some(format!(
                            "Could not save refreshed lyrics ({err}); keeping the previous lyrics."
                        )),
                    },
                }
            }
        }
        Ok(None) => TrackLyricsLookupResult {
            record: fallback.clone(),
            message: Some(if fallback.is_some() {
                "No better synchronized lyrics found on LRCLIB; keeping the saved lyrics.".into()
            } else {
                "No matching synchronized lyrics found on LRCLIB.".into()
            }),
        },
        Err(err) => TrackLyricsLookupResult {
            record: fallback,
            message: Some(err),
        },
    }
}

#[tauri::command]
pub fn save_track_lyrics(
    app: AppHandle,
    state: State<'_, AppState>,
    title: String,
    artist: String,
    raw_lrc: String,
    offset_ms: Option<i32>,
) -> Result<TrackLyricsRecord, String> {
    let key = normalize_track_key(&title, &artist);
    if key.is_empty() {
        return Err("Track title is required before saving lyrics.".into());
    }
    let record = state.store.save_lyrics(
        &key,
        &title,
        &artist,
        &raw_lrc,
        "manual",
        offset_ms.unwrap_or(0),
    )?;
    events::emit_lyrics_updated(&app, &record.track_key);
    Ok(record)
}

#[tauri::command]
pub fn update_lyrics_offset(
    app: AppHandle,
    state: State<'_, AppState>,
    track_key: String,
    offset_ms: i32,
) -> Result<Option<TrackLyricsRecord>, String> {
    let res = state.store.update_lyrics_offset(&track_key, offset_ms)?;
    events::emit_lyrics_updated(&app, &track_key);
    Ok(res)
}

#[tauri::command]
pub fn delete_track_lyrics(
    app: AppHandle,
    state: State<'_, AppState>,
    track_key: String,
) -> Result<(), String> {
    state.store.delete_lyrics(&track_key)?;
    events::emit_lyrics_updated(&app, &track_key);
    Ok(())
}

#[tauri::command]
pub fn list_saved_lyrics(state: State<'_, AppState>) -> Vec<TrackLyricsRecord> {
    state.store.list_lyrics_library()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lyrics_quality_prefers_manual_and_word_timed_records_over_line_sync() {
        assert_eq!(lyrics_quality("manual", "[00:01.00]plain line"), 5);
        assert_eq!(
            lyrics_quality("lrclib-lyricsfile", "[00:01.00]<00:01.00>Hello"),
            4
        );
        assert_eq!(
            lyrics_quality("local:/music/song.lrc", "[00:01.00]<00:01.00>Hello"),
            4
        );
        assert_eq!(lyrics_quality("lrclib-synced", "[00:01.00]Hello"), 3);
        assert_eq!(lyrics_quality("local:/music/song.lrc", "[00:01.00]Hello"), 2);
        assert_eq!(lyrics_quality("lrclib-plain", "Hello"), 1);
    }

    #[test]
    fn preserves_primary_monitor_physical_1080p_dimensions() {
        assert_eq!(
            physical_monitor_rect(0, 0, 1920, 1080),
            PhysicalMonitorRect {
                x: 0,
                y: 0,
                width: 1920,
                height: 1080,
            }
        );
    }

    #[test]
    fn resolves_multi_monitor_bounds_and_handles_display_removal_and_restoration() {
        let primary = PhysicalMonitorRect {
            x: 0,
            y: 0,
            width: 1920,
            height: 1080,
        };
        let secondary_left_4k = PhysicalMonitorRect {
            x: -3840,
            y: 0,
            width: 3840,
            height: 2160,
        };

        // Two displays: requesting index 1 picks secondary left 4K display
        assert_eq!(
            resolve_monitor_bounds(&[primary, secondary_left_4k], Some(1), Some(0)),
            secondary_left_4k
        );

        // Secondary display unplugged: requesting index 1 falls back cleanly to primary
        assert_eq!(
            resolve_monitor_bounds(&[primary], Some(1), Some(0)),
            primary
        );

        // Secondary display restored: requesting index 1 targets secondary again
        assert_eq!(
            resolve_monitor_bounds(&[primary, secondary_left_4k], Some(1), Some(0)),
            secondary_left_4k
        );

        // No displays detected: safe 1080p fallback
        assert_eq!(
            resolve_monitor_bounds(&[], Some(0), None),
            PhysicalMonitorRect {
                x: 0,
                y: 0,
                width: 1920,
                height: 1080
            }
        );
    }
}
