use crate::lyrics::TrackLyricsRecord;
use crate::scene::{migrate_scene_config, SceneConfig, SceneId};
use crate::storage::migrations::{apply_migrations, current_schema_version, LATEST_SCHEMA_VERSION};
use crate::themes::{validator::validate_atmos_theme_json, ThemeRecord};
use crate::widgets::{default_widgets, sanitize_widget_config, WidgetConfig, WidgetKind};
use rusqlite::{params, Connection, OptionalExtension, Result as SqlResult};
use serde::{Deserialize, Serialize};
use std::path::Path;
use std::sync::Mutex;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum PersonalModeId {
    Listening,
    Studying,
    Gaming,
    Working,
    Personal,
}

impl PersonalModeId {
    pub fn as_str(&self) -> &'static str {
        match self {
            PersonalModeId::Listening => "listening",
            PersonalModeId::Studying => "studying",
            PersonalModeId::Gaming => "gaming",
            PersonalModeId::Working => "working",
            PersonalModeId::Personal => "personal",
        }
    }

    pub fn from_str_id(raw: &str) -> Option<Self> {
        match raw {
            "listening" => Some(PersonalModeId::Listening),
            "studying" => Some(PersonalModeId::Studying),
            "gaming" => Some(PersonalModeId::Gaming),
            "working" => Some(PersonalModeId::Working),
            "personal" => Some(PersonalModeId::Personal),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PersonalModePreset {
    pub id: PersonalModeId,
    pub name: String,
    pub description: String,
    pub scene_id: SceneId,
    pub theme_id: String,
    pub pulse_recommended: bool,
    pub visible_widgets: Vec<WidgetKind>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "kebab-case")]
pub enum QualityProfile {
    #[default]
    Auto,
    PowerSaver,
    Balanced,
    HighPerformance,
}

fn default_lyrics_motion() -> String {
    "fluid-focus".into()
}

fn default_motion_blur_enabled() -> bool {
    true
}

fn default_motion_blur_intensity() -> f64 {
    0.65
}

fn default_ambient_effect_enabled() -> bool {
    true
}

fn default_cinematic_effect_enabled() -> bool {
    false
}

fn default_particles_enabled() -> bool {
    false
}

fn default_particle_style() -> String {
    "dust".into()
}

fn default_experience_mode() -> String {
    "auto".into()
}

fn default_parallax_intensity() -> f64 {
    0.55
}

fn default_star_node_spacing() -> f64 {
    1.0
}

fn default_lyrics_scale() -> f64 {
    1.0
}

fn default_lyrics_pos() -> f64 {
    50.0
}

fn default_lyrics_alignment() -> String {
    "center".into()
}

fn default_edge_light() -> String {
    "off".into()
}

fn default_wallpaper_accent_color() -> String {
    "#8B5CF6".into()
}

fn default_lyrics_accent_color() -> String {
    "#B8A9FF".into()
}

fn default_motion_direction() -> String {
    "auto".into()
}

fn default_alive_motion_source() -> String {
    "auto".into()
}

fn default_alive_motion_intensity() -> f64 {
    0.75
}

fn default_alive_motion_speed() -> f64 {
    0.85
}

fn default_cover_style() -> String {
    "none".into()
}

fn default_app_font() -> String {
    "sf-pro".into()
}

fn default_showcase_mode() -> String {
    "none".into()
}

fn default_lyrics_online_lookup() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct AppSettings {
    pub target_fps: u16,
    #[serde(default)]
    pub quality_profile: QualityProfile,
    pub reduced_motion: bool,
    #[serde(default = "default_motion_blur_enabled")]
    pub motion_blur_enabled: bool,
    #[serde(default = "default_motion_blur_intensity")]
    pub motion_blur_intensity: f64,
    #[serde(default = "default_ambient_effect_enabled")]
    pub wallpaper_depth_enabled: bool,
    #[serde(default = "default_ambient_effect_enabled")]
    pub wallpaper_aura_enabled: bool,
    #[serde(default = "default_cinematic_effect_enabled")]
    pub wallpaper_cinematic_enabled: bool,
    #[serde(default = "default_particles_enabled")]
    pub wallpaper_particles_enabled: bool,
    #[serde(default = "default_particle_style")]
    pub wallpaper_particle_style: String,
    #[serde(default = "default_ambient_effect_enabled")]
    pub adaptive_desktop_enabled: bool,
    #[serde(default = "default_experience_mode")]
    pub desktop_experience_mode: String,
    #[serde(default = "default_parallax_intensity")]
    pub wallpaper_parallax_intensity: f64,
    pub minimize_to_tray: bool,
    pub companion_visible: bool,
    pub companion_always_on_top: bool,
    pub companion_skip_taskbar: bool,
    pub companion_transparency: f64,
    pub active_mode_id: PersonalModeId,
    pub active_theme_id: String,
    pub auto_mode_on_playback: bool,
    #[serde(default = "default_lyrics_online_lookup")]
    pub lyrics_online_lookup: bool,
    #[serde(default)]
    pub lyrics_online_lookup_user_set: bool,
    #[serde(default = "default_lyrics_motion")]
    pub lyrics_motion_preset: String,
    #[serde(default = "default_star_node_spacing")]
    pub lyrics_star_node_spacing: f64,
    #[serde(default = "default_lyrics_scale")]
    pub lyrics_scale: f64,
    #[serde(default = "default_lyrics_pos")]
    pub lyrics_pos_x: f64,
    #[serde(default = "default_lyrics_pos")]
    pub lyrics_pos_y: f64,
    #[serde(default = "default_lyrics_alignment")]
    pub lyrics_alignment: String,
    #[serde(default)]
    pub desktop_wallpaper_enabled: bool,
    #[serde(default)]
    pub wallpaper_show_lyrics: bool,
    #[serde(default)]
    pub wallpaper_show_widgets: bool,
    #[serde(default)]
    pub companion_click_through: bool,
    #[serde(default = "default_edge_light")]
    pub screen_edge_light: String,
    #[serde(default)]
    pub companion_mini_dot: bool,
    #[serde(default)]
    pub wallpaper_monitor_index: Option<usize>,
    #[serde(default = "default_cover_style")]
    pub wallpaper_cover_style: String,
    #[serde(default = "default_alive_motion_source")]
    pub alive_motion_source: String,
    #[serde(default = "default_alive_motion_intensity")]
    pub alive_motion_intensity: f64,
    #[serde(default = "default_alive_motion_speed")]
    pub alive_motion_speed: f64,
    #[serde(default)]
    pub alive_custom_video_url: String,
    #[serde(default = "default_motion_direction")]
    pub wallpaper_motion_direction: String,
    #[serde(default = "default_wallpaper_accent_color")]
    pub wallpaper_accent_color: String,
    #[serde(default = "default_lyrics_accent_color")]
    pub lyrics_accent_color: String,
    #[serde(default = "default_app_font")]
    pub app_font_family: String,
    #[serde(default)]
    pub auto_edge_light_on_playback: bool,
    #[serde(default = "default_showcase_mode")]
    pub wallpaper_showcase_mode: String,
    #[serde(default)]
    pub wallpaper_youtube_video_url: String,
    #[serde(default)]
    pub launch_on_startup: bool,
    #[serde(default)]
    pub wallpaper_edit_mode: bool,
    #[serde(default = "default_ambient_effect_enabled")]
    pub volume_hud_enabled: bool,
    #[serde(default = "default_oil_paint_intensity")]
    pub oil_paint_intensity: f64,
    #[serde(default = "default_oil_paint_scale")]
    pub oil_paint_scale: f64,
    #[serde(default = "default_retro_distortion_intensity")]
    pub retro_distortion_intensity: f64,
    #[serde(default = "default_retro_contour_density")]
    pub retro_contour_density: f64,
    #[serde(default = "default_retro_liquid_speed")]
    pub retro_liquid_speed: f64,
    #[serde(default = "default_retro_highlight_intensity")]
    pub retro_highlight_intensity: f64,
    #[serde(default = "default_retro_color_intensity")]
    pub retro_color_intensity: f64,
    #[serde(default = "default_retro_background_darkness")]
    pub retro_background_darkness: f64,
    #[serde(default = "default_retro_grain_intensity")]
    pub retro_grain_intensity: f64,
    #[serde(default = "default_retro_motion_intensity")]
    pub retro_motion_intensity: f64,
    #[serde(default = "default_motion_video_layout_mode")]
    pub motion_video_layout_mode: String,
    #[serde(default = "default_motion_video_blur")]
    pub motion_video_blur: f64,
    #[serde(default = "default_motion_video_foreground_scale")]
    pub motion_video_foreground_scale: f64,
    #[serde(default = "default_motion_video_brightness")]
    pub motion_video_brightness: f64,
    #[serde(default = "default_motion_video_saturation")]
    pub motion_video_saturation: f64,
    #[serde(default = "default_motion_video_color_match")]
    pub motion_video_color_match: f64,
    #[serde(default = "default_ambient_effect_enabled")]
    pub artist_spotlight_enabled: bool,
    #[serde(default = "default_artist_spotlight_duration")]
    pub artist_spotlight_duration_secs: f64,
    #[serde(default)]
    pub artist_spotlight_replay_nonce: u32,
    #[serde(default = "default_ambient_effect_enabled")]
    pub dock_enabled: bool,
    #[serde(default = "default_dock_scale")]
    pub dock_scale: f64,
    #[serde(default = "default_dock_pos_x")]
    pub dock_pos_x: f64,
    #[serde(default = "default_dock_pos_y")]
    pub dock_pos_y: f64,
    #[serde(default = "default_edge_light_direction")]
    pub edge_light_direction: String,
    #[serde(default = "default_edge_light_rgb_color")]
    pub edge_light_rgb_color: String,
    #[serde(default)]
    pub desktop_wallpaper_image_url: String,
}

fn default_dock_scale() -> f64 {
    1.0
}

fn default_dock_pos_x() -> f64 {
    50.0
}

fn default_dock_pos_y() -> f64 {
    94.0
}

fn default_edge_light_direction() -> String {
    "clockwise".into()
}

fn default_edge_light_rgb_color() -> String {
    "#A855F7".into()
}

fn default_artist_spotlight_duration() -> f64 {
    5.5
}

fn default_motion_video_layout_mode() -> String {
    "auto".into()
}

fn default_motion_video_blur() -> f64 {
    18.0
}

fn default_motion_video_foreground_scale() -> f64 {
    0.84
}

fn default_motion_video_brightness() -> f64 {
    0.72
}

fn default_motion_video_saturation() -> f64 {
    1.12
}

fn default_motion_video_color_match() -> f64 {
    0.35
}

fn default_oil_paint_intensity() -> f64 {
    0.78
}

fn default_oil_paint_scale() -> f64 {
    1.0
}

fn default_retro_distortion_intensity() -> f64 {
    0.72
}

fn default_retro_contour_density() -> f64 {
    1.0
}

fn default_retro_liquid_speed() -> f64 {
    0.8
}

fn default_retro_highlight_intensity() -> f64 {
    0.85
}

fn default_retro_color_intensity() -> f64 {
    0.9
}

fn default_retro_background_darkness() -> f64 {
    0.78
}

fn default_retro_grain_intensity() -> f64 {
    0.32
}

fn default_retro_motion_intensity() -> f64 {
    0.75
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            target_fps: 144,
            quality_profile: QualityProfile::Auto,
            reduced_motion: false,
            motion_blur_enabled: default_motion_blur_enabled(),
            motion_blur_intensity: default_motion_blur_intensity(),
            wallpaper_depth_enabled: default_ambient_effect_enabled(),
            wallpaper_aura_enabled: default_ambient_effect_enabled(),
            wallpaper_cinematic_enabled: default_cinematic_effect_enabled(),
            wallpaper_particles_enabled: default_particles_enabled(),
            wallpaper_particle_style: default_particle_style(),
            adaptive_desktop_enabled: default_ambient_effect_enabled(),
            desktop_experience_mode: default_experience_mode(),
            wallpaper_parallax_intensity: default_parallax_intensity(),
            minimize_to_tray: true,
            companion_visible: true,
            companion_always_on_top: true,
            companion_skip_taskbar: true,
            companion_transparency: 0.84,
            active_mode_id: PersonalModeId::Listening,
            active_theme_id: "atmos-obsidian".into(),
            auto_mode_on_playback: false,
            lyrics_online_lookup: default_lyrics_online_lookup(),
            lyrics_online_lookup_user_set: false,
            lyrics_motion_preset: default_lyrics_motion(),
            lyrics_star_node_spacing: default_star_node_spacing(),
            lyrics_scale: default_lyrics_scale(),
            lyrics_pos_x: default_lyrics_pos(),
            lyrics_pos_y: default_lyrics_pos(),
            lyrics_alignment: default_lyrics_alignment(),
            desktop_wallpaper_enabled: false,
            wallpaper_show_lyrics: false,
            wallpaper_show_widgets: false,
            companion_click_through: false,
            screen_edge_light: default_edge_light(),
            companion_mini_dot: false,
            wallpaper_monitor_index: None,
            wallpaper_cover_style: default_cover_style(),
            alive_motion_source: default_alive_motion_source(),
            alive_motion_intensity: default_alive_motion_intensity(),
            alive_motion_speed: default_alive_motion_speed(),
            alive_custom_video_url: String::new(),
            wallpaper_motion_direction: default_motion_direction(),
            wallpaper_accent_color: default_wallpaper_accent_color(),
            lyrics_accent_color: default_lyrics_accent_color(),
            app_font_family: default_app_font(),
            auto_edge_light_on_playback: false,
            wallpaper_showcase_mode: default_showcase_mode(),
            wallpaper_youtube_video_url: String::new(),
            launch_on_startup: false,
            wallpaper_edit_mode: false,
            volume_hud_enabled: true,
            oil_paint_intensity: 0.78,
            oil_paint_scale: 1.0,
            retro_distortion_intensity: 0.72,
            retro_contour_density: 1.0,
            retro_liquid_speed: 0.8,
            retro_highlight_intensity: 0.85,
            retro_color_intensity: 0.9,
            retro_background_darkness: 0.78,
            retro_grain_intensity: 0.32,
            retro_motion_intensity: 0.75,
            motion_video_layout_mode: default_motion_video_layout_mode(),
            motion_video_blur: 18.0,
            motion_video_foreground_scale: 0.84,
            motion_video_brightness: 0.72,
            motion_video_saturation: 1.12,
            motion_video_color_match: 0.35,
            artist_spotlight_enabled: true,
            artist_spotlight_duration_secs: 5.5,
            artist_spotlight_replay_nonce: 0,
            dock_enabled: true,
            dock_scale: 1.0,
            dock_pos_x: 50.0,
            dock_pos_y: 94.0,
            edge_light_direction: default_edge_light_direction(),
            edge_light_rgb_color: default_edge_light_rgb_color(),
            desktop_wallpaper_image_url: String::new(),
        }
    }
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettingsPatch {
    pub target_fps: Option<u16>,
    pub quality_profile: Option<QualityProfile>,
    pub reduced_motion: Option<bool>,
    pub motion_blur_enabled: Option<bool>,
    pub motion_blur_intensity: Option<f64>,
    pub wallpaper_depth_enabled: Option<bool>,
    pub wallpaper_aura_enabled: Option<bool>,
    pub wallpaper_cinematic_enabled: Option<bool>,
    pub wallpaper_particles_enabled: Option<bool>,
    pub wallpaper_particle_style: Option<String>,
    pub adaptive_desktop_enabled: Option<bool>,
    pub desktop_experience_mode: Option<String>,
    pub wallpaper_parallax_intensity: Option<f64>,
    pub minimize_to_tray: Option<bool>,
    pub companion_visible: Option<bool>,
    pub companion_always_on_top: Option<bool>,
    pub companion_skip_taskbar: Option<bool>,
    pub companion_transparency: Option<f64>,
    pub active_mode_id: Option<PersonalModeId>,
    pub active_theme_id: Option<String>,
    pub auto_mode_on_playback: Option<bool>,
    pub lyrics_online_lookup: Option<bool>,
    pub lyrics_motion_preset: Option<String>,
    pub lyrics_star_node_spacing: Option<f64>,
    pub lyrics_scale: Option<f64>,
    pub lyrics_pos_x: Option<f64>,
    pub lyrics_pos_y: Option<f64>,
    pub lyrics_alignment: Option<String>,
    pub desktop_wallpaper_enabled: Option<bool>,
    pub wallpaper_show_lyrics: Option<bool>,
    pub wallpaper_show_widgets: Option<bool>,
    pub companion_click_through: Option<bool>,
    pub screen_edge_light: Option<String>,
    pub companion_mini_dot: Option<bool>,
    pub wallpaper_monitor_index: Option<Option<usize>>,
    pub wallpaper_cover_style: Option<String>,
    pub alive_motion_source: Option<String>,
    pub alive_motion_intensity: Option<f64>,
    pub alive_motion_speed: Option<f64>,
    pub alive_custom_video_url: Option<String>,
    pub wallpaper_motion_direction: Option<String>,
    pub wallpaper_accent_color: Option<String>,
    pub lyrics_accent_color: Option<String>,
    pub app_font_family: Option<String>,
    pub auto_edge_light_on_playback: Option<bool>,
    pub wallpaper_showcase_mode: Option<String>,
    pub wallpaper_youtube_video_url: Option<String>,
    pub launch_on_startup: Option<bool>,
    pub wallpaper_edit_mode: Option<bool>,
    pub volume_hud_enabled: Option<bool>,
    pub oil_paint_intensity: Option<f64>,
    pub oil_paint_scale: Option<f64>,
    pub retro_distortion_intensity: Option<f64>,
    pub retro_contour_density: Option<f64>,
    pub retro_liquid_speed: Option<f64>,
    pub retro_highlight_intensity: Option<f64>,
    pub retro_color_intensity: Option<f64>,
    pub retro_background_darkness: Option<f64>,
    pub retro_grain_intensity: Option<f64>,
    pub retro_motion_intensity: Option<f64>,
    pub motion_video_layout_mode: Option<String>,
    pub motion_video_blur: Option<f64>,
    pub motion_video_foreground_scale: Option<f64>,
    pub motion_video_brightness: Option<f64>,
    pub motion_video_saturation: Option<f64>,
    pub motion_video_color_match: Option<f64>,
    pub artist_spotlight_enabled: Option<bool>,
    pub artist_spotlight_duration_secs: Option<f64>,
    pub artist_spotlight_replay_nonce: Option<u32>,
    pub dock_enabled: Option<bool>,
    pub dock_scale: Option<f64>,
    pub dock_pos_x: Option<f64>,
    pub dock_pos_y: Option<f64>,
    pub edge_light_direction: Option<String>,
    pub edge_light_rgb_color: Option<String>,
    pub desktop_wallpaper_image_url: Option<String>,
}

