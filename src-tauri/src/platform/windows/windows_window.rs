use tauri::WebviewWindow;
use std::ffi::c_void;
use windows::Win32::Foundation::HWND;
use windows::Win32::Graphics::Dwm::{
    DwmSetWindowAttribute, DWMWA_SYSTEMBACKDROP_TYPE, DWMWA_USE_IMMERSIVE_DARK_MODE,
    DWMWA_WINDOW_CORNER_PREFERENCE,
};
use windows::Win32::UI::WindowsAndMessaging::{
    GetWindowLongPtrW, SetWindowLongPtrW, SetWindowPos, ShowWindow, GWL_EXSTYLE, HWND_BOTTOM,
    SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_SHOWWINDOW, SW_SHOWNOACTIVATE, WS_EX_NOACTIVATE,
    WS_EX_TOOLWINDOW, WS_EX_TRANSPARENT,
};

const DWM_CORNER_ROUND: u32 = 2; // DWMWCP_ROUND
const DWM_BACKDROP_TRANSIENT_ACRYLIC: u32 = 3; // DWMSBT_TRANSIENTWINDOW (Windows 11 22H2+)

#[link(name = "gdi32")]
extern "system" {
    fn CreateEllipticRgn(left: i32, top: i32, right: i32, bottom: i32) -> *mut c_void;
    fn CreateRoundRectRgn(
        left: i32,
        top: i32,
        right: i32,
        bottom: i32,
        ellipse_width: i32,
        ellipse_height: i32,
    ) -> *mut c_void;
    fn CombineRgn(
        destination: *mut c_void,
        source1: *mut c_void,
        source2: *mut c_void,
        mode: i32,
    ) -> i32;
    fn DeleteObject(object: *mut c_void) -> i32;
}

#[link(name = "user32")]
extern "system" {
    fn SetWindowRgn(hwnd: HWND, region: *mut c_void, redraw: i32) -> i32;
}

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

/// Restricts the Orb's native hit-test region to its visible silhouette.
/// A collapsed Orb is an ellipse; the expanded control sheet is a rounded rectangle.
/// This prevents transparent WebView corners from intercepting clicks on other apps.
pub fn set_companion_hit_region(window: &WebviewWindow) {
    let (Ok(hwnd), Ok(size), Ok(scale)) =
        (window.hwnd(), window.inner_size(), window.scale_factor())
    else {
        return;
    };
    if size.width == 0 || size.height == 0 {
        return;
    }

    let width = size.width.min(i32::MAX as u32) as i32;
    let height = size.height.min(i32::MAX as u32) as i32;
    let logical_width = width as f64 / scale.max(1.0);
    let logical_height = height as f64 / scale.max(1.0);
    let expanded = logical_width > 200.0 || logical_height > 200.0;
    let region = unsafe {
        if expanded {
            // The expanded surface is the union of the floating Orb and the
            // panel beneath it. Do not capture the transparent gap beside the
            // top Orb while the panel is open.
            let corner = (24.0 * scale).round().max(1.0) as i32;
            let inset = (8.0 * scale).round().max(1.0) as i32;
            let panel_top = (88.0 * scale).round().max(1.0) as i32;
            let panel_region = CreateRoundRectRgn(
                inset,
                panel_top,
                width - inset,
                height - inset,
                corner,
                corner,
            );
            if panel_region.is_null() {
                std::ptr::null_mut()
            } else {
                let orb_size = (72.0 * scale).round().max(1.0) as i32;
                let orb_top = (6.0 * scale).round() as i32;
                let orb_left = (width - orb_size) / 2;
                let orb_region = CreateEllipticRgn(
                    orb_left,
                    orb_top,
                    orb_left + orb_size,
                    orb_top + orb_size,
                );
                if orb_region.is_null() {
                    let _ = DeleteObject(panel_region);
                    std::ptr::null_mut()
                } else {
                    let combined = CombineRgn(panel_region, panel_region, orb_region, 2);
                    let _ = DeleteObject(orb_region);
                    if combined == 0 {
                        let _ = DeleteObject(panel_region);
                        CreateRoundRectRgn(0, 0, width, height, corner, corner)
                    } else {
                        panel_region
                    }
                }
            }
        } else {
            let mini_dot = logical_width <= 48.0;
            let (left_ratio, right_ratio, top_ratio, bottom_ratio) = if mini_dot {
                (0.20, 0.80, 0.15, 0.75)
            } else {
                (0.09, 0.91, 0.07, 0.89)
            };
            let left = (width as f64 * left_ratio).round() as i32;
            let right = (width as f64 * right_ratio).round() as i32;
            let top = (height as f64 * top_ratio).round() as i32;
            let bottom = (height as f64 * bottom_ratio).round() as i32;
            CreateEllipticRgn(left, top, right, bottom)
        }
    };
    if region.is_null() {
        return;
    }

    let applied = unsafe { SetWindowRgn(HWND(hwnd.0), region, 1) };
    if applied == 0 {
        // Windows only takes ownership of the region when SetWindowRgn succeeds.
        unsafe {
            let _ = DeleteObject(region);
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

/// Enables wallpaper input only when interactive widgets or edit handles are visible.
/// The wallpaper remains at HWND_BOTTOM, so foreground applications retain their own input.
pub fn set_wallpaper_click_through(window: &WebviewWindow, enabled: bool) {
    let _ = window.set_ignore_cursor_events(enabled);
    if let Ok(hwnd) = window.hwnd() {
        let native = HWND(hwnd.0);
        unsafe {
            let ex_style = GetWindowLongPtrW(native, GWL_EXSTYLE);
            let transparent = WS_EX_TRANSPARENT.0 as isize;
            let next = if enabled {
                ex_style | transparent
            } else {
                ex_style & !transparent
            };
            SetWindowLongPtrW(native, GWL_EXSTYLE, next);
        }
    }
}

/// Registers or removes Atmos from the current user's Windows startup Run registry key.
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
