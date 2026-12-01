use crate::audio::{AudioFeatures, PulseState};
use crate::media::MediaState;
use crate::state::AppSnapshot;
use serde::Serialize;
use tauri::{AppHandle, Emitter};

pub const EVENT_STATE_UPDATED: &str = "atmos://state-updated";
pub const EVENT_MEDIA_UPDATED: &str = "atmos://media-updated";
pub const EVENT_AUDIO_FEATURES: &str = "atmos://audio-features";
pub const EVENT_PULSE_UPDATED: &str = "atmos://pulse-updated";
pub const EVENT_WINDOW_VISIBILITY: &str = "atmos://window-visibility";
pub const EVENT_LYRICS_UPDATED: &str = "atmos://lyrics-updated";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WindowVisibilityEvent {
    pub window: String,
    pub visible: bool,
    pub minimized: bool,
    pub focused: bool,
}

pub fn emit_snapshot(app: &AppHandle, snapshot: &AppSnapshot) {
    let _ = app.emit(EVENT_STATE_UPDATED, snapshot);
}

pub fn emit_media(app: &AppHandle, media: &MediaState) {
    let _ = app.emit(EVENT_MEDIA_UPDATED, media);
}

pub fn emit_audio_features(app: &AppHandle, features: &AudioFeatures) {
    let _ = app.emit(EVENT_AUDIO_FEATURES, features);
}

pub fn emit_pulse_state(app: &AppHandle, pulse: &PulseState) {
    let _ = app.emit(EVENT_PULSE_UPDATED, pulse);
}

pub fn emit_window_visibility(app: &AppHandle, visibility: &WindowVisibilityEvent) {
    let _ = app.emit(EVENT_WINDOW_VISIBILITY, visibility);
}

pub fn emit_lyrics_updated(app: &AppHandle, track_key: &str) {
    let _ = app.emit(EVENT_LYRICS_UPDATED, track_key);
}
