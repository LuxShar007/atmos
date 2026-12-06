use crate::media::{
    MediaAdapter, MediaCapabilities, MediaCommandAction, MediaSessionInfo, MediaState,
    PlaybackStatus,
};
use base64::Engine;
use std::sync::{mpsc, Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};
use windows::core::HSTRING;
use windows::Foundation::TypedEventHandler;
use windows::Media::Control::{
    CurrentSessionChangedEventArgs, GlobalSystemMediaTransportControlsSession,
    GlobalSystemMediaTransportControlsSessionManager,
    GlobalSystemMediaTransportControlsSessionPlaybackStatus, SessionsChangedEventArgs,
};
use windows::Storage::Streams::DataReader;
use windows::Win32::System::Com::{CoInitializeEx, CoUninitialize, COINIT_MULTITHREADED};

const MAX_ARTWORK_BYTES: usize = 8 * 1024 * 1024; // 8 MiB cap; artwork is cached and emitted only when changed

#[derive(Default)]
struct ArtworkCache {
    track_key: String,
    artwork_data_url: Option<String>,
    last_attempt: Option<Instant>,
}

impl ArtworkCache {
    fn load_for_track(
        &mut self,
        track_key: &str,
        session: &GlobalSystemMediaTransportControlsSession,
    ) -> Option<String> {
        if self.track_key != track_key {
            self.track_key = track_key.to_string();
            self.artwork_data_url = None;
            self.last_attempt = None;
        }

        let retry_due = self
            .last_attempt
            .map(|last| last.elapsed() >= Duration::from_secs(10))
            .unwrap_or(true);
        if self.artwork_data_url.is_none() && retry_due {
            self.last_attempt = Some(Instant::now());
            self.artwork_data_url = read_artwork(session);
        }

        self.artwork_data_url.clone()
    }
}

enum WorkerMsg {
    Refresh {
        preferred: Option<String>,
        reply: Option<mpsc::Sender<MediaState>>,
    },
    Command {
        action: MediaCommandAction,
        preferred_session_id: Option<String>,
        reply: mpsc::Sender<Result<MediaState, String>>,
    },
    PollTick,
}

pub struct WindowsMediaAdapter {
    latest: Arc<Mutex<MediaState>>,
    tx: mpsc::Sender<WorkerMsg>,
}

impl WindowsMediaAdapter {
    pub fn start(on_change: Arc<dyn Fn(MediaState) + Send + Sync>) -> Self {
        let initial = MediaState::no_session("No active media session");
        let latest = Arc::new(Mutex::new(initial));
        let latest_worker = Arc::clone(&latest);
        let (tx, rx) = mpsc::channel::<WorkerMsg>();
        let tx_events = tx.clone();
        let tx_ticker = tx.clone();

        let _ = thread::Builder::new()
            .name("atmos-gsmtc-worker".into())
            .spawn(move || {
                let com_hr = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) };
                run_worker_loop(rx, tx_events, latest_worker, on_change);
                if com_hr.is_ok() {
                    unsafe { CoUninitialize() };
                }
            });

        // Lightweight periodic fallback poll (every 350ms) for tight timeline & playback tracking
        let _ = thread::Builder::new()
            .name("atmos-gsmtc-ticker".into())
            .spawn(move || loop {
                thread::sleep(Duration::from_millis(350));
                if tx_ticker.send(WorkerMsg::PollTick).is_err() {
                    break;
                }
            });

        Self { latest, tx }
    }
}

impl MediaAdapter for WindowsMediaAdapter {
    fn snapshot(&self, preferred_session_id: Option<&str>) -> MediaState {
        let (reply_tx, reply_rx) = mpsc::channel();
        if self
            .tx
            .send(WorkerMsg::Refresh {
                preferred: preferred_session_id.map(str::to_string),
                reply: Some(reply_tx),
            })
            .is_ok()
        {
            if let Ok(fresh) = reply_rx.recv_timeout(Duration::from_millis(650)) {
                return fresh;
            }
        }
        self.latest
            .lock()
            .map(|guard| guard.clone())
            .unwrap_or_else(|_| MediaState::error("Media adapter state lock failed"))
    }