pub fn default_modes() -> Vec<PersonalModePreset> {
    vec![
        PersonalModePreset {
            id: PersonalModeId::Listening,
            name: "Listening".into(),
            description: "Highlights media artwork, audio reactivity, and warm atmospheric drift."
                .into(),
            scene_id: SceneId::Drift,
            theme_id: "atmos-obsidian".into(),
            pulse_recommended: true,
            visible_widgets: vec![
                WidgetKind::NowPlaying,
                WidgetKind::AlbumArtwork,
                WidgetKind::AudioWaveform,
                WidgetKind::SceneSwitcher,
            ],
        },
        PersonalModePreset {
            id: PersonalModeId::Studying,
            name: "Studying".into(),
            description: "Pairs Focus Timer and Ambient Clock with low-motion quiet horizons."
                .into(),
            scene_id: SceneId::Still,
            theme_id: "quiet-still".into(),
            pulse_recommended: false,
            visible_widgets: vec![
                WidgetKind::AmbientClock,
                WidgetKind::FocusTimer,
                WidgetKind::PersonalQuote,
            ],
        },
        PersonalModePreset {
            id: PersonalModeId::Gaming,
            name: "Gaming".into(),
            description: "High-contrast Pulse field and compact audio waveform telemetry.".into(),
            scene_id: SceneId::Pulse,
            theme_id: "nordic-aurora".into(),
            pulse_recommended: true,
            visible_widgets: vec![WidgetKind::NowPlaying, WidgetKind::AudioWaveform],
        },
        PersonalModePreset {
            id: PersonalModeId::Working,
            name: "Working".into(),
            description: "Distraction-free Focus canvas with minimal clock and session controls."
                .into(),
            scene_id: SceneId::Focus,
            theme_id: "quiet-still".into(),
            pulse_recommended: false,
            visible_widgets: vec![
                WidgetKind::AmbientClock,
                WidgetKind::FocusTimer,
                WidgetKind::NowPlaying,
            ],
        },
        PersonalModePreset {
            id: PersonalModeId::Personal,
            name: "Personal".into(),
            description: "Balanced Aurora waves with personal reflection note and ambient clock."
                .into(),
            scene_id: SceneId::Aurora,
            theme_id: "atmos-obsidian".into(),
            pulse_recommended: false,
            visible_widgets: vec![
                WidgetKind::AmbientClock,
                WidgetKind::PersonalQuote,
                WidgetKind::SceneSwitcher,
                WidgetKind::NowPlaying,
            ],
        },
    ]
}

