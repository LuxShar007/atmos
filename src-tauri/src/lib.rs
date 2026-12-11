pub mod ai_runtime;
pub mod audio;
pub mod commands;
pub mod events;
pub mod licensing;
pub mod lyrics;
pub mod media;
pub mod platform;
pub mod scene;
pub mod state;
pub mod storage;
pub mod themes;
pub mod widgets;

use crate::scene::SceneId;
use crate::state::AppState;
use crate::storage::{AppSettingsPatch, SqliteStore};
use std::sync::Arc;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, RunEvent, WindowEvent};

#[cfg(windows)]
struct SingleInstanceGuard(windows::Win32::Foundation::HANDLE);

#[cfg(windows)]
impl Drop for SingleInstanceGuard {
    fn drop(&mut self) {
        if !self.0.is_invalid() {
            unsafe {
                let _ = windows::Win32::Foundation::CloseHandle(self.0);
            }
        }
    }
}

#[cfg(windows)]
fn acquire_single_instance_or_focus() -> Option<SingleInstanceGuard> {
    use windows::core::w;
    use windows::Win32::Foundation::{GetLastError, ERROR_ALREADY_EXISTS};
    use windows::Win32::System::Threading::CreateMutexW;
    use windows::Win32::UI::WindowsAndMessaging::{
        FindWindowW, SetForegroundWindow, ShowWindow, SW_RESTORE,
    };

    unsafe {
        let handle =
            CreateMutexW(None, false, w!("Local\\AtmosDesktopSingleInstanceMutex")).ok()?;
        if GetLastError() == ERROR_ALREADY_EXISTS {
            let _ = windows::Win32::Foundation::CloseHandle(handle);
            if let Ok(hwnd) = FindWindowW(None, w!("Atmos")) {
                if !hwnd.0.is_null() {
                    let _ = ShowWindow(hwnd, SW_RESTORE);
                    let _ = SetForegroundWindow(hwnd);
                }
            }
            return None;
        }
        Some(SingleInstanceGuard(handle))
    }
}

