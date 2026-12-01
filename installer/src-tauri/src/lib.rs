use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Emitter};

#[cfg(atmos_embedded_payload)]
const EMBEDDED_APP_BYTES: &[u8] = include_bytes!(concat!(env!("OUT_DIR"), "/atmos-desktop.exe"));
#[cfg(atmos_embedded_payload)]
const EMBEDDED_LOADER_BYTES: &[u8] =
    include_bytes!(concat!(env!("OUT_DIR"), "/WebView2Loader.dll"));

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SetupDefaults {
    pub version: String,
    pub default_install_dir: String,
    pub has_embedded_payload: bool,
    pub webview2_ready: bool,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstallOptions {
    pub install_dir: String,
    pub desktop_shortcut: bool,
    pub start_menu_shortcut: bool,
    pub launch_on_startup: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct InstallProgressPayload {
    percent: u8,
    stage: String,
}

fn emit_progress(app: &AppHandle, percent: u8, stage: &str) {
    let _ = app.emit(
        "setup://progress",
        InstallProgressPayload {
            percent,
            stage: stage.to_string(),
        },
    );
}

pub fn default_install_directory() -> PathBuf {
    if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
        return PathBuf::from(local_app_data).join("Atmos");
    }
    PathBuf::from(r"C:\Users\Default\AppData\Local\Atmos")
}

pub fn validate_install_dir(raw: &str) -> Result<PathBuf, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("Destination folder cannot be empty.".into());
    }
    let path = PathBuf::from(trimmed);
    if !path.is_absolute() {
        return Err("Destination folder must be an absolute path.".into());
    }
    let normalized = trimmed.to_ascii_lowercase().replace('/', "\\");
    let blocked = ["c:\\", "c:\\windows", "c:\\windows\\system32"];
    if blocked.contains(&normalized.trim_end_matches('\\'))
        && normalized.trim_end_matches('\\') != "c:"
    {
        return Err("Cannot install directly into a protected Windows system folder.".into());
    }
    if path.parent().is_none() {
        return Err(
            "Cannot install directly to a drive root. Choose a subfolder like Atmos.".into(),
        );
    }
    Ok(path)
}

pub fn check_webview2_installed() -> bool {
    #[cfg(windows)]
    {
        let keys = [
            r"HKLM\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}",
            r"HKCU\Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}",
        ];
        for key in keys {
            if let Ok(out) = std::process::Command::new("reg")
                .args(["query", key, "/v", "pv"])
                .output()
            {
                if out.status.success() {
                    return true;
                }
            }
        }
        false
    }
    #[cfg(not(windows))]
    {
        false
    }
}

#[tauri::command]
fn get_setup_defaults() -> SetupDefaults {
    SetupDefaults {
        version: env!("CARGO_PKG_VERSION").to_string(),
        default_install_dir: default_install_directory().to_string_lossy().to_string(),
        has_embedded_payload: cfg!(atmos_embedded_payload),
        webview2_ready: check_webview2_installed(),
    }
}

#[tauri::command]
fn pick_install_folder(current_dir: String) -> Option<String> {
    #[cfg(windows)]
    {
        let escaped = current_dir.replace('\'', "''");
        let script = format!(
            "Add-Type -AssemblyName System.Windows.Forms; \
             $dlg = New-Object System.Windows.Forms.FolderBrowserDialog; \
             $dlg.Description = 'Choose Atmos installation folder'; \
             if (Test-Path '{escaped}') {{ $dlg.SelectedPath = '{escaped}' }}; \
             if ($dlg.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {{ Write-Output $dlg.SelectedPath }}"
        );
        let out = std::process::Command::new("powershell")
            .args(["-NoProfile", "-Command", &script])
            .output()
            .ok()?;
        let chosen = String::from_utf8_lossy(&out.stdout).trim().to_string();
        if chosen.is_empty() {
            None
        } else {
            Some(chosen)
        }
    }
    #[cfg(not(windows))]
    {
        let _ = current_dir;
        None
    }
}