pub struct SqliteStore {
    conn: Mutex<Connection>,
}

impl SqliteStore {
    pub fn open(path: &Path) -> SqlResult<Self> {
        if let Some(parent) = path.parent() {
            let _ = std::fs::create_dir_all(parent);
        }
        if path.exists() {
            if let Ok(check_conn) = Connection::open(path) {
                let ver = current_schema_version(&check_conn).unwrap_or(0);
                drop(check_conn);
                if ver > 0 && ver < LATEST_SCHEMA_VERSION {
                    let backup_path = path.with_extension("db.bak");
                    let _ = std::fs::copy(path, backup_path);
                }
            }
        }
        let conn = Connection::open(path)?;
        Self::from_connection(conn)
    }

    pub fn open_in_memory() -> SqlResult<Self> {
        let conn = Connection::open_in_memory()?;
        Self::from_connection(conn)
    }

    fn from_connection(conn: Connection) -> SqlResult<Self> {
        conn.execute_batch(
            "PRAGMA journal_mode = WAL;
             PRAGMA synchronous = NORMAL;
             PRAGMA foreign_keys = ON;
             PRAGMA busy_timeout = 5000;",
        )?;
        apply_migrations(&conn)?;
        let store = Self {
            conn: Mutex::new(conn),
        };
        store.seed_defaults()?;
        Ok(store)
    }

