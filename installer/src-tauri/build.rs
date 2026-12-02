fn main() {
    println!("cargo::rustc-check-cfg=cfg(atmos_embedded_payload)");
    println!("cargo::rustc-check-cfg=cfg(atmos_embedded_loader)");
    println!("cargo:rerun-if-env-changed=ATMOS_REQUIRE_EMBEDDED_PAYLOAD");

    let manifest_dir = std::path::PathBuf::from(
        std::env::var("CARGO_MANIFEST_DIR").expect("CARGO_MANIFEST_DIR missing"),
    );
    let release_dir = manifest_dir
        .join("..")
        .join("..")
        .join("src-tauri")
        .join("target")
        .join("release");
    let release_app = release_dir.join("atmos-desktop.exe");
    let release_loader = release_dir.join("WebView2Loader.dll");
    let out_dir = std::path::PathBuf::from(std::env::var("OUT_DIR").expect("OUT_DIR missing"));

    println!("cargo:rerun-if-changed={}", release_app.display());
    println!("cargo:rerun-if-changed={}", release_loader.display());

    let require_payload = std::env::var("ATMOS_REQUIRE_EMBEDDED_PAYLOAD")
        .map(|v| v == "1" || v.eq_ignore_ascii_case("true"))
        .unwrap_or(false);

    if release_app.is_file() {
        let dest_app = out_dir.join("atmos-desktop.exe");
        std::fs::copy(&release_app, &dest_app).unwrap_or_else(|e| {
            panic!(
                "Failed to copy required payload {} to {}: {e}",
                release_app.display(),
                dest_app.display()
            )
        });
        println!("cargo:rustc-cfg=atmos_embedded_payload");
    } else if require_payload {
        panic!(
            "ATMOS_REQUIRE_EMBEDDED_PAYLOAD is set, but required application binary was not found at {}",
            release_app.display()
        );
    }

    if release_loader.is_file() {
        let dest_loader = out_dir.join("WebView2Loader.dll");
        if std::fs::copy(&release_loader, &dest_loader).is_ok() {
            println!("cargo:rustc-cfg=atmos_embedded_loader");
        }
    }

    tauri_build::build()
}
