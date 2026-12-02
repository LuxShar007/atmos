use crate::audio::{
    AudioFeatures, AudioOutputDevice, PulseConfig, PulseState, PulseStatus, SpectrumAnalyzer,
};
use std::collections::VecDeque;
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc, Mutex,
};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use wasapi::{
    initialize_mta, DeviceEnumerator, Direction, Role, SampleType, StreamMode, WaveFormat,
};

struct ActiveCaptureHandle {
    stop_flag: Arc<AtomicBool>,
    join_handle: Option<JoinHandle<()>>,
}

pub struct WindowsAudioEngine {
    state: Arc<Mutex<PulseState>>,
    capture: Mutex<Option<ActiveCaptureHandle>>,
    on_features: Arc<dyn Fn(AudioFeatures) + Send + Sync>,
    on_state: Arc<dyn Fn(PulseState) + Send + Sync>,
}

impl WindowsAudioEngine {
    pub fn new(
        on_features: Arc<dyn Fn(AudioFeatures) + Send + Sync>,
        on_state: Arc<dyn Fn(PulseState) + Send + Sync>,
    ) -> Self {
        let devices = enumerate_output_devices().unwrap_or_default();
        let initial = PulseState {
            status: PulseStatus::Disabled,
            config: PulseConfig::default(), // Explicitly disabled on startup
            active_device_name: None,
            message: Some("Audio capture off".into()),
            devices,
        };

        Self {
            state: Arc::new(Mutex::new(initial)),
            capture: Mutex::new(None),
            on_features,
            on_state,
        }
    }

    pub fn get_state(&self) -> PulseState {
        self.state
            .lock()
            .map(|g| g.clone())
            .unwrap_or_else(|_| PulseState {
                status: PulseStatus::Error,
                config: PulseConfig::default(),
                active_device_name: None,
                message: Some("Audio state mutex unavailable.".into()),
                devices: Vec::new(),
            })
    }

    pub fn refresh_devices(&self) -> PulseState {
        let devices = enumerate_output_devices().unwrap_or_default();
        if let Ok(mut guard) = self.state.lock() {
            guard.devices = devices;
        }
        let next = self.get_state();
        (self.on_state)(next.clone());
        next
    }

    pub fn update_config(
        &self,
        selected_device_id: Option<Option<String>>,
        sensitivity: Option<f32>,
        animation_intensity: Option<f32>,
        bass_gain: Option<f32>,
        mid_gain: Option<f32>,
        high_gain: Option<f32>,
    ) -> PulseState {
        let mut restart_needed = false;
        if let Ok(mut guard) = self.state.lock() {
            if let Some(dev_opt) = selected_device_id {
                if guard.config.selected_device_id != dev_opt {
                    guard.config.selected_device_id = dev_opt;
                    restart_needed = guard.config.enabled;
                }
            }
            if let Some(sens) = sensitivity {
                guard.config.sensitivity = sens.clamp(0.25, 3.0);
            }
            if let Some(anim) = animation_intensity {
                guard.config.animation_intensity = anim.clamp(0.2, 1.5);
            }
            if let Some(bg) = bass_gain {
                guard.config.bass_gain = bg.clamp(0.0, 2.0);
            }
            if let Some(mg) = mid_gain {
                guard.config.mid_gain = mg.clamp(0.0, 2.0);
            }
            if let Some(hg) = high_gain {
                guard.config.high_gain = hg.clamp(0.0, 2.0);
            }
        }

        if restart_needed {
            return self.set_enabled(true);
        }

        let next = self.get_state();
        (self.on_state)(next.clone());
        next
    }