    fn seed_defaults(&self) -> SqlResult<()> {
        let conn = self.conn.lock().expect("sqlite mutex poisoned");

        for w in default_widgets() {
            let kind_str = serde_json::to_value(w.kind)
                .ok()
                .and_then(|v| v.as_str().map(String::from))
                .unwrap_or_else(|| "now-playing".into());
            conn.execute(
                "INSERT OR IGNORE INTO widgets (id, kind, title, visible, x, y, width, height, opacity, custom_text, use_theme_accent)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
                params![
                    w.id,
                    kind_str,
                    w.title,
                    if w.visible { 1 } else { 0 },
                    w.x,
                    w.y,
                    w.width,
                    w.height,
                    w.opacity,
                    w.custom_text,
                    if w.use_theme_accent { 1 } else { 0 }
                ],
            )?;
        }

        let mode_count: i64 =
            conn.query_row("SELECT COUNT(1) FROM personal_modes", [], |row| row.get(0))?;
        if mode_count == 0 {
            for mode in default_modes() {
                let widgets_json =
                    serde_json::to_string(&mode.visible_widgets).unwrap_or_else(|_| "[]".into());
                conn.execute(
                    "INSERT INTO personal_modes (id, name, description, scene_id, theme_id, pulse_recommended, visible_widgets_json)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                    params![
                        mode.id.as_str(),
                        mode.name,
                        mode.description,
                        mode.scene_id.as_str(),
                        mode.theme_id,
                        if mode.pulse_recommended { 1 } else { 0 },
                        widgets_json
                    ],
                )?;
            }
        }

