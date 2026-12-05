use crate::audio::PulseState;
use crate::licensing::{
    KeygenLicenseProvider, LicenseManager, LicenseState, KEYGEN_PUBLIC_KEY_HEX,
};
use crate::media::{MediaAdapter, MediaState};
use crate::scene::{push_recent_scene, SceneConfig, SceneId, ScenePatch};
use crate::storage::{
    AppSettings, AppSettingsPatch, PersonalModeId, PersonalModePreset, QualityProfile, SqliteStore,
};
use crate::themes::{built_in_themes, ThemeRecord};
use crate::widgets::WidgetConfig;
use serde::Serialize;
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc, Mutex,
};

fn is_supported_wallpaper_video_url(value: &str) -> bool {
    let value = value.trim();
    if !value.starts_with("https://") {
        return false;
    }
    let lower = value.to_ascii_lowercase();
    let authority_and_path = lower.trim_start_matches("https://");
    let host = authority_and_path
        .split(|c: char| c == '/' || c == '?' || c == '#')
        .next()
        .unwrap_or("");
    let path_and_query = authority_and_path.split('#').next().unwrap_or("");
    let path = path_and_query.split('?').next().unwrap_or("");
    let valid_youtube_id = |candidate: &str| {
        candidate.len() == 11
            && candidate
                .bytes()
                .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_' || byte == b'-')
    };
    if host == "youtu.be" {
        let candidate = path.trim_start_matches('/').split('/').next().unwrap_or("");
        return valid_youtube_id(candidate);
    }
    if host == "youtube.com"
        || host.ends_with(".youtube.com")
        || host == "youtube-nocookie.com"
        || host.ends_with(".youtube-nocookie.com")
    {
        if path == "/watch" {
            if let Some(candidate) = path_and_query
                .split('?')
                .nth(1)
                .and_then(|query| query.split('&').find_map(|part| part.strip_prefix("v=")))
            {
                return valid_youtube_id(candidate);
            }
            return false;
        }
        let parts: Vec<&str> = path.split('/').filter(|part| !part.is_empty()).collect();
        if parts.len() >= 2 && ["embed", "shorts", "live"].contains(&parts[0]) {
            return valid_youtube_id(parts[1]);
        }
        return false;
    }
    let host = authority_and_path
        .split(|c: char| c == '/' || c == '?' || c == '#')
        .next()
        .unwrap_or("");
    if host == "spotify.com" || host.ends_with(".spotify.com")
        || host == "googlevideo.com" || host.ends_with(".googlevideo.com")
    {
        return false;
    }
    let path = authority_and_path
        .split(|c: char| c == '?' || c == '#')
        .next()
        .unwrap_or("");
    [".mp4", ".webm", ".m4v", ".mov"]
        .iter()
        .any(|ext| path.ends_with(ext))
}