pub fn distribution_channel() -> &'static str {
    if cfg!(feature = "msix-store") {
        "msix"
    } else {
        "direct"
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(windows)]
    let _single_instance = match acquire_single_instance_or_focus() {
        Some(guard) => guard,
        None => return,
    };

    let builder = tauri::Builder::default().plugin(tauri_plugin_process::init());
    #[cfg(all(feature = "direct-updater", not(feature = "msix-store")))]
    let builder = builder.plugin(tauri_plugin_updater::Builder::new().build());
    let builder = builder
        .setup(|app| {
            let data_dir = app
                .path()
                .app_data_dir()
                .unwrap_or_else(|_| std::env::temp_dir().join("atmos"));
            let db_path = data_dir.join("atmos.db");
            let store = SqliteStore::open(&db_path).map_err(|e| {
                Box::new(std::io::Error::other(format!(
                    "Failed to open SQLite database at {}: {e}",
                    db_path.display()
                )))
            })?;

            let app_handle_media = app.handle().clone();
            let app_handle_audio = app.handle().clone();
            let app_handle_pulse = app.handle().clone();

            let state = AppState::new(
                store,
                licensing::default_license_storage_path(&data_dir),
                Arc::new(move |media| events::emit_media(&app_handle_media, &media)),
                Arc::new(move |features| events::emit_audio_features(&app_handle_audio, &features)),
                Arc::new(move |pulse| events::emit_pulse_state(&app_handle_pulse, &pulse)),
            );

            let (restore_companion, restore_wallpaper) = state
                .settings
                .lock()
                .map(|g| (g.companion_visible, g.desktop_wallpaper_enabled))
                .unwrap_or((false, false));

            app.manage(state);
            let ai_root = app
                .path()
                .app_local_data_dir()
                .unwrap_or_else(|_| data_dir.join("ai-runtime"));
            app.manage(ai_runtime::AiRuntime::new(ai_root));
            setup_tray(app.handle())?;

            #[cfg(windows)]
            if let Some(main_win) = app.get_webview_window("main") {
                crate::platform::windows::windows_window::apply_glass_backdrop(&main_win, false);
            }

            #[cfg(windows)]
            crate::platform::windows::hotkeys::start_global_hotkeys(app.handle().clone());

            #[cfg(windows)]
            crate::platform::windows::windows_volume::start_volume_watcher(app.handle().clone());

            if restore_wallpaper {
                let state_ref = app.state::<AppState>();
                let _ = commands::toggle_wallpaper_internal(app.handle(), &state_ref, Some(true));
            }

            if restore_companion {
                let state_ref = app.state::<AppState>();
                let _ = commands::toggle_companion_internal(app.handle(), &state_ref, Some(true));
            }

            #[cfg(windows)]
            {
                let hit_handle = app.handle().clone();
                std::thread::spawn(move || loop {
                    std::thread::sleep(std::time::Duration::from_millis(75));
                    let state = hit_handle.state::<AppState>();
                    if state.is_exiting() {
                        break;
                    }
                    if let Some(wp) = hit_handle.get_webview_window("wallpaper") {
                        crate::platform::windows::windows_window::sync_wallpaper_cursor_hit_test(
                            &wp,
                        );
                    }
                });
            }

            Ok(())
        })
        .on_window_event(|window, event| {
            let app = window.app_handle();
            match event {
                WindowEvent::CloseRequested { api, .. } => {
                    let state = app.state::<AppState>();

                    if window.label() == "main" {
                        let minimize_to_tray = state
                            .settings
                            .lock()
                            .map(|g| g.minimize_to_tray)
                            .unwrap_or(true);
                        if minimize_to_tray && !state.is_exiting() {
                            api.prevent_close();
                            let _ = window.hide();
                            events::emit_window_visibility(
                                app,
                                &events::WindowVisibilityEvent {
                                    window: "main".into(),
                                    visible: false,
                                    minimized: false,
                                    focused: false,
                                },
                            );
                        } else {
                            state.request_exit();
                        }
                    } else if window.label() == "companion" && !state.is_exiting() {
                        api.prevent_close();
                        let _ = window.hide();
                        let _ = state.update_settings(AppSettingsPatch {
                            companion_visible: Some(false),
                            ..Default::default()
                        });
                        events::emit_window_visibility(
                            app,
                            &events::WindowVisibilityEvent {
                                window: "companion".into(),
                                visible: false,
                                minimized: false,
                                focused: false,
                            },
                        );
                        events::emit_snapshot(app, &state.snapshot());
                    } else if window.label() == "ai" && !state.is_exiting() {
                        api.prevent_close();
                        let _ = window.hide();
                        events::emit_window_visibility(
                            app,
                            &events::WindowVisibilityEvent {
                                window: "ai".into(),
                                visible: false,
                                minimized: false,
                                focused: false,
                            },
                        );
                    } else if window.label() == "lockscreen" && !state.is_exiting() {
                        api.prevent_close();
                        let _ = window.set_fullscreen(false);
                        let _ = window.hide();
                        events::emit_window_visibility(
                            app,
                            &events::WindowVisibilityEvent {
                                window: "lockscreen".into(),
                                visible: false,
                                minimized: false,
                                focused: false,
                            },
                        );
                    } else if window.label() == "wallpaper" && !state.is_exiting() {
                        api.prevent_close();
                        let _ = window.hide();
                        let _ = state.update_settings(AppSettingsPatch {
                            desktop_wallpaper_enabled: Some(false),
                            ..Default::default()
                        });
                        events::emit_window_visibility(
                            app,
                            &events::WindowVisibilityEvent {
                                window: "wallpaper".into(),
                                visible: false,
                                minimized: false,
                                focused: false,
                            },
                        );
                        events::emit_snapshot(app, &state.snapshot());
                    }
                }
                WindowEvent::Focused(focused) => {
                    if *focused && window.label() == "wallpaper" {
                        #[cfg(windows)]
                        if let Some(wp) = app.get_webview_window("wallpaper") {
                            crate::platform::windows::windows_window::pin_to_desktop_bottom(&wp);
                        }
                    }
                    let minimized = window.is_minimized().unwrap_or(false);
                    let visible = window.is_visible().unwrap_or(true) && !minimized;
                    events::emit_window_visibility(
                        app,
                        &events::WindowVisibilityEvent {
                            window: window.label().to_string(),
                            visible,
                            minimized,
                            focused: *focused,
                        },
                    );
                }
                WindowEvent::Resized(_) => {
                    let minimized = window.is_minimized().unwrap_or(false);
                    let visible = window.is_visible().unwrap_or(true) && !minimized;
                    let focused = window.is_focused().unwrap_or(false);
                    events::emit_window_visibility(
                        app,
                        &events::WindowVisibilityEvent {
                            window: window.label().to_string(),
                            visible,
                            minimized,
                            focused,
                        },
                    );
                }
                _ => {}
            }
        })
        .invoke_handler(tauri::generate_handler![
            ai_runtime::ai_runtime_status,
            ai_runtime::ai_runtime_install,
            ai_runtime::ai_runtime_start,
            ai_runtime::ai_runtime_stop,
            commands::get_app_snapshot,
            commands::set_active_scene,
            commands::update_scene_config,
            commands::refresh_media_state,
            commands::select_media_session,
            commands::send_media_command,
            commands::set_pulse_enabled,
            commands::update_pulse_config,
            commands::refresh_audio_devices,
            commands::save_widget_config,
            commands::get_system_metrics,
            commands::reset_widgets_layout,
            commands::apply_personal_mode,
            commands::select_theme,
            commands::import_atmos_theme,
            commands::export_atmos_theme,
            commands::export_atmos_theme_file,
            commands::update_app_settings,
            commands::show_main_window_cmd,
            commands::toggle_companion_window,
            commands::toggle_ai_window,
            commands::toggle_wallpaper_window,
            commands::toggle_lockscreen_window,
            commands::list_monitors,
            commands::get_track_lyrics,
            commands::save_track_lyrics,
            commands::update_lyrics_offset,
            commands::delete_track_lyrics,
            commands::list_saved_lyrics,
            commands::get_license_state,
            commands::activate_peach_license,
            commands::deactivate_peach_device,
            commands::revalidate_peach_license,
            commands::get_system_volume,
            commands::set_system_volume,
            commands::set_wallpaper_interactive_rects,
            commands::report_companion_bounds,
            commands::open_external_url,
        ]);

    let app = builder
        .build(tauri::generate_context!())
        .expect("failed to build Atmos Tauri application");

    app.run(|app_handle, event| {
        if let RunEvent::Exit = event {
            let state = app_handle.state::<AppState>();
            state.request_exit();
            let _ = state.audio_engine.set_enabled(false);
            let ai_runtime = app_handle.state::<ai_runtime::AiRuntime>();
            let _ = ai_runtime.stop_process();
        }
    });
}

fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let open_item = MenuItem::with_id(app, "tray_open", "Open Atmos", true, None::<&str>)?;
    let wallpaper_item = MenuItem::with_id(
        app,
        "tray_wallpaper",
        "Toggle Desktop Wallpaper",
        true,
        None::<&str>,
    )?;
    let lockscreen_item = MenuItem::with_id(
        app,
        "tray_lockscreen",
        "Open Lock Screen",
        true,
        None::<&str>,
    )?;
    let companion_item = MenuItem::with_id(
        app,
        "tray_companion",
        "Toggle Desktop Companion",
        true,
        None::<&str>,
    )?;
    let click_through_item = MenuItem::with_id(
        app,
        "tray_click_through",
        "Toggle Overlay Click-Through",
        true,
        None::<&str>,
    )?;
    let pulse_item = MenuItem::with_id(
        app,
        "tray_pulse",
        "Enable / Disable Pulse",
        true,
        None::<&str>,
    )?;

    let drift_item = MenuItem::with_id(app, "scene_drift", "Drift", true, None::<&str>)?;
    let aurora_item = MenuItem::with_id(app, "scene_aurora", "Aurora", true, None::<&str>)?;
    let still_item = MenuItem::with_id(app, "scene_still", "Still", true, None::<&str>)?;
    let pulse_scene_item = MenuItem::with_id(app, "scene_pulse", "Pulse", true, None::<&str>)?;
    let focus_item = MenuItem::with_id(app, "scene_focus", "Focus", true, None::<&str>)?;
    let notorious_item =
        MenuItem::with_id(app, "scene_notorious", "Notorious", true, None::<&str>)?;

    let scene_submenu = Submenu::with_items(
        app,
        "Change Scene",
        true,
        &[
            &drift_item,
            &aurora_item,
            &still_item,
            &pulse_scene_item,
            &focus_item,
            &notorious_item,
        ],
    )?;

    let separator = PredefinedMenuItem::separator(app)?;
    let exit_item = MenuItem::with_id(app, "tray_exit", "Exit Atmos", true, None::<&str>)?;

    let tray_menu = Menu::with_items(
        app,
        &[
            &open_item,
            &wallpaper_item,
            &lockscreen_item,
            &companion_item,
            &click_through_item,
            &scene_submenu,
            &pulse_item,
            &separator,
            &exit_item,
        ],
    )?;

    let mut tray_builder = TrayIconBuilder::with_id("atmos-tray")
        .tooltip("Atmos — Desktop Experience Engine")
        .menu(&tray_menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| {
            let state = app.state::<AppState>();
            match event.id.as_ref() {
                "tray_open" => show_main_window(app),
                "tray_wallpaper" => {
                    let _ = commands::toggle_wallpaper_internal(app, &state, None);
                }
                "tray_lockscreen" => {
                    let _ = commands::toggle_lockscreen_internal(app, Some(true));
                }
                "tray_companion" => {
                    let _ = commands::toggle_companion_internal(app, &state, None);
                }
                "tray_click_through" => {
                    let next_ct = !state
                        .settings
                        .lock()
                        .map(|g| g.companion_click_through)
                        .unwrap_or(false);
                    if let Ok(updated) = state.update_settings(AppSettingsPatch {
                        companion_click_through: Some(next_ct),
                        ..Default::default()
                    }) {
                        if let Some(companion) = app.get_webview_window("companion") {
                            #[cfg(windows)]
                            crate::platform::windows::windows_window::set_companion_click_through(
                                &companion,
                                updated.companion_click_through,
                            );
                        }
                        events::emit_snapshot(app, &state.snapshot());
                    }
                }
                "tray_pulse" => {
                    let currently_enabled = state.audio_engine.get_state().config.enabled;
                    let pulse = state.audio_engine.set_enabled(!currently_enabled);
                    events::emit_pulse_state(app, &pulse);
                }
                "scene_drift" => apply_tray_scene(app, &state, SceneId::Drift),
                "scene_aurora" => apply_tray_scene(app, &state, SceneId::Aurora),
                "scene_still" => apply_tray_scene(app, &state, SceneId::Still),
                "scene_pulse" => apply_tray_scene(app, &state, SceneId::Pulse),
                "scene_focus" => apply_tray_scene(app, &state, SceneId::Focus),
                "scene_notorious" => apply_tray_scene(app, &state, SceneId::Notorious),
                "tray_exit" => {
                    state.request_exit();
                    app.exit(0);
                }
                _ => {}
            }
        })
        .on_tray_icon_event(|tray, event| match event {
            TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            }
            | TrayIconEvent::DoubleClick {
                button: MouseButton::Left,
                ..
            } => {
                show_main_window(tray.app_handle());
            }
            _ => {}
        });

    if let Some(icon) = app.default_window_icon().cloned() {
        tray_builder = tray_builder.icon(icon);
    }

    tray_builder.build(app)?;
    Ok(())
}