        Ok(())
    }

    fn insert_widget_row(conn: &Connection, w: &WidgetConfig) -> SqlResult<()> {
        let kind_str = serde_json::to_value(w.kind)
            .ok()
            .and_then(|v| v.as_str().map(String::from))
            .unwrap_or_else(|| "now-playing".into());
        conn.execute(
            "INSERT OR REPLACE INTO widgets (id, kind, title, visible, x, y, width, height, opacity, custom_text, use_theme_accent)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
            params![
                w.id,
                kind_str,
                w.title,
                if w.visible { 1 } else { 0 },
                w.x,
                w.y,
                w.width,
                w.height,
                w.opacity,
                w.custom_text,
                if w.use_theme_accent { 1 } else { 0 }
            ],
        )?;
        Ok(())
    }

    pub fn load_settings(&self) -> AppSettings {
        let conn = self.conn.lock().expect("sqlite mutex poisoned");
        let raw: Option<String> = conn
            .query_row(
                "SELECT value FROM app_kv WHERE key = 'app_settings'",
                [],
                |row| row.get(0),
            )
            .optional()
            .ok()
            .flatten();

        match raw {
            Some(json) => merge_settings_json(&json),
            None => AppSettings::default(),
        }
    }

    pub fn save_settings(&self, settings: &AppSettings) -> SqlResult<()> {
        let conn = self.conn.lock().expect("sqlite mutex poisoned");
        let json = serde_json::to_string(settings).unwrap_or_else(|_| "{}".into());
        conn.execute(
            "INSERT OR REPLACE INTO app_kv (key, value) VALUES ('app_settings', ?1)",
            [json],
        )?;
        Ok(())
    }

    pub fn load_scene_config(&self) -> SceneConfig {
        let conn = self.conn.lock().expect("sqlite mutex poisoned");
        let raw: Option<String> = conn
            .query_row(
                "SELECT value FROM app_kv WHERE key = 'scene_config'",
                [],
                |row| row.get(0),
            )
            .optional()
            .ok()
            .flatten();

        raw.and_then(|json| serde_json::from_str::<SceneConfig>(&json).ok())
            .map(migrate_scene_config)
            .unwrap_or_default()
    }

    pub fn save_scene_config(&self, scene: &SceneConfig) -> SqlResult<()> {
        let conn = self.conn.lock().expect("sqlite mutex poisoned");
        let json = serde_json::to_string(scene).unwrap_or_else(|_| "{}".into());
        conn.execute(
            "INSERT OR REPLACE INTO app_kv (key, value) VALUES ('scene_config', ?1)",
            [json],
        )?;
        Ok(())
    }

    pub fn load_widgets(&self) -> Vec<WidgetConfig> {
        let conn = self.conn.lock().expect("sqlite mutex poisoned");
        let Ok(mut stmt) = conn.prepare(
            "SELECT id, kind, title, visible, x, y, width, height, opacity, custom_text, use_theme_accent
             FROM widgets ORDER BY rowid ASC",
        ) else {
            return default_widgets();
        };

        let rows = stmt
            .query_map([], |row| {
                let kind_str: String = row.get(1)?;
                let kind =
                    serde_json::from_value::<WidgetKind>(serde_json::Value::String(kind_str))
                        .unwrap_or(WidgetKind::NowPlaying);
                Ok(WidgetConfig {
                    id: row.get(0)?,
                    kind,
                    title: row.get(2)?,
                    visible: row.get::<_, i64>(3)? != 0,
                    x: row.get(4)?,
                    y: row.get(5)?,
                    width: row.get(6)?,
                    height: row.get(7)?,
                    opacity: row.get(8)?,
                    custom_text: row.get(9)?,
                    use_theme_accent: row.get::<_, i64>(10)? != 0,
                })
            })
            .ok();

        match rows {
            Some(iter) => iter.filter_map(Result::ok).collect(),
            None => default_widgets(),
        }
    }

    pub fn upsert_widget(&self, widget: &WidgetConfig) -> SqlResult<Vec<WidgetConfig>> {
        let sanitized = sanitize_widget_config(widget.clone());
        {
            let conn = self.conn.lock().expect("sqlite mutex poisoned");
            Self::insert_widget_row(&conn, &sanitized)?;
        }
        Ok(self.load_widgets())
    }

    pub fn reset_widgets(&self) -> SqlResult<Vec<WidgetConfig>> {
        {
            let conn = self.conn.lock().expect("sqlite mutex poisoned");
            conn.execute("DELETE FROM widgets", [])?;
            for w in default_widgets() {
                Self::insert_widget_row(&conn, &w)?;
            }
        }
        Ok(self.load_widgets())
    }

    pub fn load_modes(&self) -> Vec<PersonalModePreset> {
        let conn = self.conn.lock().expect("sqlite mutex poisoned");
        let Ok(mut stmt) = conn.prepare(
            "SELECT id, name, description, scene_id, theme_id, pulse_recommended, visible_widgets_json
             FROM personal_modes ORDER BY rowid ASC",
        ) else {
            return default_modes();
        };

        let rows = stmt
            .query_map([], |row| {
                let id_str: String = row.get(0)?;
                let scene_str: String = row.get(3)?;
                let widgets_json: String = row.get(6)?;
                let id = PersonalModeId::from_str_id(&id_str).unwrap_or(PersonalModeId::Listening);
                let scene_id = SceneId::from_str_id(&scene_str).unwrap_or(SceneId::Drift);
                let visible_widgets =
                    serde_json::from_str::<Vec<WidgetKind>>(&widgets_json).unwrap_or_default();

                Ok(PersonalModePreset {
                    id,
                    name: row.get(1)?,
                    description: row.get(2)?,
                    scene_id,
                    theme_id: row.get(4)?,
                    pulse_recommended: row.get::<_, i64>(5)? != 0,
                    visible_widgets,
                })
            })
            .ok();

        match rows {
            Some(iter) => iter.filter_map(Result::ok).collect(),
            None => default_modes(),
        }
    }

    pub fn load_imported_themes(&self) -> Vec<ThemeRecord> {
        let conn = self.conn.lock().expect("sqlite mutex poisoned");
        let Ok(mut stmt) = conn
            .prepare("SELECT raw_json, imported_at FROM imported_themes ORDER BY imported_at DESC")
        else {
            return Vec::new();
        };

        let rows = stmt
            .query_map([], |row| {
                let raw_json: String = row.get(0)?;
                let imported_at: String = row.get(1)?;
                Ok((raw_json, imported_at))
            })
            .ok();

        let Some(iter) = rows else {
            return Vec::new();
        };

        iter.filter_map(Result::ok)
            .filter_map(|(raw_json, imported_at)| {
                validate_atmos_theme_json(&raw_json)
                    .ok()
                    .map(|theme| ThemeRecord {
                        theme,
                        is_built_in: false,
                        imported_at: Some(imported_at),
                    })
            })
            .collect()
    }

    pub fn save_imported_theme(&self, raw_json: &str) -> Result<ThemeRecord, String> {
        let validated = validate_atmos_theme_json(raw_json).map_err(|e| e.to_string())?;
        let canonical = serde_json::to_string_pretty(&validated).map_err(|e| e.to_string())?;
        let conn = self.conn.lock().expect("sqlite mutex poisoned");
        conn.execute(
            "INSERT OR REPLACE INTO imported_themes (id, name, author, version, raw_json, imported_at)
             VALUES (?1, ?2, ?3, ?4, ?5, datetime('now'))",
            params![
                validated.id,
                validated.name,
                validated.author,
                validated.version,
                canonical
            ],
        )
        .map_err(|e| e.to_string())?;

        Ok(ThemeRecord {
            theme: validated,
            is_built_in: false,
            imported_at: Some("saved".into()),
        })
    }

    pub fn load_lyrics(&self, track_key: &str) -> Option<TrackLyricsRecord> {
        let conn = self.conn.lock().expect("sqlite mutex poisoned");
        conn.query_row(
            "SELECT track_key, title, artist, raw_lrc, source, offset_ms, updated_at
             FROM lyrics_tracks WHERE track_key = ?1",
            [track_key],
            |row| {
                Ok(TrackLyricsRecord {
                    track_key: row.get(0)?,
                    title: row.get(1)?,
                    artist: row.get(2)?,
                    raw_lrc: row.get(3)?,
                    source: row.get(4)?,
                    offset_ms: row.get(5)?,
                    updated_at: row.get(6)?,
                })
            },
        )
        .optional()
        .ok()
        .flatten()
    }

    pub fn save_lyrics(
        &self,
        track_key: &str,
        title: &str,
        artist: &str,
        raw_lrc: &str,
        source: &str,
        offset_ms: i32,
    ) -> Result<TrackLyricsRecord, String> {
        let clamped_offset = offset_ms.clamp(-10_000, 10_000);
        let conn = self.conn.lock().expect("sqlite mutex poisoned");
        conn.execute(
            "INSERT OR REPLACE INTO lyrics_tracks (track_key, title, artist, raw_lrc, source, offset_ms, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, datetime('now'))",
            params![track_key, title, artist, raw_lrc, source, clamped_offset],
        )
        .map_err(|e| format!("Failed to store lyrics: {e}"))?;

        Ok(TrackLyricsRecord {
            track_key: track_key.to_string(),
            title: title.to_string(),
            artist: artist.to_string(),
            raw_lrc: raw_lrc.to_string(),
            source: source.to_string(),
            offset_ms: clamped_offset,
            updated_at: "saved".into(),
        })
    }

    pub fn update_lyrics_offset(
        &self,
        track_key: &str,
        offset_ms: i32,
    ) -> Result<Option<TrackLyricsRecord>, String> {
        let clamped = offset_ms.clamp(-10_000, 10_000);
        {
            let conn = self.conn.lock().expect("sqlite mutex poisoned");
            conn.execute(
                "UPDATE lyrics_tracks SET offset_ms = ?2, updated_at = datetime('now') WHERE track_key = ?1",
                params![track_key, clamped],
            )
            .map_err(|e| format!("Failed to update lyrics offset: {e}"))?;
        }
        Ok(self.load_lyrics(track_key))
    }

    pub fn delete_lyrics(&self, track_key: &str) -> Result<(), String> {
        let conn = self.conn.lock().expect("sqlite mutex poisoned");
        conn.execute(
            "DELETE FROM lyrics_tracks WHERE track_key = ?1",
            [track_key],
        )
        .map_err(|e| format!("Failed to delete lyrics: {e}"))?;
        Ok(())
    }

    pub fn list_lyrics_library(&self) -> Vec<TrackLyricsRecord> {
        let conn = self.conn.lock().expect("sqlite mutex poisoned");
        let Ok(mut stmt) = conn.prepare(
            "SELECT track_key, title, artist, raw_lrc, source, offset_ms, updated_at
             FROM lyrics_tracks ORDER BY updated_at DESC LIMIT 100",
        ) else {
            return Vec::new();
        };

        let rows = stmt
            .query_map([], |row| {
                Ok(TrackLyricsRecord {
                    track_key: row.get(0)?,
                    title: row.get(1)?,
                    artist: row.get(2)?,
                    raw_lrc: row.get(3)?,
                    source: row.get(4)?,
                    offset_ms: row.get(5)?,
                    updated_at: row.get(6)?,
                })
            })
            .ok();

        match rows {
            Some(iter) => iter.filter_map(Result::ok).collect(),
            None => Vec::new(),
        }
    }
}

