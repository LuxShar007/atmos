#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    let args: Vec<String> = std::env::args().collect();

    if args.iter().any(|arg| arg == "--verify-payload") {
        match atmos_setup_lib::verify_embedded_payload() {
            Ok(bytes) => {
                println!("Embedded Atmos payload verified ({bytes} bytes).");
                return;
            }
            Err(err) => {
                eprintln!("{err}");
                std::process::exit(1);
            }
        }
    }

    if let Some(pos) = args.iter().position(|arg| arg == "--smoke-install") {
        let Some(target_dir) = args.get(pos + 1) else {
            eprintln!("--smoke-install requires a destination directory.");
            std::process::exit(1);
        };
        match atmos_setup_lib::run_smoke_install(target_dir) {
            Ok(exe_path) => {
                println!("Smoke install verified: {}", exe_path.display());
                return;
            }
            Err(err) => {
                eprintln!("Smoke install failed: {err}");
                std::process::exit(1);
            }
        }
    }

    if args.iter().any(|arg| arg == "--uninstall") {
        let _ = atmos_setup_lib::run_uninstall();
        return;
    }

    atmos_setup_lib::run();
}
