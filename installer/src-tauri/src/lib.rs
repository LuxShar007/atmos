use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{AppHandle, Emitter};

static UNINSTALL_MODE: AtomicBool = AtomicBool::new(false);

#[cfg(atmos_embedded_payload)]
const EMBEDDED_APP_BYTES: &[u8] = include_bytes!(concat!(env!("OUT_DIR"), "/atmos-desktop.exe"));
#[cfg(atmos_embedded_loader)]
const EMBEDDED_LOADER_BYTES: &[u8] =
    include_bytes!(concat!(env!("OUT_DIR"), "/WebView2Loader.dll"));

pub fn verify_embedded_payload() -> Result<usize, String> {
    #[cfg(atmos_embedded_payload)]
    {
        if EMBEDDED_APP_BYTES.is_empty() {
            return Err("Embedded Atmos application payload is empty.".into());
        }
        Ok(EMBEDDED_APP_BYTES.len())
    }
    #[cfg(not(atmos_embedded_payload))]
    {
        Err("Embedded Atmos application payload is missing from atmos-setup.exe.".into())
    }
}

pub fn run_smoke_install(target_dir: &str) -> Result<PathBuf, String> {
    let install_dir = validate_install_dir(target_dir)?;
    std::fs::create_dir_all(&install_dir)
        .map_err(|e| format!("Unable to create {}: {e}", install_dir.display()))?;
    let target_exe = install_dir.join("Atmos.exe");
    write_payload_files(&install_dir, &target_exe)?;
    let meta = std::fs::metadata(&target_exe).map_err(|e| {
        format!(
            "Installed Atmos.exe missing at {}: {e}",
            target_exe.display()
        )
    })?;
    if meta.len() == 0 {
        return Err(format!(
            "Installed Atmos.exe is empty at {}",
            target_exe.display()
        ));
    }
    Ok(target_exe)
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SetupDefaults {
    pub version: String,
    pub publisher: String,
    pub mode: String,
    pub default_install_dir: String,
    pub existing_install_dir: Option<String>,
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
    if trimmed.contains('\0') {
        return Err("Destination folder contains invalid characters.".into());
    }
    if trimmed.starts_with("\\\\") || trimmed.starts_with("//") {
        return Err("Network UNC paths are not supported for installation.".into());
    }
    let path = PathBuf::from(trimmed);
    if !path.is_absolute() {
        return Err("Destination folder must be an absolute path.".into());
    }
    if path
        .components()
        .any(|c| matches!(c, std::path::Component::ParentDir))
    {
        return Err("Destination folder cannot contain parent directory traversal ('..').".into());
    }
    let normalized = trimmed
        .to_ascii_lowercase()
        .replace('/', "\\")
        .trim_end_matches('\\')
        .to_string();
    let blocked_prefixes = [
        "c:\\windows",
        "c:\\program files",
        "c:\\program files (x86)",
        "c:\\programdata",
    ];
    if blocked_prefixes
        .iter()
        .any(|p| normalized == *p || normalized.starts_with(&format!("{p}\\")))
    {
        return Err("Cannot install into a protected Windows system or global folder.".into());
    }
    if path.parent().is_none() || normalized.ends_with(':') {
        return Err(
            "Cannot install directly to a drive root. Choose a subfolder like Atmos.".into(),
        );
    }
    Ok(path)
}

pub fn validate_launch_exe_path(raw: &str) -> Result<PathBuf, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.contains('\0') {
        return Err("Invalid Atmos executable path.".into());
    }
    let path = PathBuf::from(trimmed);
    if !path.is_absolute()
        || path
            .components()
            .any(|c| matches!(c, std::path::Component::ParentDir))
    {
        return Err("Invalid Atmos executable path.".into());
    }
    let file_name = path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or_default();
    if !file_name.eq_ignore_ascii_case("Atmos.exe") {
        return Err("Only Atmos.exe may be launched from the installer.".into());
    }
    let parent = path
        .parent()
        .and_then(|p| p.to_str())
        .ok_or_else(|| "Invalid Atmos install directory.".to_string())?;
    validate_install_dir(parent)?;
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

#[cfg(windows)]
fn read_registered_install_dir() -> Option<String> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    let out = std::process::Command::new("reg")
        .args([
            "query",
            r"HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\Atmos",
            "/v",
            "InstallLocation",
        ])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    let text = String::from_utf8_lossy(&out.stdout);
    for line in text.lines() {
        if line.contains("InstallLocation") && line.contains("REG_SZ") {
            if let Some(val) = line.split("REG_SZ").nth(1) {
                let trimmed = val.trim();
                if !trimmed.is_empty() && PathBuf::from(trimmed).join("Atmos.exe").is_file() {
                    return Some(trimmed.to_string());
                }
            }
        }
    }
    None
}