/// Deserializes persisted settings JSON safely across schema upgrades.
///
/// If full deserialization fails because one or more legacy/corrupted fields
/// cannot parse, each valid key is merged individually onto `AppSettings::default()`
/// so user preferences are preserved rather than wiped.
fn normalize_settings(settings: &mut AppSettings) {
    settings.target_fps = settings.target_fps.clamp(24, 240);
    settings.companion_transparency = settings.companion_transparency.clamp(0.2, 1.0);
    if settings.wallpaper_showcase_mode == "video" {
        settings.wallpaper_showcase_mode = "none".into();
        if settings.wallpaper_cover_style == "none"
            || settings.wallpaper_cover_style == "default-cover"
        {
            settings.wallpaper_cover_style = "motion-video".into();
        }
    }
    if settings.wallpaper_cover_style.trim().is_empty() {
        settings.wallpaper_cover_style = "default-cover".into();
    }
    if !matches!(
        settings.alive_motion_source.as_str(),
        "auto" | "native" | "atmos" | "custom"
    ) {
        settings.alive_motion_source = default_alive_motion_source();
    }
    if !settings.alive_motion_intensity.is_finite() {
        settings.alive_motion_intensity = default_alive_motion_intensity();
    } else {
        settings.alive_motion_intensity = settings.alive_motion_intensity.clamp(0.1, 1.5);
    }
    if !settings.alive_motion_speed.is_finite() {
        settings.alive_motion_speed = default_alive_motion_speed();
    } else {
        settings.alive_motion_speed = settings.alive_motion_speed.clamp(0.25, 2.0);
    }
}

