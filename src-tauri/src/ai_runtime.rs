//! Atmos-managed local Ollama runtime for Windows.
//!
//! The runtime archive is downloaded from the official Ollama GitHub release,
//! verified against its published SHA-256 digest, extracted safely, and launched
//! as a loopback-only child process. No shell or administrator privileges are used.

use serde::Serialize;
use std::{
    fs::{self, File},
    io::{Read, Write},
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    sync::Mutex,
    time::Duration,
};
use tauri::State;

const RELEASE_API: &str = "https://api.github.com/repos/ollama/ollama/releases/latest";
const ASSET_NAME: &str = "ollama-windows-amd64.zip";
const MODEL_TAG: &str = "qwen2.5:3b";
const OLLAMA_HOST: &str = "127.0.0.1:11434";

pub struct AiRuntime {
    root: PathBuf,
    child: Mutex<Option<Child>>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AiRuntimeStatus {
    pub installed: bool,
    pub running: bool,
    pub model_installed: bool,
    pub runtime_path: String,
    pub model_tag: String,
}

#[derive(Debug, serde::Deserialize)]
struct GithubRelease {
    assets: Vec<GithubAsset>,
}

#[derive(Debug, serde::Deserialize)]
struct GithubAsset {
    name: String,
    browser_download_url: String,
    digest: Option<String>,
}

impl AiRuntime {
    pub fn new(root: PathBuf) -> Self {
        Self {
            root,
            child: Mutex::new(None),
        }
    }

    fn executable(&self) -> PathBuf {
        self.root.join("runtime").join("ollama.exe")
    }

    fn is_installed(&self) -> bool {
        self.executable().is_file()
    }

    fn is_server_ready() -> bool {
        let address = OLLAMA_HOST
            .parse()
            .expect("the configured Ollama loopback address is valid");
        std::net::TcpStream::connect_timeout(&address, Duration::from_millis(250)).is_ok()
    }

    fn start_process(&self) -> Result<(), String> {
        if Self::is_server_ready() {
            return Ok(());
        }
        if !self.is_installed() {
            return Err("The Atmos AI runtime has not been installed yet.".into());
        }

        let models_dir = self.root.join("models");
        fs::create_dir_all(&models_dir)
            .map_err(|error| format!("Cannot create model directory: {error}"))?;

        let mut guard = self
            .child
            .lock()
            .map_err(|_| "AI runtime process lock is unavailable".to_string())?;

        if let Some(child) = guard.as_mut() {
            if child
                .try_wait()
                .map_err(|error| error.to_string())?
                .is_none()
            {
                return Ok(());
            }
            *guard = None;
        }

        let mut command = Command::new(self.executable());
        command
            .arg("serve")
            .env("OLLAMA_HOST", OLLAMA_HOST)
            .env("OLLAMA_MODELS", models_dir)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null());

        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            command.creation_flags(0x08000000);
        }

        let child = command
            .spawn()
            .map_err(|error| format!("Could not start the bundled Ollama runtime: {error}"))?;
        *guard = Some(child);

        for _ in 0..40 {
            if Self::is_server_ready() {
                return Ok(());
            }
            std::thread::sleep(Duration::from_millis(150));
        }

        Err(
            "The local AI server did not become ready. Check the runtime files and try again."
                .into(),
        )
    }

    pub fn stop_process(&self) -> Result<(), String> {
        let mut guard = self
            .child
            .lock()
            .map_err(|_| "AI runtime process lock is unavailable".to_string())?;

        if let Some(mut child) = guard.take() {
            let _ = child.kill();
            let _ = child.wait();
        }

        Ok(())
    }
}

impl Drop for AiRuntime {
    fn drop(&mut self) {
        if let Ok(child) = self.child.get_mut() {
            if let Some(mut process) = child.take() {
                let _ = process.kill();
                let _ = process.wait();
            }
        }
    }
}

#[tauri::command]
pub async fn ai_runtime_status(runtime: State<'_, AiRuntime>) -> Result<AiRuntimeStatus, String> {
    let installed = runtime.is_installed();
    let running = AiRuntime::is_server_ready();

    let model_installed = if running {
        let client = reqwest::Client::builder()
            .timeout(Duration::from_secs(3))
            .build()
            .map_err(|error| error.to_string())?;
        let response = client
            .get("http://127.0.0.1:11434/api/tags")
            .send()
            .await
            .map_err(|error| format!("Local AI status check failed: {error}"))?;

        if !response.status().is_success() {
            false
        } else {
            let data: serde_json::Value =
                response.json().await.map_err(|error| error.to_string())?;
            data["models"].as_array().is_some_and(|models| {
                models
                    .iter()
                    .any(|model| model["name"].as_str() == Some(MODEL_TAG))
            })
        }
    } else {
        false
    };

    Ok(AiRuntimeStatus {
        installed,
        running,
        model_installed,
        runtime_path: runtime.executable().display().to_string(),
        model_tag: MODEL_TAG.into(),
    })
}

