use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum MediaAvailability {
    Available,
    NoSession,
    Unsupported,
    Error,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum PlaybackStatus {
    Closed,
    Opened,
    Changing,
    Stopped,
    Playing,
    Paused,
    Unknown,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaCapabilities {
    pub can_play: bool,
    pub can_pause: bool,
    pub can_next: bool,
    pub can_previous: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaSessionInfo {
    pub session_id: String,
    pub app_id: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub playback_status: PlaybackStatus,
    pub is_current: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaState {
    pub availability: MediaAvailability,
    pub status_message: Option<String>,
    pub active_session: Option<MediaSessionInfo>,
    pub sessions: Vec<MediaSessionInfo>,
    pub artwork_data_url: Option<String>,
    pub position_secs: Option<f64>,
    pub duration_secs: Option<f64>,
    pub playback_rate: Option<f64>,
    pub capabilities: MediaCapabilities,
}

impl MediaState {
    pub fn no_session(message: impl Into<String>) -> Self {
        Self {
            availability: MediaAvailability::NoSession,
            status_message: Some(message.into()),
            active_session: None,
            sessions: Vec::new(),
            artwork_data_url: None,
            position_secs: None,
            duration_secs: None,
            playback_rate: None,
            capabilities: MediaCapabilities::default(),
        }
    }

    pub fn unsupported(message: impl Into<String>) -> Self {
        Self {
            availability: MediaAvailability::Unsupported,
            status_message: Some(message.into()),
            active_session: None,
            sessions: Vec::new(),
            artwork_data_url: None,
            position_secs: None,
            duration_secs: None,
            playback_rate: None,
            capabilities: MediaCapabilities::default(),
        }
    }

    pub fn error(message: impl Into<String>) -> Self {
        Self {
            availability: MediaAvailability::Error,
            status_message: Some(message.into()),
            active_session: None,
            sessions: Vec::new(),
            artwork_data_url: None,
            position_secs: None,
            duration_secs: None,
            playback_rate: None,
            capabilities: MediaCapabilities::default(),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum MediaCommandAction {
    Play,
    Pause,
    Next,
    Previous,
}

/// Platform-agnostic trait implemented by OS-specific media adapters (e.g., Windows GSMTC).
pub trait MediaAdapter: Send + Sync {
    fn snapshot(&self, preferred_session_id: Option<&str>) -> MediaState;
    fn send_command(
        &self,
        action: MediaCommandAction,
        preferred_session_id: Option<&str>,
    ) -> Result<MediaState, String>;
    fn status_summary(&self) -> String;
}

/// Clamps an OS-reported playback rate to a safe, finite multiplier.
pub fn clamp_playback_rate(rate: Option<f64>) -> f64 {
    match rate {
        Some(r) if r.is_finite() && r > 0.0 => r.clamp(0.25, 4.0),
        _ => 1.0,
    }
}

/// Advances a stale OS timeline snapshot using elapsed time since `LastUpdatedTime`
/// when playback is active, handling intermittent SMTC position reporting and rate scaling.
pub fn interpolate_smtc_position(
    base_secs: f64,
    duration_secs: f64,
    is_playing: bool,
    playback_rate: f64,
    age_secs: f64,
) -> f64 {
    let clamped_base = base_secs.clamp(0.0, duration_secs.max(0.0));
    if !is_playing || !age_secs.is_finite() || age_secs <= 0.0 || age_secs > 1800.0 {
        return clamped_base;
    }
    let rate = clamp_playback_rate(Some(playback_rate));
    (clamped_base + age_secs * rate).clamp(0.0, duration_secs.max(0.0))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn interpolates_playing_timeline_with_rate_and_clamps_to_duration() {
        let pos = interpolate_smtc_position(30.0, 200.0, true, 1.5, 4.0);
        assert!((pos - 36.0).abs() < 1e-6);

        let end = interpolate_smtc_position(195.0, 200.0, true, 2.0, 10.0);
        assert!((end - 200.0).abs() < 1e-6);
    }

    #[test]
    fn does_not_advance_when_paused_or_stale_age() {
        assert!((interpolate_smtc_position(45.0, 180.0, false, 1.0, 8.0) - 45.0).abs() < 1e-6);
        assert!((interpolate_smtc_position(45.0, 180.0, true, 1.0, -2.0) - 45.0).abs() < 1e-6);
        assert!((interpolate_smtc_position(45.0, 180.0, true, 1.0, 3600.0) - 45.0).abs() < 1e-6);
    }
}
