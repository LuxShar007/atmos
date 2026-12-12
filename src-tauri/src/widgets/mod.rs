use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum WidgetKind {
    NowPlaying,
    AlbumArtwork,
    AmbientClock,
    FocusTimer,
    AudioWaveform,
    SceneSwitcher,
    PersonalQuote,
    LyricsSync,
    Weather,
    CalendarAgenda,
    SystemHud,
    Battery,
    Countdown,
    CustomWidget,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WidgetConfig {
    pub id: String,
    pub kind: WidgetKind,
    pub title: String,
    pub visible: bool,
    pub x: i32,
    pub y: i32,
    pub width: i32,
    pub height: i32,
    pub opacity: f64,
    pub custom_text: Option<String>,
    pub use_theme_accent: bool,
}

pub fn sanitize_widget_config(mut widget: WidgetConfig) -> WidgetConfig {
    widget.x = widget.x.clamp(0, 32_768);
    widget.y = widget.y.clamp(0, 32_768);
    widget.width = widget.width.clamp(120, 640);
    widget.height = widget.height.clamp(72, 480);
    widget.opacity = widget.opacity.clamp(0.25, 1.0);
    if let Some(ref mut text) = widget.custom_text {
        let trimmed: String = text.chars().filter(|c| !c.is_control()).take(180).collect();
        *text = trimmed;
    }
    widget
}

pub fn default_widgets() -> Vec<WidgetConfig> {
    vec![
        WidgetConfig {
            id: "w-now-playing".into(),
            kind: WidgetKind::NowPlaying,
            title: "Now Playing".into(),
            visible: false,
            x: 20,
            y: 20,
            width: 312,
            height: 124,
            opacity: 0.88,
            custom_text: None,
            use_theme_accent: true,
        },
        WidgetConfig {
            id: "w-album-artwork".into(),
            kind: WidgetKind::AlbumArtwork,
            title: "Album Artwork".into(),
            visible: false,
            x: 20,
            y: 158,
            width: 150,
            height: 150,
            opacity: 0.92,
            custom_text: None,
            use_theme_accent: true,
        },
        WidgetConfig {
            id: "w-ambient-clock".into(),
            kind: WidgetKind::AmbientClock,
            title: "Ambient Clock".into(),
            visible: false,
            x: 348,
            y: 20,
            width: 312,
            height: 124,
            opacity: 0.86,
            custom_text: None,
            use_theme_accent: false,
        },
        WidgetConfig {
            id: "w-focus-timer".into(),
            kind: WidgetKind::FocusTimer,
            title: "Focus Timer".into(),
            visible: false,
            x: 184,
            y: 158,
            width: 148,
            height: 150,
            opacity: 0.88,
            custom_text: Some("25".into()),
            use_theme_accent: true,
        },
        WidgetConfig {
            id: "w-audio-waveform".into(),
            kind: WidgetKind::AudioWaveform,
            title: "Audio Waveform".into(),
            visible: false,
            x: 348,
            y: 158,
            width: 312,
            height: 150,
            opacity: 0.88,
            custom_text: None,
            use_theme_accent: true,
        },
        WidgetConfig {
            id: "w-scene-switcher".into(),
            kind: WidgetKind::SceneSwitcher,
            title: "Scene Switcher".into(),
            visible: false,
            x: 20,
            y: 322,
            width: 312,
            height: 112,
            opacity: 0.84,
            custom_text: None,
            use_theme_accent: true,
        },
        WidgetConfig {
            id: "w-personal-quote".into(),
            kind: WidgetKind::PersonalQuote,
            title: "Personal Quote".into(),
            visible: false,
            x: 348,
            y: 322,
            width: 312,
            height: 112,
            opacity: 0.84,
            custom_text: Some("Quiet clarity beats constant noise.".into()),
            use_theme_accent: false,
        },
        WidgetConfig {
            id: "w-lyrics-sync".into(),
            kind: WidgetKind::LyricsSync,
            title: "Synced Lyrics".into(),
            visible: false,
            x: 184,
            y: 322,
            width: 312,
            height: 124,
            opacity: 0.88,
            custom_text: None,
            use_theme_accent: true,
        },
        WidgetConfig {
            id: "w-weather".into(),
            kind: WidgetKind::Weather,
            title: "Weather".into(),
            visible: false,
            x: 684,
            y: 20,
            width: 240,
            height: 124,
            opacity: 0.88,
            custom_text: Some("Navi Mumbai".into()),
            use_theme_accent: true,
        },
        WidgetConfig {
            id: "w-calendar".into(),
            kind: WidgetKind::CalendarAgenda,
            title: "Calendar".into(),
            visible: false,
            x: 684,
            y: 158,
            width: 260,
            height: 240,
            opacity: 0.88,
            custom_text: Some("month".into()),
            use_theme_accent: true,
        },
        WidgetConfig {
            id: "w-system-hud".into(),
            kind: WidgetKind::SystemHud,
            title: "System HUD".into(),
            visible: false,
            x: 20,
            y: 460,
            width: 312,
            height: 124,
            opacity: 0.88,
            custom_text: Some("compact".into()),
            use_theme_accent: true,
        },
        WidgetConfig {
            id: "w-battery".into(),
            kind: WidgetKind::Battery,
            title: "Battery".into(),
            visible: false,
            x: 348,
            y: 460,
            width: 220,
            height: 112,
            opacity: 0.88,
            custom_text: Some("compact".into()),
            use_theme_accent: true,
        },
    ]
}


#[cfg(test)]
mod tests {
    use super::*;

    fn sample_widget() -> WidgetConfig {
        WidgetConfig {
            id: "w-test".into(),
            kind: WidgetKind::NowPlaying,
            title: "Now Playing".into(),
            visible: true,
            x: 20,
            y: 20,
            width: 312,
            height: 124,
            opacity: 0.88,
            custom_text: None,
            use_theme_accent: true,
        }
    }

    #[test]
    fn preserves_positions_on_large_monitors() {
        let sanitized = sanitize_widget_config(WidgetConfig {
            x: 4_000,
            y: 2_400,
            ..sample_widget()
        });

        assert_eq!(sanitized.x, 4_000);
        assert_eq!(sanitized.y, 2_400);
    }

    #[test]
    fn clamps_only_to_safe_coordinate_limits_not_legacy_monitor_dimensions() {
        let sanitized = sanitize_widget_config(WidgetConfig {
            x: 50_000,
            y: -500,
            ..sample_widget()
        });

        assert_eq!(sanitized.x, 32_768);
        assert_eq!(sanitized.y, 0);
    }
}