    pub fn set_enabled(&self, enabled: bool) -> PulseState {
        self.stop_capture_internal();

        if !enabled {
            if let Ok(mut guard) = self.state.lock() {
                guard.config.enabled = false;
                guard.status = PulseStatus::Disabled;
                guard.active_device_name = None;
                guard.message = Some("Audio capture off".into());
            }
            let next = self.get_state();
            (self.on_state)(next.clone());
            return next;
        }

        let devices = enumerate_output_devices().unwrap_or_default();
        let selected_id = self
            .state
            .lock()
            .ok()
            .and_then(|g| g.config.selected_device_id.clone());

        if let Ok(mut guard) = self.state.lock() {
            guard.config.enabled = true;
            guard.status = PulseStatus::Starting;
            guard.devices = devices;
            guard.message = Some("Starting Windows WASAPI loopback capture...".into());
        }
        (self.on_state)(self.get_state());

        let stop_flag = Arc::new(AtomicBool::new(false));
        let stop_worker = Arc::clone(&stop_flag);
        let state_arc = Arc::clone(&self.state);
        let on_features = Arc::clone(&self.on_features);
        let on_state = Arc::clone(&self.on_state);

        let handle = thread::Builder::new()
            .name("atmos-wasapi-loopback".into())
            .spawn(move || {
                run_loopback_worker(selected_id, stop_worker, state_arc, on_features, on_state);
            })
            .ok();

        if let Ok(mut cap) = self.capture.lock() {
            *cap = Some(ActiveCaptureHandle {
                stop_flag,
                join_handle: handle,
            });
        }

        self.get_state()
    }

    pub fn shutdown(&self) {
        self.stop_capture_internal();
        if let Ok(mut guard) = self.state.lock() {
            guard.config.enabled = false;
            guard.status = PulseStatus::Disabled;
            guard.active_device_name = None;
        }
    }

    pub fn status_summary(&self) -> String {
        let state = self.get_state();
        match state.status {
            PulseStatus::Disabled => "Disabled".into(),
            PulseStatus::Starting => "Starting".into(),
            PulseStatus::Active => state.active_device_name.unwrap_or_else(|| "Active".into()),
            PulseStatus::Unavailable => state.message.unwrap_or_else(|| "Unavailable".into()),
            PulseStatus::Error => state.message.unwrap_or_else(|| "Error".into()),
        }
    }

    fn stop_capture_internal(&self) {
        if let Ok(mut cap) = self.capture.lock() {
            if let Some(mut handle) = cap.take() {
                handle.stop_flag.store(true, Ordering::SeqCst);
                if let Some(join) = handle.join_handle.take() {
                    let _ = join.join();
                }
            }
        }
    }
}

pub fn enumerate_output_devices() -> Result<Vec<AudioOutputDevice>, String> {
    let _ = initialize_mta();
    let enumerator = DeviceEnumerator::new().map_err(|e| format!("WASAPI enumerator: {e}"))?;

    let default_id = enumerator
        .get_default_device_for_role(Direction::Render, Role::Multimedia)
        .ok()
        .and_then(|d| d.get_id().ok());

    let collection = enumerator
        .get_device_collection(Direction::Render)
        .map_err(|e| format!("WASAPI device collection: {e}"))?;

    let mut devices = Vec::new();
    for item in &collection {
        let Ok(dev) = item else { continue };
        let Ok(id) = dev.get_id() else { continue };
        let name = dev
            .get_friendlyname()
            .unwrap_or_else(|_| "Audio Output Device".into());
        devices.push(AudioOutputDevice {
            is_default: default_id.as_deref() == Some(id.as_str()),
            id,
            name,
        });
    }

    Ok(devices)
}

