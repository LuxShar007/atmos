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
    pub distribution_channel: String,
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

fn is_valid_hex_color(value: &str) -> bool {
    value.len() == 7
        && value.starts_with('#')
        && value[1..].chars().all(|ch| ch.is_ascii_hexdigit())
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
                distribution_channel: crate::distribution_channel().to_string(),
            },
            license: self.license.snapshot(),
        }
    }

    pub fn set_active_scene(&self, scene_id: SceneId) -> Result<SceneConfig, String> {
        let mut guard = self
            .scene
            .lock()
            .map_err(|_| "Scene lock failed".to_string())?;
        let previous = guard.clone();
        guard.active_scene_id = scene_id;
        push_recent_scene(&mut guard.recent_scene_ids, scene_id);
        let cloned = guard.clone();
        if let Err(error) = self.store.save_scene_config(&cloned) {
            *guard = previous;
            return Err(format!("Failed to persist scene config: {error}"));
        }
        Ok(cloned)
    }

    pub fn update_scene_config(&self, patch: ScenePatch) -> Result<SceneConfig, String> {
        let mut guard = self
            .scene
            .lock()
            .map_err(|_| "Scene lock failed".to_string())?;
        let previous = guard.clone();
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
        if let Err(error) = self.store.save_scene_config(&cloned) {
            *guard = previous;
            return Err(format!("Failed to persist scene config: {error}"));
        }
        Ok(cloned)
    }

    pub fn update_settings(&self, patch: AppSettingsPatch) -> Result<AppSettings, String> {
        let mut guard = self
            .settings
            .lock()
            .map_err(|_| "Settings lock failed".to_string())?;
        let previous = guard.clone();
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
        if let Some(enabled) = patch.motion_blur_enabled {
            guard.motion_blur_enabled = enabled;
        }
        if let Some(intensity) = patch.motion_blur_intensity {
            if intensity.is_finite() {
                guard.motion_blur_intensity = intensity.clamp(0.1, 1.0);
            }
        }
        if let Some(value) = patch.wallpaper_depth_enabled {
            guard.wallpaper_depth_enabled = value;
        }
        if let Some(value) = patch.wallpaper_aura_enabled {
            guard.wallpaper_aura_enabled = value;
        }
        if let Some(value) = patch.wallpaper_cinematic_enabled {
            guard.wallpaper_cinematic_enabled = value;
        }
        if let Some(value) = patch.wallpaper_particles_enabled {
            guard.wallpaper_particles_enabled = value;
        }
        if let Some(style) = patch.wallpaper_particle_style {
            if matches!(
                style.as_str(),
                "dust" | "snow" | "rain" | "fireflies" | "stars"
            ) {
                guard.wallpaper_particle_style = style;
            }
        }
        if let Some(value) = patch.adaptive_desktop_enabled {
            guard.adaptive_desktop_enabled = value;
        }
        if let Some(mode) = patch.desktop_experience_mode {
            if matches!(
                mode.as_str(),
                "auto" | "listening" | "focus" | "cinema" | "night"
            ) {
                guard.desktop_experience_mode = mode;
            }
        }
        if let Some(value) = patch.wallpaper_parallax_intensity {
            if value.is_finite() {
                guard.wallpaper_parallax_intensity = value.clamp(0.0, 1.0);
            }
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
                "kinetic-typography"
                    | "reference-b-experience"
                    | "fluid-focus"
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
                    | "depth-focus"
                    | "liquid-motion"
                    | "minimal-lyrics"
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
            if matches!(edge_light.as_str(), "off" | "steady" | "beat-orbit") {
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
                    | "flow-cover"
                    | "animated-cover"
                    | "retro"
                    | "oil-paint"
                    | "motion-video"
                    | "crumpled-paper"
            ) {
                guard.wallpaper_cover_style = cover_style;
            }
        }
        if let Some(source) = patch.alive_motion_source {
            if matches!(source.as_str(), "auto" | "native" | "atmos" | "custom") {
                guard.alive_motion_source = source;
            }
        }
        if let Some(intensity) = patch.alive_motion_intensity {
            if intensity.is_finite() {
                guard.alive_motion_intensity = intensity.clamp(0.1, 1.5);
            }
        }
        if let Some(speed) = patch.alive_motion_speed {
            if speed.is_finite() {
                guard.alive_motion_speed = speed.clamp(0.25, 2.0);
            }
        }
        if let Some(custom_url) = patch.alive_custom_video_url {
            let trimmed = custom_url.trim();
            if trimmed.len() <= 2048 {
                guard.alive_custom_video_url = trimmed.to_string();
            }
        }
        if let Some(direction) = patch.wallpaper_motion_direction {
            if matches!(
                direction.as_str(),
                "auto"
                    | "left"
                    | "right"
                    | "up"
                    | "down"
                    | "up-left"
                    | "up-right"
                    | "down-left"
                    | "down-right"
                    | "diagonal"
            ) {
                guard.wallpaper_motion_direction = direction;
            }
        }
        if let Some(volume_hud) = patch.volume_hud_enabled {
            guard.volume_hud_enabled = volume_hud;
        }
        if let Some(op_int) = patch.oil_paint_intensity {
            if op_int.is_finite() {
                guard.oil_paint_intensity = op_int.clamp(0.1, 1.5);
            }
        }
        if let Some(op_scale) = patch.oil_paint_scale {
            if op_scale.is_finite() {
                guard.oil_paint_scale = op_scale.clamp(0.5, 2.0);
            }
        }
        if let Some(v) = patch.retro_distortion_intensity {
            if v.is_finite() {
                guard.retro_distortion_intensity = v.clamp(0.0, 1.5);
            }
        }
        if let Some(v) = patch.retro_contour_density {
            if v.is_finite() {
                guard.retro_contour_density = v.clamp(0.2, 2.0);
            }
        }
        if let Some(v) = patch.retro_liquid_speed {
            if v.is_finite() {
                guard.retro_liquid_speed = v.clamp(0.0, 2.0);
            }
        }
        if let Some(v) = patch.retro_highlight_intensity {
            if v.is_finite() {
                guard.retro_highlight_intensity = v.clamp(0.0, 1.5);
            }
        }
        if let Some(v) = patch.retro_color_intensity {
            if v.is_finite() {
                guard.retro_color_intensity = v.clamp(0.0, 1.5);
            }
        }
        if let Some(v) = patch.retro_background_darkness {
            if v.is_finite() {
                guard.retro_background_darkness = v.clamp(0.2, 1.0);
            }
        }
        if let Some(v) = patch.retro_grain_intensity {
            if v.is_finite() {
                guard.retro_grain_intensity = v.clamp(0.0, 1.0);
            }
        }
        if let Some(v) = patch.retro_motion_intensity {
            if v.is_finite() {
                guard.retro_motion_intensity = v.clamp(0.0, 1.5);
            }
        }
        if let Some(mode) = patch.motion_video_layout_mode {
            if matches!(
                mode.as_str(),
                "auto" | "fullscreen-fill" | "center-video" | "adaptive-blur-fill"
            ) {
                guard.motion_video_layout_mode = mode;
            }
        }
        if let Some(v) = patch.motion_video_blur {
            if v.is_finite() {
                guard.motion_video_blur = v.clamp(0.0, 32.0);
            }
        }
        if let Some(v) = patch.motion_video_foreground_scale {
            if v.is_finite() {
                guard.motion_video_foreground_scale = v.clamp(0.45, 1.15);
            }
        }
        if let Some(v) = patch.motion_video_brightness {
            if v.is_finite() {
                guard.motion_video_brightness = v.clamp(0.3, 1.2);
            }
        }
        if let Some(v) = patch.motion_video_saturation {
            if v.is_finite() {
                guard.motion_video_saturation = v.clamp(0.4, 1.6);
            }
        }
        if let Some(v) = patch.motion_video_color_match {
            if v.is_finite() {
                guard.motion_video_color_match = v.clamp(0.0, 1.0);
            }
        }
        if let Some(enabled) = patch.artist_spotlight_enabled {
            guard.artist_spotlight_enabled = enabled;
        }
        if let Some(dur) = patch.artist_spotlight_duration_secs {
            if dur.is_finite() {
                guard.artist_spotlight_duration_secs = dur.clamp(2.5, 6.0);
            }
        }
        if let Some(nonce) = patch.artist_spotlight_replay_nonce {
            guard.artist_spotlight_replay_nonce = nonce;
        }
        if let Some(enabled) = patch.dock_enabled {
            guard.dock_enabled = enabled;
        }
        if let Some(scale) = patch.dock_scale {
            if scale.is_finite() {
                guard.dock_scale = scale.clamp(0.7, 1.5);
            }
        }
        if let Some(px) = patch.dock_pos_x {
            if px.is_finite() {
                guard.dock_pos_x = px.clamp(8.0, 92.0);
            }
        }
        if let Some(py) = patch.dock_pos_y {
            if py.is_finite() {
                guard.dock_pos_y = py.clamp(8.0, 96.0);
            }
        }
        if let Some(dir) = patch.edge_light_direction {
            if matches!(dir.as_str(), "clockwise" | "anticlockwise") {
                guard.edge_light_direction = dir;
            }
        }
        if let Some(rgb) = patch.edge_light_rgb_color {
            if rgb == "spectrum" || is_valid_hex_color(&rgb) {
                guard.edge_light_rgb_color = rgb;
            }
        }
        if let Some(url) = patch.desktop_wallpaper_image_url {
            let trimmed = url.trim();
            if trimmed.len() <= 2048 && !trimmed.chars().any(char::is_control) {
                guard.desktop_wallpaper_image_url = trimmed.to_string();
            }
        }
        if let Some(color) = patch.wallpaper_accent_color {
            if is_valid_hex_color(&color) {
                guard.wallpaper_accent_color = color;
            }
        }
        if let Some(color) = patch.lyrics_accent_color {
            if is_valid_hex_color(&color) {
                guard.lyrics_accent_color = color;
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
                "none" | "lyrics" | "cover-art" | "vinyl" | "video"
            ) {
                guard.wallpaper_showcase_mode = showcase;
            }
        }
        if let Some(video_url) = patch.wallpaper_youtube_video_url {
            let trimmed = video_url.trim();
            if trimmed.len() <= 2048 && !trimmed.chars().any(char::is_control) {
                guard.wallpaper_youtube_video_url = trimmed.to_string();
            }
        }
        if let Some(startup) = patch.launch_on_startup {
            guard.launch_on_startup = startup;
        }
        if let Some(edit_mode) = patch.wallpaper_edit_mode {
            guard.wallpaper_edit_mode = edit_mode;
        }

        let cloned = guard.clone();
        if let Err(error) = self.store.save_settings(&cloned) {
            *guard = previous;
            return Err(format!("Failed to persist settings: {error}"));
        }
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
    fn concurrent_setting_patches_are_serialized_and_persisted_without_lost_updates() {
        let store = SqliteStore::open_in_memory().expect("sqlite");
        let lic_path = std::env::temp_dir().join("atmos-concurrent-settings-test.lic.dat");
        let _ = std::fs::remove_file(&lic_path);
        let state = Arc::new(AppState::new(
            store,
            lic_path,
            Arc::new(|_| {}),
            Arc::new(|_| {}),
            Arc::new(|_| {}),
        ));

        let wallpaper_state = Arc::clone(&state);
        let wallpaper_thread = std::thread::spawn(move || {
            for _ in 0..80 {
                wallpaper_state
                    .update_settings(AppSettingsPatch {
                        desktop_wallpaper_enabled: Some(true),
                        ..Default::default()
                    })
                    .expect("persist wallpaper setting");
            }
        });

        let dock_state = Arc::clone(&state);
        let dock_thread = std::thread::spawn(move || {
            for _ in 0..80 {
                dock_state
                    .update_settings(AppSettingsPatch {
                        dock_enabled: Some(false),
                        ..Default::default()
                    })
                    .expect("persist dock setting");
            }
        });

        wallpaper_thread.join().expect("wallpaper updates");
        dock_thread.join().expect("dock updates");

        let snapshot = state.snapshot();
        assert!(snapshot.settings.desktop_wallpaper_enabled);
        assert!(!snapshot.settings.dock_enabled);

        let persisted = state.store.load_settings();
        assert!(persisted.desktop_wallpaper_enabled);
        assert!(!persisted.dock_enabled);
    }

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