fn show_main_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        if win.is_minimized().unwrap_or(false) {
            let _ = win.unminimize();
        }
        let _ = win.show();
        let _ = win.set_focus();
        events::emit_window_visibility(
            app,
            &events::WindowVisibilityEvent {
                window: "main".into(),
                visible: true,
                minimized: false,
                focused: true,
            },
        );
    }
}

fn apply_tray_scene(app: &AppHandle, state: &AppState, scene_id: SceneId) {
    if state.set_active_scene(scene_id).is_ok() {
        events::emit_snapshot(app, &state.snapshot());
    }
}

/// Restricts embedded WebView navigation strictly to bundled Tauri origins
/// (and localhost:1420 in debug dev builds).
pub fn is_trusted_webview_url(url: &tauri::Url) -> bool {
    let scheme = url.scheme();
    let host = url.host_str().unwrap_or("");
    if (scheme == "tauri" || scheme == "http" || scheme == "https") && host == "tauri.localhost" {
        return true;
    }
    if scheme == "tauri" && host == "localhost" {
        return true;
    }
    #[cfg(debug_assertions)]
    if scheme == "http" && host == "localhost" && url.port() == Some(1420) {
        return true;
    }
    false
}

/// Validates that an external link is strictly HTTPS without embedded credentials
/// or control characters before opening in the system browser.
pub fn is_allowed_external_https_url(raw: &str) -> bool {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.chars().any(|c| c.is_control() || c.is_whitespace()) {
        return false;
    }
    let Ok(parsed) = tauri::Url::parse(trimmed) else {
        return false;
    };
    let Some(host) = parsed.host_str() else {
        return false;
    };
    let host = host.to_ascii_lowercase();
    let approved_host = matches!(host.as_str(), "a5mos.vercel.app" | "a5mosstdio.vercel.app");

    parsed.scheme() == "https"
        && approved_host
        && parsed.username().is_empty()
        && parsed.password().is_none()
}

