pub mod validator;

use crate::scene::SceneId;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum ThemeFontFamily {
    Inter,
    SystemSans,
    SegoeUi,
    Mono,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct AtmosThemeColors {
    pub background: String,
    pub surface: String,
    pub surface_elevated: String,
    pub accent: String,
    pub highlight: String,
    pub text_primary: String,
    pub text_secondary: String,
    pub border: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct AtmosThemeTypography {
    pub font_family: ThemeFontFamily,
    pub base_scale: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct AtmosThemeMotion {
    pub animation_intensity: f64,
    pub glass_opacity: f64,
    pub blur_radius: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct AtmosTheme {
    pub schema_version: u32,
    pub id: String,
    pub name: String,
    pub author: String,
    pub version: String,
    pub description: String,
    pub colors: AtmosThemeColors,
    pub typography: AtmosThemeTypography,
    pub motion: AtmosThemeMotion,
    pub default_scene_id: SceneId,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ThemeRecord {
    pub theme: AtmosTheme,
    pub is_built_in: bool,
    pub imported_at: Option<String>,
}

pub fn built_in_themes() -> Vec<ThemeRecord> {
    let raw_files = [
        include_str!("../../../themes/atmos-obsidian.atmos.json"),
        include_str!("../../../themes/crystal-glass.atmos.json"),
        include_str!("../../../themes/nordic-aurora.atmos.json"),
        include_str!("../../../themes/quiet-still.atmos.json"),
    ];

    raw_files
        .into_iter()
        .filter_map(|raw| validator::validate_atmos_theme_json(raw).ok())
        .map(|theme| ThemeRecord {
            theme,
            is_built_in: true,
            imported_at: None,
        })
        .collect()
}