    fn send_command(
        &self,
        action: MediaCommandAction,
        preferred_session_id: Option<&str>,
    ) -> Result<MediaState, String> {
        let (reply_tx, reply_rx) = mpsc::channel();
        self.tx
            .send(WorkerMsg::Command {
                action,
                preferred_session_id: preferred_session_id.map(str::to_string),
                reply: reply_tx,
            })
            .map_err(|e| format!("Media worker channel unavailable: {e}"))?;

        reply_rx
            .recv_timeout(Duration::from_secs(3))
            .map_err(|_| "Timed out waiting for Windows media control response.".to_string())?
    }

    fn status_summary(&self) -> String {
        match self.latest.lock() {
            Ok(state) => match state.availability {
                crate::media::MediaAvailability::Available => "Active".into(),
                crate::media::MediaAvailability::NoSession => "Ready".into(),
                crate::media::MediaAvailability::Unsupported => "Unavailable".into(),
                crate::media::MediaAvailability::Error => state
                    .status_message
                    .clone()
                    .unwrap_or_else(|| "Error".into()),
            },
            Err(_) => "Unavailable".into(),
        }
    }
}

fn run_worker_loop(
    rx: mpsc::Receiver<WorkerMsg>,
    tx_events: mpsc::Sender<WorkerMsg>,
    latest: Arc<Mutex<MediaState>>,
    on_change: Arc<dyn Fn(MediaState) + Send + Sync>,
) {
    let manager = match GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
        .and_then(|op| op.join())
    {
        Ok(mgr) => mgr,
        Err(err) => {
            let err_state = MediaState::error(format!(
                "Unable to connect to Windows Media Session Manager: {err}"
            ));
            if let Ok(mut guard) = latest.lock() {
                *guard = err_state.clone();
            }
            on_change(err_state);
            return;
        }
    };

    let tx_cur = tx_events.clone();
    let _cur_token = manager.CurrentSessionChanged(&TypedEventHandler::<
        GlobalSystemMediaTransportControlsSessionManager,
        CurrentSessionChangedEventArgs,
    >::new(move |_, _| {
        let _ = tx_cur.send(WorkerMsg::Refresh {
            preferred: None,
            reply: None,
        });
        Ok(())
    }));

    let tx_ses = tx_events;
    let _ses_token = manager.SessionsChanged(&TypedEventHandler::<
        GlobalSystemMediaTransportControlsSessionManager,
        SessionsChangedEventArgs,
    >::new(move |_, _| {
        let _ = tx_ses.send(WorkerMsg::Refresh {
            preferred: None,
            reply: None,
        });
        Ok(())
    }));

    let mut preferred_id: Option<String> = None;
    let mut artwork_cache = ArtworkCache::default();

    let initial_state =
        read_manager_snapshot(&manager, preferred_id.as_deref(), &mut artwork_cache);
    if let Ok(mut guard) = latest.lock() {
        *guard = initial_state.clone();
    }
    on_change(initial_state);

    while let Ok(msg) = rx.recv() {
        match msg {
            WorkerMsg::Refresh { preferred, reply } => {
                if preferred.is_some() {
                    preferred_id = preferred;
                }
                let state =
                    read_manager_snapshot(&manager, preferred_id.as_deref(), &mut artwork_cache);
                if let Ok(mut guard) = latest.lock() {
                    *guard = state.clone();
                }
                if let Some(reply_tx) = reply {
                    let _ = reply_tx.send(state.clone());
                }
                on_change(state);
            }
            WorkerMsg::PollTick => {
                let state =
                    read_manager_snapshot(&manager, preferred_id.as_deref(), &mut artwork_cache);
                let mut event_state = state.clone();
                let changed = if let Ok(mut guard) = latest.lock() {
                    let track_key = |s: &MediaState| {
                        s.active_session.as_ref().map(|a| {
                            format!("{}::{}::{}::{}", a.app_id, a.title, a.artist, a.album)
                        })
                    };
                    let track_changed = track_key(&guard) != track_key(&state);
                    let artwork_changed =
                        guard.artwork_data_url.is_some() != state.artwork_data_url.is_some();
                    let sig = |s: &MediaState| {
                        (
                            s.active_session.as_ref().map(|a| a.title.clone()),
                            s.active_session.as_ref().map(|a| a.artist.clone()),
                            s.active_session.as_ref().map(|a| a.playback_status),
                            s.position_secs.map(|p| (p * 4.0).round() as i64),
                            s.duration_secs.map(|d| d.round() as i64),
                            s.playback_rate.map(|r| (r * 100.0).round() as i64),
                            s.sessions.len(),
                            s.artwork_data_url.is_some(),
                        )
                    };
                    let prev_sig = sig(&guard);
                    let next_sig = sig(&state);
                    if !track_changed && !artwork_changed {
                        // Keep the image in the worker snapshot, but don't serialize the
                        // multi-megabyte data URL on every 350ms timeline update.
                        event_state.artwork_data_url = None;
                    }
                    *guard = state.clone();
                    prev_sig != next_sig
                } else {
                    false
                };
                if changed {
                    on_change(event_state);
                }
            }
            WorkerMsg::Command {
                action,
                preferred_session_id,
                reply,
            } => {
                if preferred_session_id.is_some() {
                    preferred_id = preferred_session_id;
                }
                let res = execute_command(&manager, action, preferred_id.as_deref());
                let state =
                    read_manager_snapshot(&manager, preferred_id.as_deref(), &mut artwork_cache);
                if let Ok(mut guard) = latest.lock() {
                    *guard = state.clone();
                }
                on_change(state.clone());
                let _ = reply.send(res.map(|_| state));
            }
        }
    }
}

