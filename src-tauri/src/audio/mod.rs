pub mod analyzer;

pub use analyzer::{AudioFeatures, SpectrumAnalyzer};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum PulseStatus {
    Disabled,
    Starting,
    Active,
    Unavailable,
    Error,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioOutputDevice {
    pub id: String,
    pub name: String,
    pub is_default: bool,
}

fn default_band_gain() -> f32 {
    1.0
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PulseConfig {
    pub enabled: bool,
    pub selected_device_id: Option<String>,
    pub sensitivity: f32,
    pub animation_intensity: f32,
    #[serde(default = "default_band_gain")]
    pub bass_gain: f32,
    #[serde(default = "default_band_gain")]
    pub mid_gain: f32,
    #[serde(default = "default_band_gain")]
    pub high_gain: f32,
}

impl Default for PulseConfig {
    fn default() -> Self {
        Self {
            enabled: false, // Must remain disabled until explicit user opt-in
            selected_device_id: None,
            sensitivity: 1.0,
            animation_intensity: 0.9,
            bass_gain: 1.0,
            mid_gain: 1.0,
            high_gain: 1.0,
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PulseConfigPatch {
    pub selected_device_id: Option<Option<String>>,
    pub sensitivity: Option<f32>,
    pub animation_intensity: Option<f32>,
    pub bass_gain: Option<f32>,
    pub mid_gain: Option<f32>,
    pub high_gain: Option<f32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PulseState {
    pub status: PulseStatus,
    pub config: PulseConfig,
    pub active_device_name: Option<String>,
    pub message: Option<String>,
    pub devices: Vec<AudioOutputDevice>,
}
