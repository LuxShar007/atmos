fn main() {
    println!("cargo::rustc-check-cfg=cfg(atmos_embedded_payload)");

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

    println!("cargo:rerun-if-changed={}", release_app.display());
    println!("cargo:rerun-if-changed={}", release_loader.display());

    if release_app.is_file() && release_loader.is_file() {
        let out_dir = std::path::PathBuf::from(std::env::var("OUT_DIR").expect("OUT_DIR missing"));
        let dest_app = out_dir.join("atmos-desktop.exe");
        let dest_loader = out_dir.join("WebView2Loader.dll");
        if std::fs::copy(&release_app, &dest_app).is_ok()
            && std::fs::copy(&release_loader, &dest_loader).is_ok()
        {
            println!("cargo:rustc-cfg=atmos_embedded_payload");
        }
    }

    tauri_build::build()
}