fn write_payload_files(install_dir: &Path, target_exe: &Path) -> Result<(), String> {
    let target_loader = install_dir.join("WebView2Loader.dll");
    #[cfg(atmos_embedded_payload)]
    {
        std::fs::write(target_exe, EMBEDDED_APP_BYTES)
            .map_err(|e| format!("Failed to write Atmos.exe: {e}"))?;
        std::fs::write(&target_loader, EMBEDDED_LOADER_BYTES)
            .map_err(|e| format!("Failed to write WebView2Loader.dll: {e}"))?;
        Ok(())
    }
    #[cfg(not(atmos_embedded_payload))]
    {
        let current_exe = std::env::current_exe().map_err(|e| e.to_string())?;
        let side_by_side = current_exe
            .parent()
            .map(|p| p.join("atmos-desktop.exe"))
            .filter(|p| p.is_file());
        if let Some(src) = side_by_side {
            std::fs::copy(&src, target_exe)
                .map_err(|e| format!("Failed to copy Atmos.exe: {e}"))?;
            if let Some(loader_src) = current_exe
                .parent()
                .map(|p| p.join("WebView2Loader.dll"))
                .filter(|p| p.is_file())
            {
                std::fs::copy(&loader_src, &target_loader)
                    .map_err(|e| format!("Failed to copy WebView2Loader.dll: {e}"))?;
            }
            return Ok(());
        }
        Err("Installer payload not found. Build Atmos release binary first before packaging atmos-setup.exe.".into())
    }
}

#[cfg(windows)]
fn create_shortcut(lnk_path: &Path, target_exe: &Path, working_dir: &Path) -> Result<(), String> {
    let lnk = lnk_path.to_string_lossy().replace('\'', "''");
    let target = target_exe.to_string_lossy().replace('\'', "''");
    let work = working_dir.to_string_lossy().replace('\'', "''");
    let script = format!(
        "$ws = New-Object -ComObject WScript.Shell; \
         $s = $ws.CreateShortcut('{lnk}'); \
         $s.TargetPath = '{target}'; \
         $s.WorkingDirectory = '{work}'; \
         $s.IconLocation = '{target},0'; \
         $s.Description = 'Atmos Desktop Experience Engine'; \
         $s.Save()"
    );
    let out = std::process::Command::new("powershell")
        .args(["-NoProfile", "-Command", &script])
        .output()
        .map_err(|e| format!("Shortcut command failed: {e}"))?;
    if !out.status.success() {
        return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
    }
    Ok(())
}

#[cfg(windows)]
fn register_windows_apps(
    install_dir: &Path,
    target_exe: &Path,
    uninstall_exe: &Path,
    launch_on_startup: bool,
) -> Result<(), String> {
    let reg_key = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\Atmos";
    let version = env!("CARGO_PKG_VERSION");
    let uninstall_cmd = format!("\"{}\" --uninstall", uninstall_exe.display());

    let entries = [
        ("DisplayName", "REG_SZ", "Atmos"),
        ("DisplayVersion", "REG_SZ", version),
        ("Publisher", "REG_SZ", "Project Atmos Contributors"),
        ("InstallLocation", "REG_SZ", &install_dir.to_string_lossy()),
        ("DisplayIcon", "REG_SZ", &target_exe.to_string_lossy()),
        ("UninstallString", "REG_SZ", &uninstall_cmd),
    ];

    for (name, kind, value) in entries {
        let out = std::process::Command::new("reg")
            .args(["add", reg_key, "/v", name, "/t", kind, "/d", value, "/f"])
            .output()
            .map_err(|e| format!("Registry update failed: {e}"))?;
        if !out.status.success() {
            return Err("Failed to register Atmos uninstaller in Windows Registry.".into());
        }
    }

    let run_key = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run";
    if launch_on_startup {
        let val = format!("\"{}\"", target_exe.display());
        let _ = std::process::Command::new("reg")
            .args([
                "add", run_key, "/v", "Atmos", "/t", "REG_SZ", "/d", &val, "/f",
            ])
            .output();
    } else {
        let _ = std::process::Command::new("reg")
            .args(["delete", run_key, "/v", "Atmos", "/f"])
            .output();
    }

    Ok(())
}

