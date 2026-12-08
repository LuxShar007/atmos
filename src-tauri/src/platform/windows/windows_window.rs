use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, OnceLock};
use tauri::WebviewWindow;
use windows::Win32::Foundation::{HWND, POINT};
use windows::Win32::Graphics::Dwm::{
    DwmSetWindowAttribute, DWMWA_SYSTEMBACKDROP_TYPE, DWMWA_USE_IMMERSIVE_DARK_MODE,
    DWMWA_WINDOW_CORNER_PREFERENCE,
};
use windows::Win32::UI::WindowsAndMessaging::{
    GetCursorPos, GetWindowLongPtrW, SetWindowLongPtrW, SetWindowPos, ShowWindow, GWL_EXSTYLE,
    HWND_BOTTOM, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_SHOWWINDOW, SW_SHOWNOACTIVATE,
    WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_EX_TRANSPARENT,
};

#[derive(Debug, Clone, Copy, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WallpaperInteractiveRect {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

static WALLPAPER_RECTS: OnceLock<Mutex<Vec<WallpaperInteractiveRect>>> = OnceLock::new();
static WALLPAPER_EDIT_MODE: AtomicBool = AtomicBool::new(false);
static WALLPAPER_CLICK_THROUGH_ACTIVE: AtomicBool = AtomicBool::new(true);

fn rects_store() -> &'static Mutex<Vec<WallpaperInteractiveRect>> {
    WALLPAPER_RECTS.get_or_init(|| Mutex::new(Vec::new()))
}

const DWM_CORNER_ROUND: u32 = 2; // DWMWCP_ROUND
const DWM_BACKDROP_TRANSIENT_ACRYLIC: u32 = 3; // DWMSBT_TRANSIENTWINDOW (Windows 11 22H2+)

/// Applies Windows 11 native DWM rounded corners, dark frame, and Acrylic backdrop blur when supported.
pub fn apply_glass_backdrop(window: &WebviewWindow, acrylic: bool) {
    let Ok(hwnd) = window.hwnd() else {
        return;
    };
    let native = HWND(hwnd.0);
    unsafe {
        let dark_mode: i32 = 1;
        let _ = DwmSetWindowAttribute(
            native,
            DWMWA_USE_IMMERSIVE_DARK_MODE,
            (&dark_mode as *const i32).cast(),
            std::mem::size_of::<i32>() as u32,
        );

        let corner = DWM_CORNER_ROUND;
        let _ = DwmSetWindowAttribute(
            native,
            DWMWA_WINDOW_CORNER_PREFERENCE,
            (&corner as *const u32).cast(),
            std::mem::size_of::<u32>() as u32,
        );

        if acrylic {
            let backdrop = DWM_BACKDROP_TRANSIENT_ACRYLIC;
            let _ = DwmSetWindowAttribute(
                native,
                DWMWA_SYSTEMBACKDROP_TYPE,
                (&backdrop as *const u32).cast(),
                std::mem::size_of::<u32>() as u32,
            );
        }
    }
}

/// Shows the floating Atmos Orb window without stealing input focus or adding an opaque Acrylic backdrop.
pub fn show_without_activating(window: &WebviewWindow) {
    if let Ok(hwnd) = window.hwnd() {
        let native = HWND(hwnd.0);
        unsafe {
            let ex_style = GetWindowLongPtrW(native, GWL_EXSTYLE);
            let desired = (WS_EX_NOACTIVATE.0 | WS_EX_TOOLWINDOW.0) as isize;
            if (ex_style & desired) != desired {
                SetWindowLongPtrW(native, GWL_EXSTYLE, ex_style | desired);
            }
        }
    }
    let _ = window.show();
    if let Ok(hwnd) = window.hwnd() {
        let native = HWND(hwnd.0);
        unsafe {
            let _ = ShowWindow(native, SW_SHOWNOACTIVATE);
            let _ = SetWindowPos(
                native,
                None,
                0,
                0,
                0,
                0,
                SWP_NOACTIVATE | SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW,
            );
        }
    }
}

/// Enables or disables click-through pass-through on the floating Companion overlay window.
pub fn set_companion_click_through(window: &WebviewWindow, enabled: bool) {
    let _ = window.set_ignore_cursor_events(enabled);
    if let Ok(hwnd) = window.hwnd() {
        let native = HWND(hwnd.0);
        unsafe {
            let ex_style = GetWindowLongPtrW(native, GWL_EXSTYLE);
            let trans = WS_EX_TRANSPARENT.0 as isize;
            let next = if enabled {
                ex_style | trans
            } else {
                ex_style & !trans
            };
            SetWindowLongPtrW(native, GWL_EXSTYLE, next);
        }
    }
}

