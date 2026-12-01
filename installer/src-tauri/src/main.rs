#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    if std::env::args().any(|arg| arg == "--uninstall") {
        let _ = atmos_setup_lib::run_uninstall();
        return;
    }
    atmos_setup_lib::run();
}
