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
use serde::Serialize;
use std::sync::{Mutex, OnceLock};
use sysinfo::System;
use tauri::{
    webview::{PermissionKind, PermissionResponse},
    window::{Effect, EffectState, EffectsBuilder},
    AppHandle, Manager, State, WebviewUrl, WebviewWindowBuilder,
};

#[tauri::command]
pub fn open_external_url(url: String) -> Result<(), String> {
    let trimmed = url.trim();
    if !crate::is_allowed_external_https_url(trimmed) {
        return Err(
            "Only valid HTTPS external URLs without embedded credentials are permitted.".into(),
        );
    }

    #[cfg(windows)]
    {
        std::process::Command::new("rundll32")
            .args(["url.dll,FileProtocolHandler", trimmed])
            .spawn()
            .map_err(|e| format!("Failed to open browser: {e}"))?;
        Ok(())
    }

    #[cfg(not(windows))]
    {
        Err("External URL opening is only supported on Windows.".into())
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemMetrics {
    pub cpu_usage_percent: f32,
    pub used_memory_bytes: u64,
    pub total_memory_bytes: u64,
    pub core_count: usize,
    pub battery_present: Option<bool>,
    pub battery_percent: Option<u8>,
    pub ac_connected: Option<bool>,
    pub charging: Option<bool>,
    pub battery_saver: Option<bool>,
    pub gpu_memory_used_bytes: Option<u64>,
    pub gpu_memory_budget_bytes: Option<u64>,
    pub gpu_adapter_name: Option<String>,
}

#[derive(Debug, Default)]
struct BatteryStatus {
    battery_present: Option<bool>,
    battery_percent: Option<u8>,
    ac_connected: Option<bool>,
    charging: Option<bool>,
    battery_saver: Option<bool>,
}

#[cfg(windows)]
fn read_battery_status() -> BatteryStatus {
    use windows::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};

    let mut status = SYSTEM_POWER_STATUS::default();
    if unsafe { GetSystemPowerStatus(&mut status) }.is_err() {
        return BatteryStatus::default();
    }

    let battery_present = match status.BatteryFlag {
        128 => Some(false),
        255 => None,
        _ => Some(true),
    };
    let battery_percent = if battery_present == Some(true) && status.BatteryLifePercent <= 100 {
        Some(status.BatteryLifePercent)
    } else {
        None
    };
    let ac_connected = match status.ACLineStatus {
        0 => Some(false),
        1 => Some(true),
        _ => None,
    };
    let charging = if battery_present == Some(true) {
        Some(status.BatteryFlag & 8 != 0)
    } else {
        None
    };
    let battery_saver = Some(status.SystemStatusFlag != 0);

    BatteryStatus {
        battery_present,
        battery_percent,
        ac_connected,
        charging,
        battery_saver,
    }
}

#[cfg(not(windows))]
fn read_battery_status() -> BatteryStatus {
    BatteryStatus::default()
}

#[cfg(windows)]
fn read_gpu_memory_status() -> (Option<u64>, Option<u64>, Option<String>) {
    use windows::core::Interface;
    use windows::Win32::Graphics::Dxgi::{
        CreateDXGIFactory1, IDXGIAdapter3, IDXGIFactory1, DXGI_MEMORY_SEGMENT_GROUP_LOCAL,
        DXGI_QUERY_VIDEO_MEMORY_INFO,
    };

    let Ok(factory) = (unsafe { CreateDXGIFactory1::<IDXGIFactory1>() }) else {
        return (None, None, None);
    };

    let mut adapter_index = 0;
    let mut best: Option<(u64, u64, String)> = None;
    loop {
        let Ok(adapter) = (unsafe { factory.EnumAdapters1(adapter_index) }) else {
            break;
        };
        adapter_index += 1;

        let Ok(description) = (unsafe { adapter.GetDesc1() }) else {
            continue;
        };
        let Ok(adapter3) = adapter.cast::<IDXGIAdapter3>() else {
            continue;
        };

        let mut info = DXGI_QUERY_VIDEO_MEMORY_INFO::default();
        if unsafe { adapter3.QueryVideoMemoryInfo(0, DXGI_MEMORY_SEGMENT_GROUP_LOCAL, &mut info) }
            .is_err()
            || info.Budget == 0
        {
            continue;
        }

        let should_replace = match &best {
            Some((best_usage, _, _)) => info.CurrentUsage > *best_usage,
            None => true,
        };
        if should_replace {
            let adapter_name = String::from_utf16_lossy(&description.Description)
                .trim_end_matches('\0')
                .trim()
                .to_string();
            best = Some((info.CurrentUsage, info.Budget, adapter_name));
        }
    }

    match best {
        Some((used, budget, name)) => (Some(used), Some(budget), Some(name)),
        None => (None, None, None),
    }
}

#[cfg(not(windows))]
fn read_gpu_memory_status() -> (Option<u64>, Option<u64>, Option<String>) {
    (None, None, None)
}

static SYSTEM_METRICS: OnceLock<Mutex<System>> = OnceLock::new();

#[tauri::command]
pub fn get_system_metrics() -> SystemMetrics {
    let sampler = SYSTEM_METRICS.get_or_init(|| Mutex::new(System::new()));
    let Ok(mut system) = sampler.lock() else {
        return SystemMetrics {
            cpu_usage_percent: 0.0,
            used_memory_bytes: 0,
            total_memory_bytes: 0,
            core_count: 0,
            battery_present: None,
            battery_percent: None,
            ac_connected: None,
            charging: None,
            battery_saver: None,
            gpu_memory_used_bytes: None,
            gpu_memory_budget_bytes: None,
            gpu_adapter_name: None,
        };
    };
    system.refresh_cpu();
    system.refresh_memory();
    let battery = read_battery_status();
    let (gpu_memory_used_bytes, gpu_memory_budget_bytes, gpu_adapter_name) =
        read_gpu_memory_status();
    SystemMetrics {
        cpu_usage_percent: system.global_cpu_info().cpu_usage().clamp(0.0, 100.0),
        used_memory_bytes: system.used_memory(),
        total_memory_bytes: system.total_memory(),
        core_count: system.cpus().len(),
        battery_present: battery.battery_present,
        battery_percent: battery.battery_percent,
        ac_connected: battery.ac_connected,
        charging: battery.charging,
        battery_saver: battery.battery_saver,
        gpu_memory_used_bytes,
        gpu_memory_budget_bytes,
        gpu_adapter_name,
    }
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
            | crate::widgets::WidgetKind::Weather
            | crate::widgets::WidgetKind::CalendarAgenda
            | crate::widgets::WidgetKind::SystemHud
            | crate::widgets::WidgetKind::Battery
            | crate::widgets::WidgetKind::Countdown
            | crate::widgets::WidgetKind::CustomWidget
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
    if let Some(edit_mode) = edit_mode_changed {
        if let Some(wp) = app.get_webview_window("wallpaper") {
            crate::platform::windows::windows_window::set_wallpaper_edit_mode(&wp, edit_mode);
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
        // Start with a tight hit target. CompanionView expands the native
        // window only while its controls are open, avoiding an invisible
        // always-on-top rectangle intercepting clicks across the desktop.
        let orb_width = if current.companion_mini_dot {
            44.0
        } else {
            96.0
        };
        let orb_height = orb_width;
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

/// Show or hide the transparent, always-on-top Atmos AI surface.
#[tauri::command]
pub async fn toggle_ai_window(app: AppHandle, visible: Option<bool>) -> Result<bool, String> {
    let currently_visible = app
        .get_webview_window("ai")
        .and_then(|window| window.is_visible().ok())
        .unwrap_or(false);
    let target_visible = visible.unwrap_or(!currently_visible);

    if target_visible {
        const WIDTH: f64 = 560.0;
        const HEIGHT: f64 = 740.0;
        let monitor = app.primary_monitor().ok().flatten().or_else(|| {
            app.get_webview_window("main")
                .and_then(|window| window.current_monitor().ok().flatten())
        });
        let (x, y) = if let Some(monitor) = monitor {
            let scale = monitor.scale_factor().max(1.0);
            let position = monitor.position();
            let size = monitor.size();
            let left = position.x as f64 / scale;
            let top = position.y as f64 / scale;
            let width = size.width as f64 / scale;
            let height = size.height as f64 / scale;
            (
                left + ((width - WIDTH) / 2.0).max(12.0),
                top + ((height - HEIGHT) / 2.0).max(12.0),
            )
        } else {
            (80.0, 80.0)
        };

        let window = if let Some(existing) = app.get_webview_window("ai") {
            existing
        } else {
            WebviewWindowBuilder::new(&app, "ai", WebviewUrl::App("index.html?window=ai".into()))
                .on_navigation(crate::is_trusted_webview_url)
                .on_permission_request(|_, kind| match kind {
                    PermissionKind::Microphone => PermissionResponse::Default,
                    _ => PermissionResponse::Deny,
                })
                .effects(
                    EffectsBuilder::new()
                        .effect(Effect::Acrylic)
                        .state(EffectState::Active)
                        .build(),
                )
                .title("Atmos Intelligence")
                .position(x, y)
                .inner_size(WIDTH, HEIGHT)
                .transparent(true)
                .decorations(false)
                .shadow(false)
                .always_on_top(true)
                .skip_taskbar(true)
                .resizable(false)
                .focused(true)
                .visible(false)
                .build()
                .map_err(|error| format!("Failed to create Atmos AI surface: {error}"))?
        };

        let _ = window.set_always_on_top(true);
        let _ = window.set_skip_taskbar(true);
        let _ = window.set_position(tauri::LogicalPosition::new(x, y));
        let _ = window.set_size(tauri::LogicalSize::new(WIDTH, HEIGHT));
        let _ = window.show();
        let _ = window.set_focus();

        events::emit_window_visibility(
            &app,
            &events::WindowVisibilityEvent {
                window: "ai".into(),
                visible: true,
                minimized: false,
                focused: true,
            },
        );
    } else if let Some(window) = app.get_webview_window("ai") {
        let _ = window.hide();
        events::emit_window_visibility(
            &app,
            &events::WindowVisibilityEvent {
                window: "ai".into(),
                visible: false,
                minimized: false,
                focused: false,
            },
        );
    }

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

fn resolve_app_wallpaper_bounds(
    app: &AppHandle,
    requested_index: Option<usize>,
) -> PhysicalMonitorRect {
    let primary_name = app
        .primary_monitor()
        .ok()
        .flatten()
        .and_then(|m| m.name().cloned());
    let list = app.available_monitors().unwrap_or_default();
    let mut primary_index = None;
    let rects: Vec<PhysicalMonitorRect> = list
        .into_iter()
        .enumerate()
        .map(|(idx, mon)| {
            if primary_index.is_none() && primary_name.as_deref() == mon.name().map(|s| s.as_str())
            {
                primary_index = Some(idx);
            }
            let pos = mon.position();
            let size = mon.size();
            PhysicalMonitorRect {
                x: pos.x,
                y: pos.y,
                width: size.width.max(320),
                height: size.height.max(240),
            }
        })
        .collect();

    resolve_monitor_bounds(&rects, requested_index, primary_index)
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
            .transparent(true)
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
        crate::platform::windows::windows_window::pin_to_desktop_bottom(&win);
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
        ..Default::default()
    })?;

    events::emit_snapshot(app, &state.snapshot());
    Ok(target_enabled)
}

#[tauri::command]
pub fn get_system_volume() -> crate::platform::windows::windows_volume::SystemVolumeState {
    #[cfg(windows)]
    {
        crate::platform::windows::windows_volume::read_system_volume()
    }
    #[cfg(not(windows))]
    {
        crate::platform::windows::windows_volume::SystemVolumeState::default()
    }
}

#[tauri::command]
pub fn set_system_volume(
    app: AppHandle,
    level_percent: Option<u8>,
    muted: Option<bool>,
) -> Result<crate::platform::windows::windows_volume::SystemVolumeState, String> {
    #[cfg(windows)]
    {
        use tauri::Emitter;
        let next =
            crate::platform::windows::windows_volume::write_system_volume(level_percent, muted)?;
        let _ = app.emit("atmos://volume-changed", next);
        Ok(next)
    }
    #[cfg(not(windows))]
    {
        let _ = (app, level_percent, muted);
        Ok(crate::platform::windows::windows_volume::SystemVolumeState::default())
    }
}

#[tauri::command]
pub async fn toggle_lockscreen_window(
    app: AppHandle,
    visible: Option<bool>,
) -> Result<bool, String> {
    toggle_lockscreen_internal(&app, visible)
}

pub fn toggle_lockscreen_internal(app: &AppHandle, visible: Option<bool>) -> Result<bool, String> {
    let currently_visible = app
        .get_webview_window("lockscreen")
        .and_then(|w| w.is_visible().ok())
        .unwrap_or(false);
    let target_visible = visible.unwrap_or(!currently_visible);

    if target_visible {
        let win = if let Some(existing) = app.get_webview_window("lockscreen") {
            existing
        } else {
            WebviewWindowBuilder::new(
                app,
                "lockscreen",
                WebviewUrl::App("index.html?window=lockscreen".into()),
            )
            .on_navigation(crate::is_trusted_webview_url)
            .title("Atmos Lock Screen")
            .decorations(false)
            .always_on_top(true)
            .skip_taskbar(true)
            .fullscreen(true)
            .focused(true)
            .visible(false)
            .build()
            .map_err(|e| format!("Failed to create lock screen window: {e}"))?
        };

        let _ = win.set_always_on_top(true);
        let _ = win.set_skip_taskbar(true);
        let _ = win.set_fullscreen(true);
        let _ = win.show();
        let _ = win.set_focus();

        events::emit_window_visibility(
            app,
            &events::WindowVisibilityEvent {
                window: "lockscreen".into(),
                visible: true,
                minimized: false,
                focused: true,
            },
        );
    } else if let Some(existing) = app.get_webview_window("lockscreen") {
        let _ = existing.set_fullscreen(false);
        let _ = existing.hide();
        events::emit_window_visibility(
            app,
            &events::WindowVisibilityEvent {
                window: "lockscreen".into(),
                visible: false,
                minimized: false,
                focused: false,
            },
        );
    }

    Ok(target_visible)
}

#[tauri::command]
pub async fn get_track_lyrics(
    app: AppHandle,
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

    {
        let state = app.state::<AppState>();
        if let Some(cached) = state.store.load_lyrics(&track_key) {
            return TrackLyricsLookupResult {
                record: Some(cached),
                message: None,
            };
        }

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
                return TrackLyricsLookupResult {
                    record: Some(saved),
                    message: None,
                };
            }
        }

        let online_enabled = force_online.unwrap_or(false)
            || state
                .settings
                .lock()
                .map(|g| g.lyrics_online_lookup)
                .unwrap_or(false);

        if !online_enabled {
            return TrackLyricsLookupResult {
                record: None,
                message: Some(
                    "No local .lrc found in Music or Atmos library. Import .lrc or enable online lookup."
                        .into(),
                ),
            };
        }
    }

    let title_req = title.clone();
    let artist_req = artist.clone();
    let album_req = album.clone();
    let lookup_res = tauri::async_runtime::spawn_blocking(move || {
        fetch_lrclib_opt_in(&title_req, &artist_req, album_req.as_deref(), duration_secs)
    })
    .await;

    let state = app.state::<AppState>();
    match lookup_res {
        Ok(Ok(Some((raw_lrc, source)))) => match state
            .store
            .save_lyrics(&track_key, &title, &artist, &raw_lrc, source, 0)
        {
            Ok(saved) => TrackLyricsLookupResult {
                record: Some(saved),
                message: None,
            },
            Err(e) => TrackLyricsLookupResult {
                record: None,
                message: Some(e),
            },
        },
        Ok(Ok(None)) => TrackLyricsLookupResult {
            record: None,
            message: Some("No matching synced lyrics found on LRCLIB.".into()),
        },
        Ok(Err(err)) => TrackLyricsLookupResult {
            record: None,
            message: Some(err),
        },
        Err(join_err) => TrackLyricsLookupResult {
            record: None,
            message: Some(format!("Lyrics lookup task failed: {join_err}")),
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
pub fn set_wallpaper_interactive_rects(
    rects: Vec<crate::platform::windows::windows_window::WallpaperInteractiveRect>,
) {
    #[cfg(windows)]
    crate::platform::windows::windows_window::set_wallpaper_interactive_rects(rects);
    #[cfg(not(windows))]
    let _ = rects;
}

#[derive(Debug, Clone, Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CompanionScreenBounds {
    pub cx: f64,
    pub cy: f64,
    pub radius: f64,
    pub visible: bool,
}

#[tauri::command]
pub fn report_companion_bounds(app: AppHandle, bounds: CompanionScreenBounds) {
    use tauri::Emitter;
    let _ = app.emit_to("wallpaper", "atmos://companion-bounds", bounds);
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