#[cfg(test)]
mod security_tests {
    use super::*;

    #[test]
    fn blocks_untrusted_webview_navigations() {
        let trusted = tauri::Url::parse("https://tauri.localhost/index.html").unwrap();
        let trusted_tauri = tauri::Url::parse("tauri://localhost/index.html").unwrap();
        let untrusted = tauri::Url::parse("https://evil.example.com/payload").unwrap();
        let file_url = tauri::Url::parse("file:///C:/Windows/System32/cmd.exe").unwrap();

        assert!(is_trusted_webview_url(&trusted));
        assert!(is_trusted_webview_url(&trusted_tauri));
        assert!(!is_trusted_webview_url(&untrusted));
        assert!(!is_trusted_webview_url(&file_url));
    }

    #[test]
    fn validates_external_https_urls_strictly() {
        assert!(is_allowed_external_https_url(
            "https://a5mos.vercel.app/peach"
        ));
        assert!(is_allowed_external_https_url(
            "https://a5mosstdio.vercel.app/login"
        ));
        assert!(!is_allowed_external_https_url(
            "https://github.com/LuxShar007/atmos"
        ));
        assert!(!is_allowed_external_https_url(
            "http://github.com/LuxShar007/atmos"
        ));
        assert!(!is_allowed_external_https_url("javascript:alert(1)"));
        assert!(!is_allowed_external_https_url("file:///C:/test.exe"));
        assert!(!is_allowed_external_https_url(
            "https://user:pass@github.com/"
        ));
    }
}
