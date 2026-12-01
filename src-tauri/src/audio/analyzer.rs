use rustfft::{num_complex::Complex, FftPlanner};
use serde::{Deserialize, Serialize};
use std::f32::consts::PI;

pub const FFT_WINDOW_SIZE: usize = 1024;
pub const WAVEFORM_POINTS: usize = 64;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioFeatures {
    pub rms: f32,
    pub peak: f32,
    pub bass: f32,
    pub mid: f32,
    pub high: f32,
    pub waveform: Vec<f32>,
    pub timestamp_ms: u64,
}

impl AudioFeatures {
    pub fn silence(timestamp_ms: u64) -> Self {
        Self {
            rms: 0.0,
            peak: 0.0,
            bass: 0.0,
            mid: 0.0,
            high: 0.0,
            waveform: vec![0.0; WAVEFORM_POINTS],
            timestamp_ms,
        }
    }
}

/// Real-time local FFT analyzer that discards sample buffers immediately after extracting features.
pub struct SpectrumAnalyzer {
    planner: FftPlanner<f32>,
    hann_window: Vec<f32>,
    fft_scratch: Vec<Complex<f32>>,
    smoothed_rms: f32,
    smoothed_bass: f32,
    smoothed_mid: f32,
    smoothed_high: f32,
}

impl SpectrumAnalyzer {
    pub fn new() -> Self {
        let hann_window = (0..FFT_WINDOW_SIZE)
            .map(|i| 0.5 * (1.0 - (2.0 * PI * i as f32 / (FFT_WINDOW_SIZE - 1) as f32).cos()))
            .collect();

        Self {
            planner: FftPlanner::new(),
            hann_window,
            fft_scratch: vec![Complex::new(0.0, 0.0); FFT_WINDOW_SIZE],
            smoothed_rms: 0.0,
            smoothed_bass: 0.0,
            smoothed_mid: 0.0,
            smoothed_high: 0.0,
        }
    }

    pub fn reset(&mut self) {
        self.smoothed_rms = 0.0;
        self.smoothed_bass = 0.0;
        self.smoothed_mid = 0.0;
        self.smoothed_high = 0.0;
    }

    /// Analyze mono f32 samples at `sample_rate` and immediately drop all raw sample references.
    pub fn analyze_mono(
        &mut self,
        samples: &[f32],
        sample_rate: u32,
        sensitivity: f32,
        timestamp_ms: u64,
    ) -> AudioFeatures {
        if samples.is_empty() || sample_rate == 0 {
            return self.decay_to_silence(timestamp_ms);
        }

        let gain = sensitivity.clamp(0.2, 3.0);
        let mut sum_sq = 0.0_f32;
        let mut peak = 0.0_f32;

        for &sample in samples {
            let abs = sample.abs();
            if abs > peak {
                peak = abs;
            }
            sum_sq += sample * sample;
        }

        let raw_rms = ((sum_sq / samples.len() as f32).sqrt() * gain * 3.0).clamp(0.0, 1.0);
        let raw_peak = (peak * gain * 1.15).clamp(0.0, 1.0);

        // Downsample waveform envelope to WAVEFORM_POINTS
        let waveform = downsample_waveform(samples, gain);

        // Populate FFT window from trailing samples (zero-padded if shorter)
        let offset = samples.len().saturating_sub(FFT_WINDOW_SIZE);
        let window_slice = &samples[offset..];
        for (i, slot) in self.fft_scratch.iter_mut().enumerate() {
            let s = window_slice.get(i).copied().unwrap_or(0.0);
            *slot = Complex::new(s * self.hann_window[i], 0.0);
        }

        let fft = self.planner.plan_fft_forward(FFT_WINDOW_SIZE);
        fft.process(&mut self.fft_scratch);

        let bin_hz = sample_rate as f32 / FFT_WINDOW_SIZE as f32;
        let half = FFT_WINDOW_SIZE / 2;

        let bass_raw = band_energy(&self.fft_scratch[..half], bin_hz, 20.0, 250.0, gain * 0.34);
        let mid_raw = band_energy(
            &self.fft_scratch[..half],
            bin_hz,
            250.0,
            2500.0,
            gain * 0.56,
        );
        let high_raw = band_energy(
            &self.fft_scratch[..half],
            bin_hz,
            2500.0,
            16000.0,
            gain * 0.92,
        );

        self.smoothed_rms = smooth_level(self.smoothed_rms, raw_rms);
        self.smoothed_bass = smooth_level(self.smoothed_bass, bass_raw);
        self.smoothed_mid = smooth_level(self.smoothed_mid, mid_raw);
        self.smoothed_high = smooth_level(self.smoothed_high, high_raw);

        AudioFeatures {
            rms: self.smoothed_rms,
            peak: raw_peak,
            bass: self.smoothed_bass,
            mid: self.smoothed_mid,
            high: self.smoothed_high,
            waveform,
            timestamp_ms,
        }
    }