#[cfg(not(windows))]
fn read_registered_install_dir() -> Option<String> {
    None
}

#[tauri::command]
fn get_setup_defaults() -> SetupDefaults {
    let default_dir = default_install_directory();
    let existing_install_dir = read_registered_install_dir().or_else(|| {
        default_dir
            .join("Atmos.exe")
            .is_file()
            .then(|| default_dir.to_string_lossy().to_string())
    });
    SetupDefaults {
        version: env!("CARGO_PKG_VERSION").to_string(),
        publisher: "A5mos Studio".to_string(),
        mode: if UNINSTALL_MODE.load(Ordering::SeqCst) {
            "uninstall".to_string()
        } else {
            "install".to_string()
        },
        default_install_dir: default_dir.to_string_lossy().to_string(),
        existing_install_dir,
        has_embedded_payload: cfg!(atmos_embedded_payload),
        webview2_ready: check_webview2_installed(),
    }
}

#[tauri::command]
fn pick_install_folder(current_dir: String) -> Option<String> {
    #[cfg(windows)]
    {
        let script = "Add-Type -AssemblyName System.Windows.Forms; \
             $dlg = New-Object System.Windows.Forms.FolderBrowserDialog; \
             $dlg.Description = 'Choose Atmos installation folder'; \
             if ($env:ATMOS_CURRENT_DIR -and (Test-Path -LiteralPath $env:ATMOS_CURRENT_DIR)) { $dlg.SelectedPath = $env:ATMOS_CURRENT_DIR }; \
             if ($dlg.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { Write-Output $dlg.SelectedPath }";
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        let out = std::process::Command::new("powershell")
            .env("ATMOS_CURRENT_DIR", current_dir)
            .args([
                "-NoProfile",
                "-NonInteractive",
                "-WindowStyle",
                "Hidden",
                "-Command",
                script,
            ])
            .creation_flags(CREATE_NO_WINDOW)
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

#[cfg(windows)]
fn stop_running_atmos_if_needed(target_exe: &Path) {
    if !target_exe.exists() {
        return;
    }
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    let _ = std::process::Command::new("taskkill")
        .args(["/IM", "Atmos.exe", "/T"])
        .creation_flags(CREATE_NO_WINDOW)
        .status();
    std::thread::sleep(std::time::Duration::from_millis(350));
    let _ = std::process::Command::new("taskkill")
        .args(["/F", "/IM", "Atmos.exe", "/T"])
        .creation_flags(CREATE_NO_WINDOW)
        .status();
}

fn write_payload_files(install_dir: &Path, target_exe: &Path) -> Result<(), String> {
    let target_loader = install_dir.join("WebView2Loader.dll");
    let _current_exe = std::env::current_exe().ok();

    #[cfg(windows)]
    stop_running_atmos_if_needed(target_exe);

    #[cfg(atmos_embedded_payload)]
    {
        std::fs::write(target_exe, EMBEDDED_APP_BYTES)
            .map_err(|e| format!("Failed to write Atmos.exe: {e}"))?;
    }
    #[cfg(not(atmos_embedded_payload))]
    {
        let side_by_side = _current_exe
            .as_ref()
            .and_then(|exe| exe.parent())
            .map(|p| p.join("atmos-desktop.exe"))
            .filter(|p| p.is_file());
        if let Some(src) = side_by_side {
            std::fs::copy(&src, target_exe)
                .map_err(|e| format!("Failed to copy Atmos.exe: {e}"))?;
        } else {
            return Err(
                "Installer payload not found. Build Atmos release binary first before packaging atmos-setup.exe."
                    .into(),
            );
        }
    }

    #[cfg(atmos_embedded_loader)]
    {
        std::fs::write(&target_loader, EMBEDDED_LOADER_BYTES)
            .map_err(|e| format!("Failed to write WebView2Loader.dll: {e}"))?;
    }
    #[cfg(not(atmos_embedded_loader))]
    {
        if let Some(loader_src) = _current_exe
            .as_ref()
            .and_then(|exe| exe.parent())
            .map(|p| p.join("WebView2Loader.dll"))
            .filter(|p| p.is_file())
        {
            std::fs::copy(&loader_src, &target_loader)
                .map_err(|e| format!("Failed to copy WebView2Loader.dll: {e}"))?;
        }
    }

    Ok(())
}

#[cfg(windows)]
fn create_shortcut(lnk_path: &Path, target_exe: &Path, working_dir: &Path) -> Result<(), String> {
    let script = "$ws = New-Object -ComObject WScript.Shell; \
         $s = $ws.CreateShortcut($env:ATMOS_LNK_PATH); \
         $s.TargetPath = $env:ATMOS_TARGET_EXE; \
         $s.WorkingDirectory = $env:ATMOS_WORK_DIR; \
         $s.IconLocation = \"$($env:ATMOS_TARGET_EXE),0\"; \
         $s.Description = 'Atmos Desktop Experience Engine'; \
         $s.Save()";
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    let out = std::process::Command::new("powershell")
        .env("ATMOS_LNK_PATH", lnk_path.as_os_str())
        .env("ATMOS_TARGET_EXE", target_exe.as_os_str())
        .env("ATMOS_WORK_DIR", working_dir.as_os_str())
        .args([
            "-NoProfile",
            "-NonInteractive",
            "-WindowStyle",
            "Hidden",
            "-Command",
            script,
        ])
        .creation_flags(CREATE_NO_WINDOW)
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
        ("Publisher", "REG_SZ", "A5mos Studio"),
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
    let path = validate_launch_exe_path(&exe_path)?;
    if !path.is_file() {
        return Err("Installed Atmos executable was not found.".into());
    }
    std::process::Command::new(&path)
        .spawn()
        .map_err(|e| format!("Failed to launch Atmos: {e}"))?;
    Ok(())
}

fn perform_uninstall(app: Option<&AppHandle>, remove_user_data: bool) -> Result<(), String> {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;

        if let Some(app) = app {
            emit_progress(app, 18, "Stopping running Atmos processes...");
        }
        let _ = std::process::Command::new("taskkill")
            .args(["/IM", "Atmos.exe", "/T"])
            .creation_flags(CREATE_NO_WINDOW)
            .output();
        std::thread::sleep(std::time::Duration::from_millis(300));
        let _ = std::process::Command::new("taskkill")
            .args(["/F", "/IM", "Atmos.exe", "/T"])
            .creation_flags(CREATE_NO_WINDOW)
            .output();

        let install_dir = read_registered_install_dir()
            .map(PathBuf::from)
            .unwrap_or_else(default_install_directory);

        if let Some(app) = app {
            emit_progress(app, 42, "Removing shortcuts and startup entries...");
        }
        if let Ok(appdata) = std::env::var("APPDATA") {
            let lnk = PathBuf::from(&appdata)
                .join("Microsoft")
                .join("Windows")
                .join("Start Menu")
                .join("Programs")
                .join("Atmos.lnk");
            let _ = std::fs::remove_file(lnk);

            if remove_user_data {
                let app_data_dir = PathBuf::from(&appdata).join("app.atmos.desktop");
                if app_data_dir.is_dir() {
                    let _ = std::fs::remove_dir_all(&app_data_dir);
                }
            }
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
            .creation_flags(CREATE_NO_WINDOW)
            .output();
        let _ = std::process::Command::new("reg")
            .args([
                "delete",
                r"HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\Atmos",
                "/f",
            ])
            .creation_flags(CREATE_NO_WINDOW)
            .output();

        if let Some(app) = app {
            emit_progress(app, 78, "Removing Atmos application files...");
        }
        let _ = std::fs::remove_file(install_dir.join("Atmos.exe"));
        let _ = std::fs::remove_file(install_dir.join("WebView2Loader.dll"));

        // If invoked from the installed Uninstall.exe, schedule self-removal after exit
        if let Ok(self_exe) = std::env::current_exe() {
            if self_exe
                .file_name()
                .and_then(|n| n.to_str())
                .is_some_and(|n| n.eq_ignore_ascii_case("Uninstall.exe"))
            {
                schedule_self_cleanup(&self_exe, &install_dir);
            }
        }
    }
    #[cfg(not(windows))]
    {
        let _ = remove_user_data;
    }

    if let Some(app) = app {
        emit_progress(app, 100, "Atmos has been uninstalled");
    }
    Ok(())
}

pub fn run_uninstall() -> Result<(), String> {
    perform_uninstall(None, false)
}

#[tauri::command]
async fn run_uninstall_ui(app: AppHandle, remove_user_data: bool) -> Result<(), String> {
    perform_uninstall(Some(&app), remove_user_data)
}


#[cfg(windows)]
fn schedule_self_cleanup(self_exe: &Path, install_dir: &Path) {
    use std::io::Write;
    use std::os::windows::process::CommandExt;

    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    const SCRIPT: &str = r#"
param([string]$ExecutablePath, [string]$InstallDirectory)
Start-Sleep -Milliseconds 900
for ($attempt = 0; $attempt -lt 20; $attempt++) {
    try {
        if (Test-Path -LiteralPath $ExecutablePath) {
            Remove-Item -LiteralPath $ExecutablePath -Force -ErrorAction Stop
        }
        if (-not (Test-Path -LiteralPath $ExecutablePath)) {
            try {
                Remove-Item -LiteralPath $InstallDirectory -Force -ErrorAction Stop
            } catch {}
            break
        }
    } catch {}
    Start-Sleep -Milliseconds 500
}
Remove-Item -LiteralPath $PSCommandPath -Force -ErrorAction SilentlyContinue
"#;

    let nonce = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|duration| duration.as_nanos())
        .unwrap_or_default();
    let script_path = std::env::temp_dir().join(format!(
        "atmos-uninstall-cleanup-{}-{nonce}.ps1",
        std::process::id()
    ));
    let Ok(mut script_file) = std::fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&script_path)
    else {
        return;
    };

    if script_file.write_all(SCRIPT.as_bytes()).is_err() {
        let _ = std::fs::remove_file(&script_path);
        return;
    }
    drop(script_file);

    let result = std::process::Command::new("powershell.exe")
        .args([
            "-NoProfile",
            "-NonInteractive",
            "-WindowStyle",
            "Hidden",
            "-ExecutionPolicy",
            "Bypass",
            "-File",
        ])
        .arg(&script_path)
        .arg(self_exe)
        .arg(install_dir)
        .creation_flags(CREATE_NO_WINDOW)
        .spawn();

    if result.is_err() {
        let _ = std::fs::remove_file(&script_path);
    }
}