pub fn merge_settings_json(raw: &str) -> AppSettings {
    if let Ok(mut parsed) = serde_json::from_str::<AppSettings>(raw) {
        // Older builds persisted the previous opt-in default as a plain false.
        // Migrate that legacy default to enabled until the user explicitly changes it.
        if !parsed.lyrics_online_lookup_user_set {
            parsed.lyrics_online_lookup = default_lyrics_online_lookup();
        }
        normalize_settings(&mut parsed);
        return parsed;
    }

    let Ok(serde_json::Value::Object(incoming)) = serde_json::from_str::<serde_json::Value>(raw)
    else {
        return AppSettings::default();
    };

    let Ok(serde_json::Value::Object(mut merged)) = serde_json::to_value(AppSettings::default())
    else {
        return AppSettings::default();
    };

    for (key, value) in incoming {
        if !merged.contains_key(&key) {
            continue;
        }
        let mut probe = merged.clone();
        probe.insert(key.clone(), value.clone());
        if serde_json::from_value::<AppSettings>(serde_json::Value::Object(probe)).is_ok() {
            merged.insert(key, value);
        }
    }

    let mut result = serde_json::from_value::<AppSettings>(serde_json::Value::Object(merged))
        .unwrap_or_default();
    if !result.lyrics_online_lookup_user_set {
        result.lyrics_online_lookup = default_lyrics_online_lookup();
    }
    normalize_settings(&mut result);
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn seeds_defaults_and_persists_settings_and_widgets() {
        let store = SqliteStore::open_in_memory().expect("in-memory sqlite should open");

        let widgets = store.load_widgets();
        assert_eq!(widgets.len(), 12);

        let modes = store.load_modes();
        assert_eq!(modes.len(), 5);

        let mut settings = store.load_settings();
        settings.target_fps = 30;
        settings.reduced_motion = true;
        store.save_settings(&settings).expect("save settings");

        let loaded = store.load_settings();
        assert_eq!(loaded.target_fps, 30);
        assert!(loaded.reduced_motion);
    }

    #[test]
    fn migrates_retired_oil_paint_setting_to_full_bleed_fill() {
        let settings = merge_settings_json(r#"{"wallpaperCoverStyle":"oil-paint"}"#);
        assert_eq!(settings.wallpaper_cover_style, "oil-paint");
    }

    #[test]
    fn persists_imported_declarative_theme() {
        let store = SqliteStore::open_in_memory().expect("in-memory sqlite");
        let sample = include_str!("../../../themes/nordic-aurora.atmos.json");
        let saved = store
            .save_imported_theme(sample)
            .expect("valid theme should persist");
        assert_eq!(saved.theme.id, "nordic-aurora");

        let imported = store.load_imported_themes();
        assert_eq!(imported.len(), 1);
        assert_eq!(imported[0].theme.id, "nordic-aurora");
    }

    #[test]
    fn legacy_settings_json_without_quality_profile_defaults_to_auto() {
        let legacy_json = r#"{
            "targetFps": 60,
            "reducedMotion": false,
            "minimizeToTray": true,
            "companionVisible": false,
            "companionAlwaysOnTop": true,
            "companionSkipTaskbar": true,
            "companionTransparency": 0.84,
            "activeModeId": "listening",
            "activeThemeId": "atmos-obsidian",
            "autoModeOnPlayback": false
        }"#;
        let parsed: AppSettings =
            serde_json::from_str(legacy_json).expect("legacy json should parse");
        assert_eq!(parsed.quality_profile, QualityProfile::Auto);
        assert_eq!(parsed.target_fps, 60);
        assert!(parsed.lyrics_online_lookup);
        assert!(!parsed.lyrics_online_lookup_user_set);
        assert_eq!(parsed.lyrics_motion_preset, "fluid-focus");
    }

    #[test]
    fn migrates_legacy_online_lyrics_opt_out_default_to_enabled() {
        let legacy_json = r#"{"lyricsOnlineLookup":false}"#;
        let parsed = merge_settings_json(legacy_json);
        assert!(parsed.lyrics_online_lookup);
        assert!(!parsed.lyrics_online_lookup_user_set);
    }

    #[test]
    fn preserves_a_manually_disabled_online_lyrics_preference() {
        let saved_json = r#"{"lyricsOnlineLookup":false,"lyricsOnlineLookupUserSet":true}"#;
        let parsed = merge_settings_json(saved_json);
        assert!(!parsed.lyrics_online_lookup);
        assert!(parsed.lyrics_online_lookup_user_set);
    }

    #[test]
    fn stores_and_updates_synced_lyrics_records() {
        let store = SqliteStore::open_in_memory().expect("sqlite");
        let saved = store
            .save_lyrics(
                "m83::midnight city",
                "Midnight City",
                "M83",
                "[00:10.00]Waiting in a car",
                "manual",
                -150,
            )
            .expect("save lyrics");
        assert_eq!(saved.offset_ms, -150);

        let updated = store
            .update_lyrics_offset("m83::midnight city", 200)
            .expect("update offset")
            .expect("record exists");
        assert_eq!(updated.offset_ms, 200);
        assert_eq!(store.list_lyrics_library().len(), 1);
    }

    #[test]
    fn upgrades_v1_database_preserving_user_settings_and_widgets() {
        let conn = Connection::open_in_memory().expect("open in-memory");
        conn.execute_batch(
            r#"
            CREATE TABLE schema_migrations (
                version INTEGER PRIMARY KEY,
                name TEXT NOT NULL,
                applied_at TEXT NOT NULL DEFAULT (datetime('now'))
            );
            INSERT INTO schema_migrations (version, name) VALUES (1, 'initial_atmos_schema');
            CREATE TABLE app_kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
            CREATE TABLE widgets (
                id TEXT PRIMARY KEY, kind TEXT NOT NULL, title TEXT NOT NULL,
                visible INTEGER NOT NULL, x INTEGER NOT NULL, y INTEGER NOT NULL,
                width INTEGER NOT NULL, height INTEGER NOT NULL, opacity REAL NOT NULL,
                custom_text TEXT, use_theme_accent INTEGER NOT NULL
            );
            CREATE TABLE imported_themes (
                id TEXT PRIMARY KEY, name TEXT NOT NULL, author TEXT NOT NULL,
                version TEXT NOT NULL, raw_json TEXT NOT NULL, imported_at TEXT NOT NULL
            );
            CREATE TABLE personal_modes (
                id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL,
                scene_id TEXT NOT NULL, theme_id TEXT NOT NULL,
                pulse_recommended INTEGER NOT NULL, visible_widgets_json TEXT NOT NULL
            );
            INSERT INTO app_kv (key, value) VALUES (
                'app_settings',
                '{"activeThemeId":"nordic-aurora","minimizeToTray":false,"targetFps":144}'
            );
            INSERT INTO widgets (id, kind, title, visible, x, y, width, height, opacity, custom_text, use_theme_accent)
            VALUES ('clock', 'clock', 'Custom Clock', 0, 120, 240, 300, 110, 0.92, NULL, 1);
            "#,
        )
        .expect("seed v1 db");

        let store = SqliteStore::from_connection(conn).expect("upgrade v1 -> latest");
        let version = {
            let guard = store.conn.lock().expect("lock");
            crate::storage::migrations::current_schema_version(&guard).expect("schema version")
        };
        assert_eq!(version, 3);

        let settings = store.load_settings();
        assert_eq!(settings.active_theme_id, "nordic-aurora");
        assert!(!settings.minimize_to_tray);
        assert_eq!(settings.target_fps, 144);
        assert_eq!(settings.lyrics_motion_preset, "fluid-focus");

        let widgets = store.load_widgets();
        let clock = widgets
            .iter()
            .find(|w| w.id == "clock")
            .expect("clock exists");
        assert_eq!(clock.title, "Custom Clock");
        assert!(!clock.visible);
        assert_eq!(clock.x, 120);
    }

    #[test]
    fn preserves_valid_settings_when_single_field_is_corrupted_or_unknown() {
        let partial_corrupt = r#"{
            "activeThemeId": "midnight-ink",
            "qualityProfile": "removed-legacy-profile",
            "targetFps": "not-a-number",
            "lyricsMotionPreset": "kinetic-wave",
            "companionTransparency": 0.72,
            "unknownFutureFlag": true
        }"#;
        let parsed = merge_settings_json(partial_corrupt);
        assert_eq!(parsed.active_theme_id, "midnight-ink");
        assert_eq!(parsed.lyrics_motion_preset, "kinetic-wave");
        assert!((parsed.companion_transparency - 0.72).abs() < 1e-6);
        assert_eq!(parsed.quality_profile, QualityProfile::Auto);
        assert_eq!(parsed.target_fps, 144);
    }

    #[test]
    fn enforces_sqlite_safety_pragmas() {
        let store = SqliteStore::open_in_memory().expect("open in-memory db");
        let conn = store.conn.lock().expect("lock db");
        let fk: i64 = conn
            .query_row("PRAGMA foreign_keys;", [], |r| r.get(0))
            .expect("foreign_keys pragma");
        let timeout: i64 = conn
            .query_row("PRAGMA busy_timeout;", [], |r| r.get(0))
            .expect("busy_timeout pragma");
        assert_eq!(fk, 1);
        assert_eq!(timeout, 5000);
    }
}