fn execute_command(
    manager: &GlobalSystemMediaTransportControlsSessionManager,
    action: MediaCommandAction,
    preferred_session_id: Option<&str>,
) -> Result<(), String> {
    let session = resolve_target_session(manager, preferred_session_id)
        .ok_or_else(|| "No active Windows media session available.".to_string())?;

    let op = match action {
        MediaCommandAction::Play => session.TryPlayAsync(),
        MediaCommandAction::Pause => session.TryPauseAsync(),
        MediaCommandAction::Next => session.TrySkipNextAsync(),
        MediaCommandAction::Previous => session.TrySkipPreviousAsync(),
    }
    .map_err(|e| format!("Media control command rejected: {e}"))?;

    let accepted = op
        .join()
        .map_err(|e| format!("Media command execution failed: {e}"))?;
    if !accepted {
        return Err("Target media player declined the transport command.".into());
    }
    Ok(())
}

fn matches_preferred_session(session_id: &str, app_id: &str, preferred: &str) -> bool {
    if session_id == preferred || app_id == preferred {
        return true;
    }
    preferred
        .split_once(':')
        .is_some_and(|(_, preferred_app)| !preferred_app.is_empty() && preferred_app == app_id)
}

fn resolve_target_session(
    manager: &GlobalSystemMediaTransportControlsSessionManager,
    preferred_session_id: Option<&str>,
) -> Option<GlobalSystemMediaTransportControlsSession> {
    if let Some(target_id) = preferred_session_id {
        if let Ok(list) = manager.GetSessions() {
            let count = list.Size().unwrap_or(0);
            let mut app_fallback: Option<GlobalSystemMediaTransportControlsSession> = None;
            for idx in 0..count {
                if let Ok(s) = list.GetAt(idx) {
                    let app_id = s
                        .SourceAppUserModelId()
                        .unwrap_or_else(|_| HSTRING::from(""))
                        .to_string_lossy();
                    let sid = format!("{idx}:{app_id}");
                    if sid == target_id {
                        return Some(s);
                    }
                    if app_fallback.is_none() && matches_preferred_session(&sid, &app_id, target_id)
                    {
                        app_fallback = Some(s);
                    }
                }
            }
            if app_fallback.is_some() {
                return app_fallback;
            }
        }
    }
    manager.GetCurrentSession().ok()
}

