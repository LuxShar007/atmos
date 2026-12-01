#[cfg(windows)]
pub mod windows;

#[cfg(not(windows))]
pub mod fallback {
    use crate::audio::{AudioFeatures, AudioOutputDevice, PulseConfig, PulseState, PulseStatus};
    use crate::media::{MediaAdapter, MediaCommandAction, MediaState};
    use std::sync::{Arc, Mutex};

    pub struct UnsupportedMediaAdapter;

    impl UnsupportedMediaAdapter {
        pub fn start(_on_change: Arc<dyn Fn(MediaState) + Send + Sync>) -> Self {
            Self
        }
    }

    impl MediaAdapter for UnsupportedMediaAdapter {
        fn snapshot(&self, _preferred_session_id: Option<&str>) -> MediaState {
            MediaState::unsupported("Windows GSMTC media integration is unavailable on this OS.")
        }

        fn send_command(
            &self,
            _action: MediaCommandAction,
            _preferred_session_id: Option<&str>,
        ) -> Result<MediaState, String> {
            Err("Windows media controls are unavailable on this OS.".into())
        }

        fn status_summary(&self) -> String {
            "Unavailable on non-Windows host".into()
        }
    }

    pub struct UnsupportedAudioEngine {
        state: Mutex<PulseState>,
    }

    impl UnsupportedAudioEngine {
        pub fn new(
            _on_features: Arc<dyn Fn(AudioFeatures) + Send + Sync>,
            _on_state: Arc<dyn Fn(PulseState) + Send + Sync>,
        ) -> Self {
            Self {
                state: Mutex::new(PulseState {
                    status: PulseStatus::Unavailable,
                    config: PulseConfig::default(),
                    active_device_name: None,
                    message: Some("WASAPI loopback requires Windows.".into()),
                    devices: Vec::<AudioOutputDevice>::new(),
                }),
            }
        }

        pub fn get_state(&self) -> PulseState {
            self.state.lock().unwrap().clone()
        }

        pub fn refresh_devices(&self) -> PulseState {
            self.get_state()
        }

        pub fn update_config(
            &self,
            _selected_device_id: Option<Option<String>>,
            _sensitivity: Option<f32>,
            _animation_intensity: Option<f32>,
        ) -> PulseState {
            self.get_state()
        }

        pub fn set_enabled(&self, _enabled: bool) -> PulseState {
            self.get_state()
        }

        pub fn shutdown(&self) {}

        pub fn status_summary(&self) -> String {
            "Unavailable on non-Windows host".into()
        }
    }
}