fn run_loopback_worker(
    selected_device_id: Option<String>,
    stop_flag: Arc<AtomicBool>,
    state: Arc<Mutex<PulseState>>,
    on_features: Arc<dyn Fn(AudioFeatures) + Send + Sync>,
    on_state: Arc<dyn Fn(PulseState) + Send + Sync>,
) {
    let _ = initialize_mta();

    let setup_result = (|| -> Result<_, String> {
        let enumerator = DeviceEnumerator::new().map_err(|e| format!("WASAPI enumerator: {e}"))?;
        let device = if let Some(ref dev_id) = selected_device_id {
            enumerator
                .get_device(dev_id)
                .map_err(|e| format!("Selected audio endpoint unavailable: {e}"))?
        } else {
            enumerator
                .get_default_device_for_role(Direction::Render, Role::Multimedia)
                .map_err(|e| format!("Default playback endpoint unavailable: {e}"))?
        };

        let friendly_name = device
            .get_friendlyname()
            .unwrap_or_else(|_| "System Output".into());

        let mut audio_client = device
            .get_iaudioclient()
            .map_err(|e| format!("Activate IAudioClient failed: {e}"))?;

        let mut mix_format = audio_client
            .get_mixformat()
            .map_err(|e| format!("Query mix format failed: {e}"))?;

        let (def_period, _) = audio_client
            .get_device_period()
            .map_err(|e| format!("Query device period failed: {e}"))?;

        let buffer_hns = def_period.max(200_000);
        // Enable autoconvert for shared loopback so multi-channel / Bluetooth formats convert cleanly
        if audio_client
            .initialize_client(
                &mix_format,
                Direction::Capture,
                StreamMode::PollingShared {
                    autoconvert: true,
                    buffer_duration_hns: buffer_hns,
                },
                None,
            )
            .is_err()
        {
            let fallback_fmt = WaveFormat::new(
                32,
                32,
                SampleType::Float,
                mix_format.get_samplespersec() as usize,
                2,
                None,
            );
            audio_client = device
                .get_iaudioclient()
                .map_err(|e| format!("Re-activate IAudioClient failed: {e}"))?;
            audio_client
                .initialize_client(
                    &fallback_fmt,
                    Direction::Capture,
                    StreamMode::PollingShared {
                        autoconvert: true,
                        buffer_duration_hns: buffer_hns,
                    },
                    None,
                )
                .map_err(|e| format!("Initialize WASAPI loopback failed: {e}"))?;
            mix_format = fallback_fmt;
        }

        let capture_client = audio_client
            .get_audiocaptureclient()
            .map_err(|e| format!("Get IAudioCaptureClient failed: {e}"))?;

        audio_client
            .start_stream()
            .map_err(|e| format!("Start WASAPI loopback stream failed: {e}"))?;

        Ok((friendly_name, audio_client, capture_client, mix_format))
    })();

    let (device_name, audio_client, capture_client, mix_format) = match setup_result {
        Ok(tuple) => tuple,
        Err(err_msg) => {
            if let Ok(mut guard) = state.lock() {
                guard.config.enabled = false;
                guard.status = PulseStatus::Error;
                guard.active_device_name = None;
                guard.message = Some(err_msg);
            }
            if let Ok(s) = state.lock().map(|g| g.clone()) {
                on_state(s);
            }
            return;
        }
    };

    if let Ok(mut guard) = state.lock() {
        guard.status = PulseStatus::Active;
        guard.active_device_name = Some(device_name.clone());
        guard.message = None;
    }
    if let Ok(s) = state.lock().map(|g| g.clone()) {
        on_state(s);
    }

    let sample_rate = mix_format.get_samplespersec();
    let channels = mix_format.get_nchannels() as usize;
    let bits_per_sample = mix_format.get_bitspersample();
    let sample_type = mix_format.get_subformat().unwrap_or(SampleType::Float);
    let block_align = mix_format.get_blockalign() as usize;

    let mut raw_deque: VecDeque<u8> = VecDeque::with_capacity(block_align * 4096);
    let mut mono_scratch: Vec<f32> = Vec::with_capacity(2048);
    let mut analyzer = SpectrumAnalyzer::new();
    let mut last_emit = Instant::now();
    let mut consecutive_errors: u8 = 0;
    let mut device_disconnected = false;

    while !stop_flag.load(Ordering::SeqCst) {
        loop {
            match capture_client.get_next_packet_size() {
                Ok(Some(0)) | Ok(None) => {
                    consecutive_errors = 0;
                    break;
                }
                Ok(Some(_packet_frames)) => {
                    consecutive_errors = 0;
                    if capture_client
                        .read_from_device_to_deque(&mut raw_deque)
                        .is_err()
                    {
                        consecutive_errors = consecutive_errors.saturating_add(1);
                        break;
                    }
                    // Keep bounded backlog so raw audio never accumulates
                    let max_bytes = block_align.max(1) * 2048;
                    if raw_deque.len() > max_bytes {
                        let excess = raw_deque.len() - max_bytes;
                        raw_deque.drain(..excess);
                    }
                }
                Err(_) => {
                    consecutive_errors = consecutive_errors.saturating_add(1);
                    break;
                }
            }
        }

        if consecutive_errors >= 3 {
            device_disconnected = true;
            break;
        }

        if last_emit.elapsed() >= Duration::from_millis(24) {
            last_emit = Instant::now();
            let sensitivity = state.lock().map(|g| g.config.sensitivity).unwrap_or(1.0);

            mono_scratch.clear();
            if !raw_deque.is_empty() {
                decode_to_mono(
                    &mut raw_deque,
                    &mut mono_scratch,
                    channels,
                    bits_per_sample,
                    sample_type,
                    &mix_format,
                );
            }

            let features =
                analyzer.analyze_mono(&mono_scratch, sample_rate, sensitivity, now_millis());

            // Immediately overwrite and clear raw buffers after feature extraction
            mono_scratch.fill(0.0);
            mono_scratch.clear();
            raw_deque.clear();

            on_features(features);
        }

        thread::sleep(Duration::from_millis(12));
    }

    let _ = audio_client.stop_stream();
    mono_scratch.fill(0.0);
    raw_deque.clear();

    if device_disconnected && !stop_flag.load(Ordering::SeqCst) {
        if let Ok(mut guard) = state.lock() {
            guard.config.enabled = false;
            guard.status = PulseStatus::Unavailable;
            guard.active_device_name = None;
            guard.devices = enumerate_output_devices().unwrap_or_default();
            guard.message = Some(
                "Audio output device disconnected or switched. Re-enable Pulse to resume.".into(),
            );
        }
        if let Ok(s) = state.lock().map(|g| g.clone()) {
            on_state(s);
        }
    }
}