fn read_manager_snapshot(
    manager: &GlobalSystemMediaTransportControlsSessionManager,
    preferred_session_id: Option<&str>,
    artwork_cache: &mut ArtworkCache,
) -> MediaState {
    let current_app = manager
        .GetCurrentSession()
        .ok()
        .and_then(|s| s.SourceAppUserModelId().ok())
        .map(|h| h.to_string_lossy());

    let Ok(list) = manager.GetSessions() else {
        return MediaState::no_session("No active media session");
    };

    let count = list.Size().unwrap_or(0);
    if count == 0 {
        return MediaState::no_session("No active media session");
    }

    let mut sessions = Vec::with_capacity(count as usize);
    let mut chosen: Option<(String, GlobalSystemMediaTransportControlsSession)> = None;

    for idx in 0..count {
        let Ok(session) = list.GetAt(idx) else {
            continue;
        };
        let app_id = session
            .SourceAppUserModelId()
            .map(|h| h.to_string_lossy())
            .unwrap_or_default();
        let session_id = format!("{idx}:{app_id}");

        let playback_status = session
            .GetPlaybackInfo()
            .and_then(|info| info.PlaybackStatus())
            .map(map_playback_status)
            .unwrap_or(PlaybackStatus::Unknown);

        let props = session
            .TryGetMediaPropertiesAsync()
            .and_then(|op| op.join())
            .ok();
        let title = props
            .as_ref()
            .and_then(|p| p.Title().ok())
            .map(|h| h.to_string_lossy())
            .unwrap_or_default();
        let artist = props
            .as_ref()
            .and_then(|p| p.Artist().ok())
            .map(|h| h.to_string_lossy())
            .unwrap_or_default();
        let album = props
            .as_ref()
            .and_then(|p| p.AlbumTitle().ok())
            .map(|h| h.to_string_lossy())
            .unwrap_or_default();

        let is_current = current_app.as_deref() == Some(app_id.as_str());
        let info = MediaSessionInfo {
            session_id: session_id.clone(),
            app_id: app_id.clone(),
            title,
            artist,
            album,
            playback_status,
            is_current,
        };

        let is_exact_preferred = preferred_session_id == Some(session_id.as_str());
        let is_preferred = preferred_session_id
            .is_some_and(|pref| matches_preferred_session(&session_id, &app_id, pref));
        if is_exact_preferred || is_preferred || (chosen.is_none() && is_current) {
            chosen = Some((session_id, session));
        }

        sessions.push(info);
    }

    // Fallback to first available session if current wasn't matched
    if chosen.is_none() {
        if let Ok(first) = list.GetAt(0) {
            let sid = sessions
                .first()
                .map(|s| s.session_id.clone())
                .unwrap_or_else(|| "0:".into());
            chosen = Some((sid, first));
        }
    }

    let Some((chosen_id, chosen_session)) = chosen else {
        return MediaState::no_session("No active Windows media session detected.");
    };

    let active_info = sessions.iter().find(|s| s.session_id == chosen_id).cloned();

    let capabilities = read_capabilities(&chosen_session);
    let playback_rate = read_playback_rate(&chosen_session);
    let is_playing = active_info
        .as_ref()
        .is_some_and(|s| s.playback_status == PlaybackStatus::Playing);
    let (position_secs, duration_secs) = read_timeline(&chosen_session, is_playing, playback_rate);
    let track_key = active_info
        .as_ref()
        .map(|info| {
            format!(
                "{}::{}::{}::{}::{}",
                chosen_id, info.app_id, info.title, info.artist, info.album
            )
        })
        .unwrap_or_else(|| chosen_id.clone());
    let artwork_data_url = artwork_cache.load_for_track(&track_key, &chosen_session);

    MediaState {
        availability: crate::media::MediaAvailability::Available,
        status_message: None,
        active_session: active_info,
        sessions,
        artwork_data_url,
        position_secs,
        duration_secs,
        playback_rate: Some(playback_rate),
        capabilities,
    }
}

fn read_playback_rate(session: &GlobalSystemMediaTransportControlsSession) -> f64 {
    let raw = session
        .GetPlaybackInfo()
        .ok()
        .and_then(|info| info.PlaybackRate().ok())
        .and_then(|r| r.Value().ok());
    crate::media::clamp_playback_rate(raw)
}

fn read_capabilities(session: &GlobalSystemMediaTransportControlsSession) -> MediaCapabilities {
    let Ok(info) = session.GetPlaybackInfo() else {
        return MediaCapabilities::default();
    };
    let Ok(ctrl) = info.Controls() else {
        return MediaCapabilities::default();
    };

    let toggle = ctrl.IsPlayPauseToggleEnabled().unwrap_or(false);
    MediaCapabilities {
        can_play: ctrl.IsPlayEnabled().unwrap_or(false) || toggle,
        can_pause: ctrl.IsPauseEnabled().unwrap_or(false) || toggle,
        can_next: ctrl.IsNextEnabled().unwrap_or(false),
        can_previous: ctrl.IsPreviousEnabled().unwrap_or(false),
    }
}