fn install_runtime_archive(root: &Path) -> Result<(), String> {
    let client = reqwest::blocking::Client::builder()
        .user_agent("Atmos-Desktop-AI-Runtime")
        .timeout(Duration::from_secs(900))
        .build()
        .map_err(|error| error.to_string())?;

    let release: GithubRelease = client
        .get(RELEASE_API)
        .send()
        .map_err(|error| format!("Could not reach the official Ollama release service: {error}"))?
        .error_for_status()
        .map_err(|error| error.to_string())?
        .json()
        .map_err(|error| format!("Invalid release metadata: {error}"))?;

    let asset = release
        .assets
        .into_iter()
        .find(|asset| asset.name == ASSET_NAME)
        .ok_or_else(|| {
            "The official Ollama Windows runtime archive was not found in the latest release."
                .to_string()
        })?;

    let digest = asset.digest.ok_or_else(|| {
        "The release did not publish a SHA-256 digest; installation was stopped for safety."
            .to_string()
    })?;
    let expected = digest
        .strip_prefix("sha256:")
        .ok_or_else(|| "The release digest uses an unsupported format.".to_string())?;

    fs::create_dir_all(root)
        .map_err(|error| format!("Cannot create AI runtime folder: {error}"))?;

    let archive_path = root.join("ollama-runtime-download.zip");
    let mut response = client
        .get(&asset.browser_download_url)
        .send()
        .map_err(|error| format!("Runtime download failed: {error}"))?
        .error_for_status()
        .map_err(|error| error.to_string())?;

    let mut output = File::create(&archive_path).map_err(|error| error.to_string())?;
    let mut context = ring::digest::Context::new(&ring::digest::SHA256);
    let mut buffer = [0_u8; 128 * 1024];

    loop {
        let count = response
            .read(&mut buffer)
            .map_err(|error| format!("Runtime download was interrupted: {error}"))?;
        if count == 0 {
            break;
        }
        output
            .write_all(&buffer[..count])
            .map_err(|error| error.to_string())?;
        context.update(&buffer[..count]);
    }

    output.flush().map_err(|error| error.to_string())?;
    let actual = context
        .finish()
        .as_ref()
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect::<Vec<_>>()
        .join("");

    if !actual.eq_ignore_ascii_case(expected) {
        let _ = fs::remove_file(&archive_path);
        return Err(
            "The downloaded runtime failed SHA-256 verification. No runtime files were installed."
                .into(),
        );
    }
    drop(output);

    let staging_dir = root.join("runtime-staging");
    if staging_dir.exists() {
        fs::remove_dir_all(&staging_dir)
            .map_err(|error| format!("Cannot clear runtime staging folder: {error}"))?;
    }
    fs::create_dir_all(&staging_dir)
        .map_err(|error| format!("Cannot create runtime staging folder: {error}"))?;

    let archive_file = File::open(&archive_path).map_err(|error| error.to_string())?;
    let mut archive = zip::ZipArchive::new(archive_file)
        .map_err(|error| format!("The runtime archive is invalid: {error}"))?;

    for index in 0..archive.len() {
        let mut entry = archive.by_index(index).map_err(|error| error.to_string())?;
        let Some(relative) = entry.enclosed_name() else {
            continue;
        };

        if relative
            .components()
            .any(|component| !matches!(component, std::path::Component::Normal(_)))
        {
            continue;
        }

        let destination = staging_dir.join(relative);
        if entry.is_dir() {
            fs::create_dir_all(&destination).map_err(|error| error.to_string())?;
        } else {
            if let Some(parent) = destination.parent() {
                fs::create_dir_all(parent).map_err(|error| error.to_string())?;
            }

            let mut file = File::create(&destination).map_err(|error| error.to_string())?;
            std::io::copy(&mut entry, &mut file).map_err(|error| error.to_string())?;
            file.flush().map_err(|error| error.to_string())?;
        }
    }

    drop(archive);
    let _ = fs::remove_file(&archive_path);
    if !staging_dir.join("ollama.exe").is_file() {
        let _ = fs::remove_dir_all(&staging_dir);
        return Err(
            "The archive was extracted, but ollama.exe was not found. The runtime package may have changed."
                .into(),
        );
    }

    let runtime_dir = root.join("runtime");
    if runtime_dir.exists() {
        fs::remove_dir_all(&runtime_dir)
            .map_err(|error| format!("Cannot replace the previous runtime: {error}"))?;
    }
    fs::rename(&staging_dir, &runtime_dir)
        .map_err(|error| format!("Cannot activate the downloaded runtime: {error}"))?;

    Ok(())
}

#[tauri::command]
pub async fn ai_runtime_install(runtime: State<'_, AiRuntime>) -> Result<(), String> {
    if !cfg!(all(target_os = "windows", target_arch = "x86_64")) {
        return Err("The managed Atmos AI runtime currently supports Windows x64 only.".into());
    }

    if !runtime.is_installed() {
        let root = runtime.root.clone();
        tauri::async_runtime::spawn_blocking(move || install_runtime_archive(&root))
            .await
            .map_err(|error| format!("Runtime installer task failed: {error}"))??;
    }

    runtime.start_process()
}

#[tauri::command]
pub fn ai_runtime_start(runtime: State<'_, AiRuntime>) -> Result<(), String> {
    runtime.start_process()
}

#[tauri::command]
pub fn ai_runtime_stop(runtime: State<'_, AiRuntime>) -> Result<(), String> {
    runtime.stop_process()
}