    fn decay_to_silence(&mut self, timestamp_ms: u64) -> AudioFeatures {
        self.smoothed_rms *= 0.72;
        self.smoothed_bass *= 0.72;
        self.smoothed_mid *= 0.72;
        self.smoothed_high *= 0.72;
        AudioFeatures {
            rms: if self.smoothed_rms < 0.002 {
                0.0
            } else {
                self.smoothed_rms
            },
            peak: 0.0,
            bass: if self.smoothed_bass < 0.002 {
                0.0
            } else {
                self.smoothed_bass
            },
            mid: if self.smoothed_mid < 0.002 {
                0.0
            } else {
                self.smoothed_mid
            },
            high: if self.smoothed_high < 0.002 {
                0.0
            } else {
                self.smoothed_high
            },
            waveform: vec![0.0; WAVEFORM_POINTS],
            timestamp_ms,
        }
    }
}

impl Default for SpectrumAnalyzer {
    fn default() -> Self {
        Self::new()
    }
}

fn band_energy(bins: &[Complex<f32>], bin_hz: f32, low_hz: f32, high_hz: f32, scale: f32) -> f32 {
    let start = ((low_hz / bin_hz).floor() as usize).max(1);
    let end = ((high_hz / bin_hz).ceil() as usize).min(bins.len().saturating_sub(1));
    if start > end {
        return 0.0;
    }

    let mut total = 0.0_f32;
    let count = (end - start + 1) as f32;
    for bin in &bins[start..=end] {
        total += bin.norm();
    }
    let normalized = (total / count) * scale / (FFT_WINDOW_SIZE as f32).sqrt();
    // Perceptual root compression keeps everyday system volume visibly dynamic without clipping loud tracks
    normalized.max(0.0).sqrt().clamp(0.0, 1.0)
}

fn smooth_level(prev: f32, next: f32) -> f32 {
    // Fast attack, smooth release
    let alpha = if next > prev { 0.55 } else { 0.25 };
    (prev + (next - prev) * alpha).clamp(0.0, 1.0)
}

fn downsample_waveform(samples: &[f32], gain: f32) -> Vec<f32> {
    if samples.is_empty() {
        return vec![0.0; WAVEFORM_POINTS];
    }
    let step = (samples.len() as f32 / WAVEFORM_POINTS as f32).max(1.0);
    (0..WAVEFORM_POINTS)
        .map(|i| {
            let idx = ((i as f32 * step) as usize).min(samples.len() - 1);
            (samples[idx] * gain).clamp(-1.0, 1.0)
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sine_wave(freq_hz: f32, sample_rate: u32, len: usize) -> Vec<f32> {
        (0..len)
            .map(|i| (2.0 * PI * freq_hz * (i as f32 / sample_rate as f32)).sin() * 0.6)
            .collect()
    }

    #[test]
    fn separates_bass_mid_and_high_frequencies() {
        let sr = 48_000;
        let mut analyzer = SpectrumAnalyzer::new();

        let bass_sig = sine_wave(90.0, sr, FFT_WINDOW_SIZE);
        let bass_feat = analyzer.analyze_mono(&bass_sig, sr, 1.2, 100);
        assert!(bass_feat.bass > bass_feat.mid && bass_feat.bass > bass_feat.high);
        assert!(bass_feat.rms > 0.1);
        assert_eq!(bass_feat.waveform.len(), WAVEFORM_POINTS);

        analyzer.reset();
        let mid_sig = sine_wave(1000.0, sr, FFT_WINDOW_SIZE);
        let mid_feat = analyzer.analyze_mono(&mid_sig, sr, 1.2, 200);
        assert!(mid_feat.mid > mid_feat.bass && mid_feat.mid > mid_feat.high);

        analyzer.reset();
        let high_sig = sine_wave(6000.0, sr, FFT_WINDOW_SIZE);
        let high_feat = analyzer.analyze_mono(&high_sig, sr, 1.2, 300);
        assert!(high_feat.high > high_feat.bass && high_feat.high > high_feat.mid);
    }

    #[test]
    fn silence_returns_zero_features() {
        let mut analyzer = SpectrumAnalyzer::new();
        let silent = vec![0.0_f32; FFT_WINDOW_SIZE];
        let feat = analyzer.analyze_mono(&silent, 48_000, 1.0, 400);
        assert_eq!(feat.rms, 0.0);
        assert_eq!(feat.bass, 0.0);
        assert_eq!(feat.mid, 0.0);
        assert_eq!(feat.high, 0.0);
    }
}