#[tauri::command]
async fn run_install(app: AppHandle, options: InstallOptions) -> Result<String, String> {
    let install_dir = validate_install_dir(&options.install_dir)?;

    emit_progress(&app, 18, "Checking WebView2 Runtime...");
    let _wv2 = check_webview2_installed();

    emit_progress(&app, 36, "Preparing installation directory...");
    std::fs::create_dir_all(&install_dir)
        .map_err(|e| format!("Unable to create {}: {e}", install_dir.display()))?;

    let target_exe = install_dir.join("Atmos.exe");
    let uninstall_exe = install_dir.join("Uninstall.exe");

    emit_progress(&app, 58, "Installing Atmos executable...");
    write_payload_files(&install_dir, &target_exe)?;

    if let Ok(self_exe) = std::env::current_exe() {
        if self_exe != uninstall_exe {
            let _ = std::fs::copy(&self_exe, &uninstall_exe);
        }
    }

    #[cfg(windows)]
    {
        emit_progress(&app, 78, "Creating Windows shortcuts...");
        if options.start_menu_shortcut {
            if let Ok(appdata) = std::env::var("APPDATA") {
                let start_menu = PathBuf::from(appdata)
                    .join("Microsoft")
                    .join("Windows")
                    .join("Start Menu")
                    .join("Programs");
                let _ = std::fs::create_dir_all(&start_menu);
                let _ = create_shortcut(&start_menu.join("Atmos.lnk"), &target_exe, &install_dir);
            }
        }
        if options.desktop_shortcut {
            if let Ok(profile) = std::env::var("USERPROFILE") {
                let desktop = PathBuf::from(profile).join("Desktop");
                let _ = create_shortcut(&desktop.join("Atmos.lnk"), &target_exe, &install_dir);
            }
        }

        emit_progress(&app, 92, "Registering Atmos in Windows...");
        register_windows_apps(
            &install_dir,
            &target_exe,
            &uninstall_exe,
            options.launch_on_startup,
        )?;
    }

    emit_progress(&app, 100, "Installation complete");
    Ok(target_exe.to_string_lossy().to_string())
}

#[tauri::command]
fn launch_installed_app(exe_path: String) -> Result<(), String> {
    let path = PathBuf::from(exe_path);
    if !path.is_file() {
        return Err("Installed Atmos executable was not found.".into());
    }
    std::process::Command::new(&path)
        .spawn()
        .map_err(|e| format!("Failed to launch Atmos: {e}"))?;
    Ok(())
}

pub fn run_uninstall() -> Result<(), String> {
    #[cfg(windows)]
    {
        let _ = std::process::Command::new("taskkill")
            .args(["/IM", "Atmos.exe", "/F"])
            .output();

        if let Ok(appdata) = std::env::var("APPDATA") {
            let lnk = PathBuf::from(appdata)
                .join("Microsoft")
                .join("Windows")
                .join("Start Menu")
                .join("Programs")
                .join("Atmos.lnk");
            let _ = std::fs::remove_file(lnk);
        }
        if let Ok(profile) = std::env::var("USERPROFILE") {
            let lnk = PathBuf::from(profile).join("Desktop").join("Atmos.lnk");
            let _ = std::fs::remove_file(lnk);
        }

        let _ = std::process::Command::new("reg")
            .args([
                "delete",
                r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run",
                "/v",
                "Atmos",
                "/f",
            ])
            .output();
        let _ = std::process::Command::new("reg")
            .args([
                "delete",
                r"HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\Atmos",
                "/f",
            ])
            .output();

        let install_dir = default_install_directory();
        let _ = std::fs::remove_file(install_dir.join("Atmos.exe"));
        let _ = std::fs::remove_file(install_dir.join("WebView2Loader.dll"));
    }
    Ok(())
}

pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            get_setup_defaults,
            pick_install_folder,
            run_install,
            launch_installed_app
        ])
        .run(tauri::generate_context!())
        .expect("error while running Atmos Setup");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_install_directories_safely() {
        assert!(validate_install_dir("").is_err());
        assert!(validate_install_dir("relative\\Atmos").is_err());
        assert!(validate_install_dir("C:\\").is_err());
        assert!(validate_install_dir("C:\\Windows").is_err());

        let valid = validate_install_dir("C:\\Users\\Alice\\AppData\\Local\\Atmos")
            .expect("valid user install path");
        assert_eq!(
            valid,
            PathBuf::from("C:\\Users\\Alice\\AppData\\Local\\Atmos")
        );
    }
}
