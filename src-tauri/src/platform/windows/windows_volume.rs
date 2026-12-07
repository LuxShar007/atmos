use serde::{Deserialize, Serialize};
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Emitter};

#[cfg(windows)]
use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
#[cfg(windows)]
use windows::Win32::Media::Audio::{eMultimedia, eRender, IMMDeviceEnumerator, MMDeviceEnumerator};
#[cfg(windows)]
use windows::Win32::System::Com::{
    CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_ALL, COINIT_MULTITHREADED,
};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemVolumeState {
    pub level_percent: u8,
    pub muted: bool,
    pub available: bool,
}

impl Default for SystemVolumeState {
    fn default() -> Self {
        Self {
            level_percent: 50,
            muted: false,
            available: false,
        }
    }
}

#[cfg(windows)]
fn with_endpoint_volume<T, F>(f: F) -> Result<T, String>
where
    F: FnOnce(&IAudioEndpointVolume) -> Result<T, String>,
{
    unsafe {
        let hr = CoInitializeEx(None, COINIT_MULTITHREADED);
        let should_uninit = hr.is_ok();
        let res = (|| {
            let enumerator: IMMDeviceEnumerator =
                CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)
                    .map_err(|e| format!("MMDeviceEnumerator failed: {e}"))?;
            let device = enumerator
                .GetDefaultAudioEndpoint(eRender, eMultimedia)
                .map_err(|e| format!("GetDefaultAudioEndpoint failed: {e}"))?;
            let endpoint: IAudioEndpointVolume = device
                .Activate(CLSCTX_ALL, None)
                .map_err(|e| format!("Activate IAudioEndpointVolume failed: {e}"))?;
            f(&endpoint)
        })();
        if should_uninit {
            CoUninitialize();
        }
        res
    }
}

pub fn read_system_volume() -> SystemVolumeState {
    #[cfg(windows)]
    {
        with_endpoint_volume(|endpoint| unsafe {
            let scalar = endpoint
                .GetMasterVolumeLevelScalar()
                .map_err(|e| format!("GetMasterVolumeLevelScalar failed: {e}"))?;
            let muted = endpoint
                .GetMute()
                .map_err(|e| format!("GetMute failed: {e}"))?
                .as_bool();
            let pct = (scalar.clamp(0.0, 1.0) * 100.0).round() as u8;
            Ok(SystemVolumeState {
                level_percent: pct,
                muted,
                available: true,
            })
        })
        .unwrap_or_default()
    }
    #[cfg(not(windows))]
    {
        SystemVolumeState::default()
    }
}

pub fn write_system_volume(
    level_percent: Option<u8>,
    muted: Option<bool>,
) -> Result<SystemVolumeState, String> {
    #[cfg(windows)]
    {
        with_endpoint_volume(|endpoint| unsafe {
            if let Some(pct) = level_percent {
                let scalar = (pct.min(100) as f32) / 100.0;
                endpoint
                    .SetMasterVolumeLevelScalar(scalar, std::ptr::null())
                    .map_err(|e| format!("SetMasterVolumeLevelScalar failed: {e}"))?;
            }
            if let Some(mute) = muted {
                endpoint
                    .SetMute(mute, std::ptr::null())
                    .map_err(|e| format!("SetMute failed: {e}"))?;
            }
            let scalar = endpoint.GetMasterVolumeLevelScalar().unwrap_or(0.5);
            let is_muted = endpoint.GetMute().map(|b| b.as_bool()).unwrap_or(false);
            Ok(SystemVolumeState {
                level_percent: (scalar.clamp(0.0, 1.0) * 100.0).round() as u8,
                muted: is_muted,
                available: true,
            })
        })
    }
    #[cfg(not(windows))]
    {
        let _ = (level_percent, muted);
        Ok(SystemVolumeState::default())
    }
}

/// Polls Windows master audio endpoint at 120ms and emits `atmos://volume-changed`
/// strictly on state transitions (zero duplicate adjustments, zero focus stealing).
pub fn start_volume_watcher(app: AppHandle) {
    #[cfg(windows)]
    {
        let _ = thread::Builder::new()
            .name("atmos-volume-watcher".into())
            .spawn(move || {
                let mut last = read_system_volume();
                loop {
                    thread::sleep(Duration::from_millis(120));
                    let current = read_system_volume();
                    if current.available && current != last {
                        last = current;
                        let _ = app.emit("atmos://volume-changed", current);
                    }
                }
            });
    }
    #[cfg(not(windows))]
    {
        let _ = app;
    }
}

#[cfg(test)]
mod tests {
    use super::read_system_volume;

    #[test]
    fn reads_system_volume_without_panicking() {
        let state = read_system_volume();
        assert!(state.level_percent <= 100);
    }
}