#[cfg(not(windows))]
use crate::platform::fallback::{
    UnsupportedAudioEngine as WindowsAudioEngine, UnsupportedMediaAdapter as WindowsMediaAdapter,
};
#[cfg(windows)]
use crate::platform::windows::{media::WindowsMediaAdapter, windows_audio::WindowsAudioEngine};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RuntimeEnvironment {
    pub is_tauri: bool,
    pub platform: String,
    pub media_adapter_status: String,
    pub audio_adapter_status: String,
    pub lyrics_status: String,
    pub app_version: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSnapshot {
    pub settings: AppSettings,
    pub scene: SceneConfig,
    pub pulse: PulseState,
    pub media: MediaState,
    pub widgets: Vec<WidgetConfig>,
    pub themes: Vec<ThemeRecord>,
    pub modes: Vec<PersonalModePreset>,
    pub runtime: RuntimeEnvironment,
    pub license: LicenseState,
}

pub struct AppState {
    pub store: SqliteStore,
    pub settings: Mutex<AppSettings>,
    pub scene: Mutex<SceneConfig>,
    pub preferred_media_session_id: Mutex<Option<String>>,
    pub media_adapter: WindowsMediaAdapter,
    pub audio_engine: WindowsAudioEngine,
    pub license: LicenseManager,
    pub should_exit: AtomicBool,
}

impl AppState {
    pub fn new(
        store: SqliteStore,
        license_path: std::path::PathBuf,
        on_media: Arc<dyn Fn(MediaState) + Send + Sync>,
        on_audio: Arc<dyn Fn(crate::audio::AudioFeatures) + Send + Sync>,
        on_pulse: Arc<dyn Fn(PulseState) + Send + Sync>,
    ) -> Self {
        let settings = store.load_settings();
        let scene = store.load_scene_config();
        let media_adapter = WindowsMediaAdapter::start(on_media);
        let audio_engine = WindowsAudioEngine::new(on_audio, on_pulse);
        let license = LicenseManager::new(
            license_path,
            KEYGEN_PUBLIC_KEY_HEX
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(String::from),
            Box::new(KeygenLicenseProvider::default()),
        );

        Self {
            store,
            settings: Mutex::new(settings),
            scene: Mutex::new(scene),
            preferred_media_session_id: Mutex::new(None),
            media_adapter,
            audio_engine,
            license,
            should_exit: AtomicBool::new(false),
        }
    }

    pub fn request_exit(&self) {
        self.should_exit.store(true, Ordering::SeqCst);
        self.audio_engine.shutdown();
    }

    pub fn is_exiting(&self) -> bool {
        self.should_exit.load(Ordering::SeqCst)
    }

    pub fn snapshot(&self) -> AppSnapshot {
        let settings = self.settings.lock().map(|g| g.clone()).unwrap_or_default();
        let scene = self.scene.lock().map(|g| g.clone()).unwrap_or_default();
        let preferred = self
            .preferred_media_session_id
            .lock()
            .ok()
            .and_then(|g| g.clone());
        let media = self.media_adapter.snapshot(preferred.as_deref());
        let pulse = self.audio_engine.get_state();
        let widgets = self.store.load_widgets();
        let modes = self.store.load_modes();
        let mut themes = built_in_themes();
        for imported in self.store.load_imported_themes() {
            if let Some(pos) = themes.iter().position(|t| t.theme.id == imported.theme.id) {
                themes[pos] = imported;
            } else {
                themes.push(imported);
            }
        }

        let lyrics_status = if settings.lyrics_online_lookup {
            "Local + LRCLIB".into()
        } else {
            "Local LRC".into()
        };

        AppSnapshot {
            settings,
            scene,
            pulse,
            media,
            widgets,
            themes,
            modes,
            runtime: RuntimeEnvironment {
                is_tauri: true,
                platform: std::env::consts::OS.to_string(),
                media_adapter_status: self.media_adapter.status_summary(),
                audio_adapter_status: self.audio_engine.status_summary(),
                lyrics_status,
                app_version: env!("CARGO_PKG_VERSION").to_string(),
            },
            license: self.license.snapshot(),
        }
    }

    pub fn set_active_scene(&self, scene_id: SceneId) -> Result<SceneConfig, String> {
        let mut guard = self
            .scene
            .lock()
            .map_err(|_| "Scene lock failed".to_string())?;
        guard.active_scene_id = scene_id;
        push_recent_scene(&mut guard.recent_scene_ids, scene_id);
        let cloned = guard.clone();
        drop(guard);

        self.store
            .save_scene_config(&cloned)
            .map_err(|e| format!("Failed to persist scene config: {e}"))?;
        Ok(cloned)
    }

    pub fn update_scene_config(&self, patch: ScenePatch) -> Result<SceneConfig, String> {
        let mut guard = self
            .scene
            .lock()
            .map_err(|_| "Scene lock failed".to_string())?;
        if let Some(intensity) = patch.intensity {
            guard.intensity = intensity.clamp(0.1, 1.5);
        }
        if let Some(speed) = patch.speed {
            guard.speed = speed.clamp(0.25, 2.0);
        }
        if let Some(album_art_tint) = patch.album_art_tint {
            guard.album_art_tint = album_art_tint;
        }
        if let Some(palette_opt) = patch.extracted_palette {
            guard.extracted_palette = palette_opt;
        }
        let cloned = guard.clone();
        drop(guard);

        self.store
            .save_scene_config(&cloned)
            .map_err(|e| format!("Failed to persist scene config: {e}"))?;
        Ok(cloned)
    }

    pub fn update_settings(&self, patch: AppSettingsPatch) -> Result<AppSettings, String> {
        let mut guard = self
            .settings
            .lock()
            .map_err(|_| "Settings lock failed".to_string())?;
        if let Some(profile) = patch.quality_profile {
            guard.quality_profile = profile;
            if patch.target_fps.is_none() {
                guard.target_fps = match profile {
                    QualityProfile::PowerSaver => 30,
                    QualityProfile::Balanced => 60,
                    QualityProfile::Auto | QualityProfile::HighPerformance => 240,
                };
            }
        }
        if let Some(fps) = patch.target_fps {
            guard.target_fps = match fps {
                0..=30 => 30,
                31..=75 => 60,
                76..=120 => 120,
                121..=180 => 144,
                _ => 240,
            };
        }
        if let Some(rm) = patch.reduced_motion {
            guard.reduced_motion = rm;
        }
        if let Some(tray) = patch.minimize_to_tray {
            guard.minimize_to_tray = tray;
        }
        if let Some(vis) = patch.companion_visible {
            guard.companion_visible = vis;
        }
        if let Some(aot) = patch.companion_always_on_top {
            guard.companion_always_on_top = aot;
        }
        if let Some(skip) = patch.companion_skip_taskbar {
            guard.companion_skip_taskbar = skip;
        }
        if let Some(trans) = patch.companion_transparency {
            guard.companion_transparency = trans.clamp(0.35, 1.0);
        }
        if let Some(mode) = patch.active_mode_id {
            guard.active_mode_id = mode;
        }
        if let Some(theme_id) = patch.active_theme_id {
            guard.active_theme_id = theme_id;
        }
        if let Some(auto) = patch.auto_mode_on_playback {
            guard.auto_mode_on_playback = auto;
        }
        if let Some(online) = patch.lyrics_online_lookup {
            guard.lyrics_online_lookup = online;
        }
        if let Some(preset) = patch.lyrics_motion_preset {
            let valid = matches!(
                preset.as_str(),
                "fluid-focus"
                    | "karaoke-glide"
                    | "spring-wave"
                    | "pulse-kinetic"
                    | "cinematic-3d"
                    | "typewriter-reveal"
                    | "spotlight-stage"
                    | "ambient-drift"
                    | "paper-comic"
                    | "star-nodes"
                    | "cloud-drift"
                    | "wind-sweep"
                    | "orbit-drift"
                    | "gravity-bounce"
                    | "spiral-vortex"
                    | "scatter-magnet"
                    | "neon-echo"
                    | "prism-split"
                    | "wave-ribbon"
                    | "ink-bloom"
                    | "lens-fisheye"
            );
            if valid {
                guard.lyrics_motion_preset = preset;
            }
        }
        if let Some(spacing) = patch.lyrics_star_node_spacing {
            if spacing.is_finite() {
                guard.lyrics_star_node_spacing = spacing.clamp(0.6, 2.6);
            }
        }
        if let Some(scale) = patch.lyrics_scale {
            if scale.is_finite() {
                guard.lyrics_scale = scale.clamp(0.6, 2.4);
            }
        }
        if let Some(pos_x) = patch.lyrics_pos_x {
            if pos_x.is_finite() {
                guard.lyrics_pos_x = pos_x.clamp(8.0, 92.0);
            }
        }
        if let Some(pos_y) = patch.lyrics_pos_y {
            if pos_y.is_finite() {
                guard.lyrics_pos_y = pos_y.clamp(12.0, 88.0);
            }
        }
        if let Some(align) = patch.lyrics_alignment {
            if matches!(align.as_str(), "left" | "center" | "right") {
                guard.lyrics_alignment = align;
            }
        }
        if let Some(wp) = patch.desktop_wallpaper_enabled {
            guard.desktop_wallpaper_enabled = wp;
        }
        if let Some(wp_lyrics) = patch.wallpaper_show_lyrics {
            guard.wallpaper_show_lyrics = wp_lyrics;
        }
        if let Some(wp_widgets) = patch.wallpaper_show_widgets {
            guard.wallpaper_show_widgets = wp_widgets;
        }
        if let Some(click_through) = patch.companion_click_through {
            guard.companion_click_through = click_through;
        }
        if let Some(edge_light) = patch.screen_edge_light {
            if matches!(edge_light.as_str(), "off" | "perimeter-ray") {
                guard.screen_edge_light = edge_light;
            }
        }
        if let Some(mini_dot) = patch.companion_mini_dot {
            guard.companion_mini_dot = mini_dot;
        }
        if let Some(mon_idx) = patch.wallpaper_monitor_index {
            guard.wallpaper_monitor_index = mon_idx;
        }
        if let Some(cover_style) = patch.wallpaper_cover_style {
            if matches!(
                cover_style.as_str(),
                "none"
                    | "default-cover"
                    | "moving-cover"
                    | "animated-cover"
                    | "oil-paint"
                    | "crumpled-paper"
                    | "canvas"
            ) {
                guard.wallpaper_cover_style = cover_style;
            }
        }
        if let Some(font_family) = patch.app_font_family {
            if matches!(
                font_family.as_str(),
                "sf-pro" | "geometric" | "editorial-serif" | "modern-grotesk" | "mono-tech"
            ) {
                guard.app_font_family = font_family;
            }
        }
        if let Some(auto_edge) = patch.auto_edge_light_on_playback {
            guard.auto_edge_light_on_playback = auto_edge;
        }
        if let Some(showcase) = patch.wallpaper_showcase_mode {
            if matches!(
                showcase.as_str(),
                "none" | "lyrics" | "cover-art" | "vinyl" | "living-clock" | "video"
            ) {
                guard.wallpaper_showcase_mode = showcase;
            }
        }
        if let Some(video_url) = patch.wallpaper_video_url {
            let trimmed = video_url.trim();
            if trimmed.is_empty() || is_supported_wallpaper_video_url(trimmed) {
                guard.wallpaper_video_url = trimmed.to_string();
            }
        }
        if let Some(start_seconds) = patch.wallpaper_video_start_seconds {
            if start_seconds.is_finite() {
                guard.wallpaper_video_start_seconds = start_seconds.clamp(0.0, 86_400.0);
            }
        }
        if let Some(loop_seconds) = patch.wallpaper_video_loop_seconds {
            if matches!(loop_seconds, 5 | 10 | 15) {
                guard.wallpaper_video_loop_seconds = loop_seconds;
            }
        }
        if let Some(startup) = patch.launch_on_startup {
            guard.launch_on_startup = startup;
        }
        if let Some(edit_mode) = patch.wallpaper_edit_mode {
            guard.wallpaper_edit_mode = edit_mode;
        }

        let cloned = guard.clone();
        drop(guard);

        self.store
            .save_settings(&cloned)
            .map_err(|e| format!("Failed to persist settings: {e}"))?;
        Ok(cloned)
    }

    pub fn apply_personal_mode(&self, mode_id: PersonalModeId) -> Result<AppSnapshot, String> {
        let modes = self.store.load_modes();
        let mode = modes
            .into_iter()
            .find(|m| m.id == mode_id)
            .ok_or_else(|| "Unknown personal mode".to_string())?;

        self.set_active_scene(mode.scene_id)?;
        self.update_settings(AppSettingsPatch {
            active_mode_id: Some(mode_id),
            active_theme_id: Some(mode.theme_id),
            ..Default::default()
        })?;

        for mut widget in self.store.load_widgets() {
            widget.visible = mode.visible_widgets.contains(&widget.kind);
            let _ = self.store.upsert_widget(&widget);
        }

        Ok(self.snapshot())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn app_state_switches_scenes_and_modes_with_pulse_disabled_by_default() {
        let store = SqliteStore::open_in_memory().expect("sqlite");
        let lic_path = std::env::temp_dir().join("atmos-state-test.lic.dat");
        let _ = std::fs::remove_file(&lic_path);
        let state = AppState::new(
            store,
            lic_path,
            Arc::new(|_| {}),
            Arc::new(|_| {}),
            Arc::new(|_| {}),
        );

        let initial = state.snapshot();
        assert!(!initial.pulse.config.enabled);
        assert_eq!(initial.scene.active_scene_id, SceneId::Drift);

        let updated_scene = state.set_active_scene(SceneId::Aurora).expect("set aurora");
        assert_eq!(updated_scene.active_scene_id, SceneId::Aurora);
        assert_eq!(updated_scene.recent_scene_ids[0], SceneId::Aurora);

        let after_mode = state
            .apply_personal_mode(PersonalModeId::Studying)
            .expect("apply studying mode");
        assert_eq!(after_mode.settings.active_mode_id, PersonalModeId::Studying);
        assert_eq!(after_mode.scene.active_scene_id, SceneId::Still);

        let updated = state
            .update_settings(AppSettingsPatch {
                quality_profile: Some(QualityProfile::PowerSaver),
                ..Default::default()
            })
            .expect("set power saver");
        assert_eq!(updated.quality_profile, QualityProfile::PowerSaver);
        assert_eq!(updated.target_fps, 30);

        let high = state
            .update_settings(AppSettingsPatch {
                quality_profile: Some(QualityProfile::HighPerformance),
                ..Default::default()
            })
            .expect("set high performance");
        assert_eq!(high.quality_profile, QualityProfile::HighPerformance);
        assert_eq!(high.target_fps, 240);
    }
}


#[cfg(test)]
mod wallpaper_video_url_tests {
    use super::is_supported_wallpaper_video_url;

    #[test]
    fn accepts_secure_direct_video_assets_and_official_youtube_links() {
        assert!(is_supported_wallpaper_video_url(
            "https://cdn.example.com/visualizer.mp4?token=abc"
        ));
        assert!(is_supported_wallpaper_video_url(
            "https://media.example.com/scene.WEBM"
        ));
        assert!(is_supported_wallpaper_video_url(
            "https://www.youtube.com/watch?v=abcdefghijk"
        ));
        assert!(is_supported_wallpaper_video_url(
            "https://youtu.be/abcdefghijk"
        ));
        assert!(is_supported_wallpaper_video_url(
            "https://www.youtube-nocookie.com/embed/abcdefghijk"
        ));
    }

    #[test]
    fn rejects_provider_pages_insecure_urls_and_non_video_files() {
        assert!(!is_supported_wallpaper_video_url("http://cdn.example.com/scene.mp4"));
        assert!(!is_supported_wallpaper_video_url("https://youtube.com/watch?v=abc"));
        assert!(!is_supported_wallpaper_video_url("https://youtu.be/abc"));
        assert!(!is_supported_wallpaper_video_url("https://cdn.example.com/cover.jpg"));
    }
}
