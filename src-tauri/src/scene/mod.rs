use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum SceneId {
    Drift,
    Aurora,
    Still,
    Pulse,
    Focus,
    Notorious,
}

impl SceneId {
    pub fn as_str(&self) -> &'static str {
        match self {
            SceneId::Drift => "drift",
            SceneId::Aurora => "aurora",
            SceneId::Still => "still",
            SceneId::Pulse => "pulse",
            SceneId::Focus => "focus",
            SceneId::Notorious => "notorious",
        }
    }

    pub fn from_str_id(raw: &str) -> Option<Self> {
        match raw {
            "drift" => Some(SceneId::Drift),
            "aurora" => Some(SceneId::Aurora),
            "still" => Some(SceneId::Still),
            "pulse" => Some(SceneId::Pulse),
            "focus" => Some(SceneId::Focus),
            "notorious" => Some(SceneId::Notorious),
            _ => None,
        }
    }

    pub fn all() -> [SceneId; 6] {
        [
            SceneId::Drift,
            SceneId::Aurora,
            SceneId::Still,
            SceneId::Pulse,
            SceneId::Focus,
            SceneId::Notorious,
        ]
    }
}

fn default_speed() -> f64 {
    1.0
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SceneConfig {
    pub active_scene_id: SceneId,
    pub recent_scene_ids: Vec<SceneId>,
    pub intensity: f64,
    #[serde(default = "default_speed")]
    pub speed: f64,
    pub album_art_tint: bool,
    pub extracted_palette: Option<Vec<String>>,
}

impl Default for SceneConfig {
    fn default() -> Self {
        Self {
            active_scene_id: SceneId::Drift,
            recent_scene_ids: vec![SceneId::Drift, SceneId::Aurora, SceneId::Still],
            intensity: 0.82,
            speed: 1.0,
            album_art_tint: true,
            extracted_palette: None,
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScenePatch {
    pub intensity: Option<f64>,
    pub speed: Option<f64>,
    pub album_art_tint: Option<bool>,
    pub extracted_palette: Option<Option<Vec<String>>>,
}

pub fn push_recent_scene(recent: &mut Vec<SceneId>, scene_id: SceneId) {
    recent.retain(|id| *id != scene_id);
    recent.insert(0, scene_id);
    recent.truncate(4);
}