fn decode_to_mono(
    raw_deque: &mut VecDeque<u8>,
    out_mono: &mut Vec<f32>,
    channels: usize,
    bits_per_sample: u16,
    sample_type: SampleType,
    wave_fmt: &WaveFormat,
) {
    let block_align = (wave_fmt.get_blockalign() as usize).max(1);
    let channels = channels.max(1);
    let bytes_per_sample = (bits_per_sample as usize / 8).max(1);
    let slice = raw_deque.make_contiguous();
    let frame_count = slice.len() / block_align;

    for frame_idx in 0..frame_count {
        let frame_start = frame_idx * block_align;
        let mut sum = 0.0_f32;

        for ch in 0..channels {
            let offset = frame_start + ch * bytes_per_sample;
            if offset + bytes_per_sample > slice.len() {
                break;
            }
            let sample = match (sample_type, bits_per_sample) {
                (SampleType::Float, 32) => f32::from_le_bytes([
                    slice[offset],
                    slice[offset + 1],
                    slice[offset + 2],
                    slice[offset + 3],
                ]),
                (SampleType::Int, 16) => {
                    i16::from_le_bytes([slice[offset], slice[offset + 1]]) as f32 / 32768.0
                }
                (SampleType::Int, 24) => {
                    let b0 = slice[offset] as i32;
                    let b1 = (slice[offset + 1] as i32) << 8;
                    let b2 = ((slice[offset + 2] as i8) as i32) << 16;
                    (b0 | b1 | b2) as f32 / 8_388_608.0
                }
                (SampleType::Int, 32) => {
                    i32::from_le_bytes([
                        slice[offset],
                        slice[offset + 1],
                        slice[offset + 2],
                        slice[offset + 3],
                    ]) as f32
                        / 2_147_483_648.0
                }
                _ => 0.0,
            };
            sum += sample;
        }

        out_mono.push((sum / channels as f32).clamp(-1.0, 1.0));
    }

    // Zero raw bytes before draining
    slice.fill(0);
    raw_deque.clear();
}

fn now_millis() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn audio_engine_starts_disabled_and_enumerates_without_panic() {
        let engine = WindowsAudioEngine::new(Arc::new(|_| {}), Arc::new(|_| {}));
        let state = engine.get_state();
        assert!(!state.config.enabled);
        assert_eq!(state.status, PulseStatus::Disabled);
        let refreshed = engine.refresh_devices();
        assert!(!refreshed.config.enabled);
    }
}