pub fn run_with_mode(uninstall: bool) {
    UNINSTALL_MODE.store(uninstall, Ordering::SeqCst);
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            get_setup_defaults,
            pick_install_folder,
            run_install,
            run_uninstall_ui,
            launch_installed_app
        ])
        .run(tauri::generate_context!())
        .expect("error while running Atmos Setup");
}

pub fn run() {
    run_with_mode(false);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_install_directories_safely() {
        assert!(validate_install_dir("").is_err());
        assert!(validate_install_dir("relative\\Atmos").is_err());
        assert!(validate_install_dir("\\\\server\\share\\Atmos").is_err());
        assert!(validate_install_dir("C:\\Users\\Alice\\..\\Windows\\Atmos").is_err());
        assert!(validate_install_dir("C:\\").is_err());
        assert!(validate_install_dir("C:\\Windows").is_err());
        assert!(validate_install_dir("C:\\Windows\\SysWOW64\\Atmos").is_err());
        assert!(validate_install_dir("C:\\Program Files\\Atmos").is_err());

        let valid = validate_install_dir("C:\\Users\\Alice\\AppData\\Local\\Atmos")
            .expect("valid user install path");
        assert_eq!(
            valid,
            PathBuf::from("C:\\Users\\Alice\\AppData\\Local\\Atmos")
        );
    }

    #[test]
    fn validates_launch_executable_path_strictly() {
        assert!(validate_launch_exe_path("").is_err());
        assert!(validate_launch_exe_path("C:\\Windows\\System32\\cmd.exe").is_err());
        assert!(
            validate_launch_exe_path("C:\\Users\\Alice\\AppData\\Local\\Atmos\\evil.exe").is_err()
        );
        assert!(validate_launch_exe_path("C:\\Users\\Alice\\..\\Atmos\\Atmos.exe").is_err());
        assert!(
            validate_launch_exe_path("C:\\Users\\Alice\\AppData\\Local\\Atmos\\Atmos.exe").is_ok()
        );
    }
}