fn read_timeline(
    session: &GlobalSystemMediaTransportControlsSession,
    is_playing: bool,
    playback_rate: f64,
) -> (Option<f64>, Option<f64>) {
    let Ok(tl) = session.GetTimelineProperties() else {
        return (None, None);
    };
    let start = tl.StartTime().map(|t| t.Duration).unwrap_or(0);
    let end = tl.EndTime().map(|t| t.Duration).unwrap_or(0);
    let pos = tl.Position().map(|t| t.Duration).unwrap_or(0);

    if end <= start {
        return (None, None);
    }

    // WinRT TimeSpan uses 100-nanosecond ticks
    const TICKS_PER_SEC: f64 = 10_000_000.0;
    // Offset between Windows FILETIME epoch (1601-01-01) and Unix epoch (1970-01-01) in 100ns ticks
    const FILETIME_UNIX_EPOCH_TICKS: i64 = 116_444_736_000_000_000;

    let duration_secs = ((end - start) as f64 / TICKS_PER_SEC).max(0.0);
    let base_position_secs = ((pos - start) as f64 / TICKS_PER_SEC).clamp(0.0, duration_secs);

    let age_secs = tl
        .LastUpdatedTime()
        .ok()
        .and_then(|dt| {
            let now_unix_ticks = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .ok()?
                .as_nanos()
                / 100;
            let now_filetime_ticks =
                i64::try_from(now_unix_ticks).ok()? + FILETIME_UNIX_EPOCH_TICKS;
            let delta_ticks = now_filetime_ticks - dt.UniversalTime;
            Some(delta_ticks as f64 / TICKS_PER_SEC)
        })
        .unwrap_or(0.0);

    let position_secs = crate::media::interpolate_smtc_position(
        base_position_secs,
        duration_secs,
        is_playing,
        playback_rate,
        age_secs,
    );
    (Some(position_secs), Some(duration_secs))
}

fn read_artwork(session: &GlobalSystemMediaTransportControlsSession) -> Option<String> {
    let props = session.TryGetMediaPropertiesAsync().ok()?.join().ok()?;
    let thumb_ref = props.Thumbnail().ok()?;
    let stream = thumb_ref.OpenReadAsync().ok()?.join().ok()?;
    let size_u64 = stream.Size().ok()?;
    if size_u64 == 0 || size_u64 > MAX_ARTWORK_BYTES as u64 {
        return None;
    }

    let size = size_u64 as u32;
    let mime = stream
        .ContentType()
        .map(|h| h.to_string_lossy())
        .unwrap_or_else(|_| "image/png".to_string());
    if !mime.starts_with("image/") {
        return None;
    }

    let input = stream.GetInputStreamAt(0).ok()?;
    let reader = DataReader::CreateDataReader(&input).ok()?;
    let loaded = reader.LoadAsync(size).ok()?.join().ok()?;
    if loaded == 0 {
        return None;
    }

    let mut bytes = vec![0u8; loaded as usize];
    reader.ReadBytes(&mut bytes).ok()?;
    let _ = reader.Close();

    let encoded = base64::engine::general_purpose::STANDARD.encode(&bytes);
    Some(format!("data:{mime};base64,{encoded}"))
}

fn map_playback_status(
    status: GlobalSystemMediaTransportControlsSessionPlaybackStatus,
) -> PlaybackStatus {
    match status {
        GlobalSystemMediaTransportControlsSessionPlaybackStatus::Closed => PlaybackStatus::Closed,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus::Opened => PlaybackStatus::Opened,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus::Changing => {
            PlaybackStatus::Changing
        }
        GlobalSystemMediaTransportControlsSessionPlaybackStatus::Stopped => PlaybackStatus::Stopped,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing => PlaybackStatus::Playing,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus::Paused => PlaybackStatus::Paused,
        _ => PlaybackStatus::Unknown,
    }
}

#[cfg(test)]
mod tests {
    use super::matches_preferred_session;

    #[test]
    fn matches_preferred_session_across_index_shifts() {
        assert!(matches_preferred_session(
            "0:Spotify.exe",
            "Spotify.exe",
            "0:Spotify.exe"
        ));
        assert!(matches_preferred_session(
            "0:Spotify.exe",
            "Spotify.exe",
            "2:Spotify.exe"
        ));
        assert!(matches_preferred_session(
            "1:Spotify.exe",
            "Spotify.exe",
            "Spotify.exe"
        ));
        assert!(!matches_preferred_session(
            "0:msedge.exe",
            "msedge.exe",
            "1:Spotify.exe"
        ));
    }
}
