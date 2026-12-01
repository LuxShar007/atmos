use std::thread;
use tauri::{AppHandle, Manager};
use windows::Win32::UI::Input::KeyboardAndMouse::{
    RegisterHotKey, UnregisterHotKey, HOT_KEY_MODIFIERS, MOD_ALT, MOD_CONTROL, MOD_NOREPEAT,
};
use windows::Win32::UI::WindowsAndMessaging::{GetMessageW, MSG, WM_HOTKEY};

use crate::commands;
use crate::state::AppState;

const HOTKEY_ORB: i32 = 101;
const HOTKEY_WALLPAPER: i32 = 102;
const HOTKEY_LOCKSCREEN: i32 = 103;

/// Spawns a lightweight Win32 message loop registering system-wide global hotkeys:
/// - Ctrl+Alt+O: Toggle Atmos Orb
/// - Ctrl+Alt+W: Toggle Home Screen Display Wallpaper
/// - Ctrl+Alt+L: Toggle Live Lock Screen
pub fn start_global_hotkeys(app: AppHandle) {
    let _ = thread::Builder::new()
        .name("atmos-global-hotkeys".into())
        .spawn(move || unsafe {
            let mods = HOT_KEY_MODIFIERS(MOD_CONTROL.0 | MOD_ALT.0 | MOD_NOREPEAT.0);
            let _ = RegisterHotKey(None, HOTKEY_ORB, mods, b'O' as u32);
            let _ = RegisterHotKey(None, HOTKEY_WALLPAPER, mods, b'W' as u32);
            let _ = RegisterHotKey(None, HOTKEY_LOCKSCREEN, mods, b'L' as u32);

            let mut msg = MSG::default();
            while GetMessageW(&mut msg, None, 0, 0).as_bool() {
                if msg.message == WM_HOTKEY {
                    let id = msg.wParam.0 as i32;
                    let handle = app.clone();
                    match id {
                        HOTKEY_ORB => {
                            let state = handle.state::<AppState>();
                            let _ = commands::toggle_companion_internal(&handle, &state, None);
                        }
                        HOTKEY_WALLPAPER => {
                            let state = handle.state::<AppState>();
                            let _ = commands::toggle_wallpaper_internal(&handle, &state, None);
                        }
                        HOTKEY_LOCKSCREEN => {
                            let _ = commands::toggle_lockscreen_internal(&handle, None);
                        }
                        _ => {}
                    }
                }
            }

            let _ = UnregisterHotKey(None, HOTKEY_ORB);
            let _ = UnregisterHotKey(None, HOTKEY_WALLPAPER);
            let _ = UnregisterHotKey(None, HOTKEY_LOCKSCREEN);
        });
}