/// Pins the Desktop Wallpaper Stage cleanly to the bottom of the application Z-order with click-through & toolwindow flags.
pub fn pin_to_desktop_bottom(window: &WebviewWindow) {
    let should_pass_through = !WALLPAPER_EDIT_MODE.load(Ordering::SeqCst)
        && WALLPAPER_CLICK_THROUGH_ACTIVE.load(Ordering::SeqCst);
    let _ = window.set_ignore_cursor_events(should_pass_through);
    if let Ok(hwnd) = window.hwnd() {
        let native = HWND(hwnd.0);
        unsafe {
            let ex_style = GetWindowLongPtrW(native, GWL_EXSTYLE);
            let trans = WS_EX_TRANSPARENT.0 as isize;
            let base = (WS_EX_NOACTIVATE.0 | WS_EX_TOOLWINDOW.0) as isize;
            let desired = if should_pass_through {
                ex_style | base | trans
            } else {
                (ex_style | base) & !trans
            };
            if ex_style != desired {
                SetWindowLongPtrW(native, GWL_EXSTYLE, desired);
            }
        }
    }
    let _ = window.show();
    if let Ok(hwnd) = window.hwnd() {
        let native = HWND(hwnd.0);
        unsafe {
            let _ = ShowWindow(native, SW_SHOWNOACTIVATE);
            let _ = SetWindowPos(
                native,
                Some(HWND_BOTTOM),
                0,
                0,
                0,
                0,
                SWP_NOACTIVATE | SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW,
            );
        }
    }
}

/// Toggles temporary interactive widget editing on the Desktop Wallpaper window.
pub fn set_wallpaper_edit_mode(window: &WebviewWindow, edit_mode: bool) {
    WALLPAPER_EDIT_MODE.store(edit_mode, Ordering::SeqCst);
    WALLPAPER_CLICK_THROUGH_ACTIVE.store(!edit_mode, Ordering::SeqCst);
    set_companion_click_through(window, !edit_mode);
}

pub fn set_wallpaper_interactive_rects(rects: Vec<WallpaperInteractiveRect>) {
    if let Ok(mut guard) = rects_store().lock() {
        *guard = rects;
    }
}

/// Checks if the mouse cursor is hovering over any interactive dock/widget rect on the
/// wallpaper window and dynamically disables click-through so buttons & widgets work.
pub fn sync_wallpaper_cursor_hit_test(window: &WebviewWindow) {
    if WALLPAPER_EDIT_MODE.load(Ordering::SeqCst) {
        return;
    }
    if !window.is_visible().unwrap_or(false) {
        return;
    }
    let mut pt = POINT { x: 0, y: 0 };
    if unsafe { GetCursorPos(&mut pt) }.is_err() {
        return;
    }
    let Ok(win_pos) = window.inner_position() else {
        return;
    };
    let scale = window.scale_factor().unwrap_or(1.0).max(1.0);
    let lx = (pt.x - win_pos.x) as f64 / scale;
    let ly = (pt.y - win_pos.y) as f64 / scale;

    let inside = rects_store()
        .lock()
        .map(|rects| {
            rects
                .iter()
                .any(|r| lx >= r.x && lx <= r.x + r.width && ly >= r.y && ly <= r.y + r.height)
        })
        .unwrap_or(false);

    let desired_click_through = !inside;
    let prev = WALLPAPER_CLICK_THROUGH_ACTIVE.swap(desired_click_through, Ordering::SeqCst);
    if prev != desired_click_through {
        set_companion_click_through(window, desired_click_through);
    }
}

/// Registers or removes Atmos startup behavior:
/// - Direct NSIS edition: HKCU Run registry key.
/// - Microsoft Store MSIX edition: Packaged `Windows.ApplicationModel.StartupTask` (`AtmosStartupTask`).
#[cfg(not(feature = "msix-store"))]
pub fn set_windows_startup_enabled(enabled: bool) {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    const RUN_KEY: &str = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run";

    if enabled {
        if let Ok(exe) = std::env::current_exe() {
            let exe_str = format!("\"{}\"", exe.display());
            let _ = std::process::Command::new("reg")
                .args([
                    "add", RUN_KEY, "/v", "Atmos", "/t", "REG_SZ", "/d", &exe_str, "/f",
                ])
                .creation_flags(CREATE_NO_WINDOW)
                .status();
        }
    } else {
        let _ = std::process::Command::new("reg")
            .args(["delete", RUN_KEY, "/v", "Atmos", "/f"])
            .creation_flags(CREATE_NO_WINDOW)
            .status();
    }
}

#[cfg(feature = "msix-store")]
pub fn set_windows_startup_enabled(enabled: bool) {
    use windows::core::HSTRING;
    use windows::ApplicationModel::StartupTask;

    if let Ok(op) = StartupTask::GetAsync(&HSTRING::from("AtmosStartupTask")) {
        if let Ok(task) = op.join() {
            if enabled {
                if let Ok(req) = task.RequestEnableAsync() {
                    let _ = req.join();
                }
            } else {
                let _ = task.Disable();
            }
        }
    }
}
