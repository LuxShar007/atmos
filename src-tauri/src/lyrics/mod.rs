use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrackLyricsRecord {
    pub track_key: String,
    pub title: String,
    pub artist: String,
    pub raw_lrc: String,
    pub source: String,
    pub offset_ms: i32,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrackLyricsLookupResult {
    pub record: Option<TrackLyricsRecord>,
    pub message: Option<String>,
}

pub fn normalize_track_key(title: &str, artist: &str) -> String {
    let clean = |s: &str| -> String {
        s.to_lowercase()
            .chars()
            .map(|c| if c.is_alphanumeric() { c } else { ' ' })
            .collect::<String>()
            .split_whitespace()
            .collect::<Vec<_>>()
            .join(" ")
    };
    let t = clean(title);
    let a = clean(artist);
    if a.is_empty() {
        t
    } else {
        format!("{a}::{t}")
    }
}

pub fn scan_local_lrc_for_track(
    dirs: &[PathBuf],
    title: &str,
    artist: &str,
) -> Option<(String, String)> {
    let norm_title = normalize_filename_token(title);
    if norm_title.is_empty() {
        return None;
    }
    let norm_artist = normalize_filename_token(artist);

    let mut candidates = Vec::new();
    if !norm_artist.is_empty() {
        candidates.push(format!("{norm_artist} {norm_title}"));
        candidates.push(format!("{norm_title} {norm_artist}"));
    }
    candidates.push(norm_title);

    for dir in dirs {
        if !dir.is_dir() {
            continue;
        }
        let Ok(entries) = std::fs::read_dir(dir) else {
            continue;
        };
        for entry in entries.flatten() {
            let path = entry.path();
            if !path.is_file() {
                continue;
            }
            let ext = path
                .extension()
                .and_then(|e| e.to_str())
                .map(|s| s.to_ascii_lowercase())
                .unwrap_or_default();
            if ext != "lrc" && ext != "txt" {
                continue;
            }
            let stem = path
                .file_stem()
                .and_then(|s| s.to_str())
                .map(normalize_filename_token)
                .unwrap_or_default();
            if candidates.iter().any(|cand| cand == &stem) {
                if let Ok(content) = std::fs::read_to_string(&path) {
                    if !content.trim().is_empty() {
                        return Some((content, format!("local:{}", path.display())));
                    }
                }
            }
        }
    }
    None
}

fn normalize_filename_token(raw: &str) -> String {
    raw.to_lowercase()
        .chars()
        .map(|c| if c.is_alphanumeric() { c } else { ' ' })
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

pub fn default_music_search_dirs(app_lyrics_dir: PathBuf) -> Vec<PathBuf> {
    let mut dirs = vec![app_lyrics_dir];
    if let Ok(home) = std::env::var("USERPROFILE") {
        let music = Path::new(&home).join("Music");
        dirs.push(music.join("Lyrics"));
        dirs.push(music);
    }
    dirs
}

#[derive(Debug, Deserialize)]
struct LyricsFileDocument {
    version: Option<String>,
    lines: Option<Vec<LyricsFileLine>>,
}

#[derive(Debug, Deserialize)]
struct LyricsFileLine {
    text: String,
    start_ms: i64,
    end_ms: Option<i64>,
    #[serde(default)]
    words: Vec<LyricsFileWord>,
}

#[derive(Debug, Deserialize)]
struct LyricsFileWord {
    text: String,
    start_ms: i64,
    end_ms: Option<i64>,
}

fn format_lrc_timestamp(ms: i64) -> String {
    let safe_ms = ms.max(0);
    let minutes = safe_ms / 60_000;
    let seconds = (safe_ms % 60_000) / 1_000;
    let milliseconds = safe_ms % 1_000;
    format!("{minutes:02}:{seconds:02}.{milliseconds:03}")
}

fn format_lrc_tag(ms: i64, left: char, right: char) -> String {
    format!("{left}{}{right}", format_lrc_timestamp(ms))
}

fn format_word_end_tag(ms: i64) -> String {
    format!("<end:{}>", format_lrc_timestamp(ms))
}

fn format_line_end_tag(ms: i64) -> String {
    format!("[line-end:{}]", format_lrc_timestamp(ms))
}

/// Convert LRCLIB's structured Lyricsfile YAML into enhanced LRC so the existing
/// renderer can display exact word start times. A line-only Lyricsfile remains
/// line-synced; no word timestamps are fabricated.
pub fn lyricsfile_to_lrc(raw: &str) -> Option<String> {
    if raw.trim().is_empty() || raw.len() > 512 * 1024 {
        return None;
    }

    let document: LyricsFileDocument = serde_yaml_ng::from_str(raw).ok()?;
    if document.version.as_deref() != Some("1.0") {
        return None;
    }

    let mut lines = document.lines.unwrap_or_default();
    lines.retain(|line| line.start_ms >= 0 && !line.text.trim().is_empty());
    lines.sort_by_key(|line| line.start_ms);
    if lines.is_empty() {
        return None;
    }

    let mut output = String::with_capacity(raw.len().min(128 * 1024));
    for line in lines {
        output.push_str(&format_lrc_tag(line.start_ms, '[', ']'));

        let line_end_ms = line.end_ms.filter(|end| *end > line.start_ms);
        let mut words: Vec<_> = line
            .words
            .into_iter()
            .filter(|word| word.start_ms >= 0 && !word.text.is_empty())
            .collect();
        words.sort_by_key(|word| word.start_ms);

        if words.is_empty() {
            output.push_str(&line.text);
        } else {
            let word_count = words.len();
            for (index, word) in words.into_iter().enumerate() {
                output.push_str(&format_lrc_tag(word.start_ms, '<', '>'));
                output.push_str(&word.text);
                let word_end_ms = word
                    .end_ms
                    .filter(|end| *end > word.start_ms)
                    .or_else(|| (index + 1 == word_count).then_some(line_end_ms).flatten());
                if let Some(end_ms) = word_end_ms {
                    output.push_str(&format_word_end_tag(end_ms));
                }
            }
        }
        if let Some(end_ms) = line_end_ms {
            output.push_str(&format_line_end_tag(end_ms));
        }
        output.push('\n');
    }

    Some(output)
}

pub fn parse_lrclib_payload(body: &str) -> Option<(String, &'static str)> {
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct LrcLibResponse {
        lyricsfile: Option<String>,
        synced_lyrics: Option<String>,
        plain_lyrics: Option<String>,
    }

    let parsed: LrcLibResponse = serde_json::from_str(body).ok()?;
    if let Some(lyricsfile) = parsed.lyricsfile {
        if let Some(converted) = lyricsfile_to_lrc(&lyricsfile) {
            return Some((converted, "lrclib-lyricsfile"));
        }
    }
    if let Some(synced) = parsed.synced_lyrics {
        if !synced.trim().is_empty() {
            return Some((synced, "lrclib-synced"));
        }
    }
    if let Some(plain) = parsed.plain_lyrics {
        if !plain.trim().is_empty() {
            return Some((plain, "lrclib-plain"));
        }
    }
    None
}

/// Parses an LRCLIB `/api/search` array response, preferring synced lyrics
/// whose duration is closest to `target_duration_secs`.
fn normalize_lookup_field(raw: &str) -> String {
    raw.to_lowercase()
        .chars()
        .filter(|c| c.is_alphanumeric())
        .collect()
}

fn lookup_metadata_matches(expected: &str, actual: Option<&str>) -> bool {
    let expected = normalize_lookup_field(expected);
    if expected.is_empty() {
        return true;
    }
    let Some(actual) = actual else { return false };
    let actual = normalize_lookup_field(actual);
    if actual.is_empty() {
        return false;
    }
    expected == actual
}

pub fn lyrics_has_word_timing(raw_lrc: &str) -> bool {
    raw_lrc
        .lines()
        .any(|line| line.contains("]<") || line.contains("><"))
}

fn lrclib_result_quality(raw_lrc: &str, source: &str) -> u8 {
    if lyrics_has_word_timing(raw_lrc) {
        return 4;
    }
    match source {
        "lrclib-lyricsfile" | "lrclib-synced" => 3,
        "lrclib-plain" => 1,
        _ => 0,
    }
}

pub fn parse_lrclib_get_payload(
    body: &str,
    target_duration_secs: Option<f64>,
    target_title: &str,
    target_artist: &str,
    target_album: Option<&str>,
) -> Option<(String, &'static str)> {
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct LrcLibTrackMetadata {
        track_name: Option<String>,
        artist_name: Option<String>,
        album_name: Option<String>,
        duration: Option<f64>,
    }

    let metadata: LrcLibTrackMetadata = serde_json::from_str(body).ok()?;
    if !lookup_metadata_matches(target_title, metadata.track_name.as_deref())
        || !lookup_metadata_matches(target_artist, metadata.artist_name.as_deref())
    {
        return None;
    }

    if let (Some(expected_album), Some(actual_album)) = (
        target_album.filter(|album| !album.trim().is_empty()),
        metadata.album_name.as_deref(),
    ) {
        if !lookup_metadata_matches(expected_album, Some(actual_album)) {
            return None;
        }
    }

    if let (Some(target), Some(actual)) = (
        target_duration_secs.filter(|duration| duration.is_finite() && *duration > 1.0),
        metadata.duration,
    ) {
        let tolerance = (target * 0.02).max(5.0);
        if !actual.is_finite() || (actual - target).abs() > tolerance {
            return None;
        }
    }

    parse_lrclib_payload(body)
}

pub fn parse_lrclib_search_payload(
    body: &str,
    target_duration_secs: Option<f64>,
    target_title: &str,
    target_artist: &str,
) -> Option<(String, &'static str)> {
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct LrcLibSearchItem {
        lyricsfile: Option<String>,
        synced_lyrics: Option<String>,
        plain_lyrics: Option<String>,
        duration: Option<f64>,
        track_name: Option<String>,
        artist_name: Option<String>,
    }

    let items: Vec<LrcLibSearchItem> = serde_json::from_str(body).ok()?;
    let has_any_duration = items.iter().any(|item| item.duration.is_some());
    let within_duration = |duration: Option<f64>| -> bool {
        match (duration, target_duration_secs) {
            (Some(d), Some(t)) if t > 1.0 => (d - t).abs() <= (t * 0.02).max(5.0),
            (None, Some(t)) if t > 1.0 => !has_any_duration,
            _ => true,
        }
    };
    let duration_penalty = |duration: Option<f64>| -> f64 {
        match (duration, target_duration_secs) {
            (Some(d), Some(t)) if t > 1.0 => (d - t).abs(),
            (None, Some(t)) if t > 1.0 && has_any_duration => f64::INFINITY,
            _ => 0.0,
        }
    };

    let valid_items: Vec<_> = items
        .iter()
        .filter(|item| {
            within_duration(item.duration)
                && lookup_metadata_matches(target_title, item.track_name.as_deref())
                && lookup_metadata_matches(target_artist, item.artist_name.as_deref())
        })
        .collect();

    let best_word_synced = valid_items
        .iter()
        .filter_map(|item| {
            let yaml = item.lyricsfile.as_deref()?;
            let converted = lyricsfile_to_lrc(yaml)?;
            Some((duration_penalty(item.duration), converted))
        })
        .min_by(|a, b| a.0.total_cmp(&b.0));
    if let Some((_, lyrics)) = best_word_synced {
        return Some((lyrics, "lrclib-lyricsfile"));
    }

    let best_synced = valid_items
        .iter()
        .filter_map(|item| {
            let text = item.synced_lyrics.as_deref()?.trim();
            if text.is_empty() {
                return None;
            }
            Some((duration_penalty(item.duration), text.to_string()))
        })
        .min_by(|a, b| a.0.total_cmp(&b.0));
    if let Some((_, text)) = best_synced {
        return Some((text, "lrclib-synced"));
    }

    let best_plain = valid_items
        .iter()
        .filter_map(|item| {
            let text = item.plain_lyrics.as_deref()?.trim();
            if text.is_empty() {
                return None;
            }
            Some((duration_penalty(item.duration), text.to_string()))
        })
        .min_by(|a, b| a.0.total_cmp(&b.0));

    best_plain.map(|(_, text)| (text, "lrclib-plain"))
}

fn strip_bracket_noise(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut paren_depth: usize = 0;
    let mut bracket_depth: usize = 0;
    for ch in input.chars() {
        match ch {
            '(' => paren_depth += 1,
            ')' => paren_depth = paren_depth.saturating_sub(1),
            '[' => bracket_depth += 1,
            ']' => bracket_depth = bracket_depth.saturating_sub(1),
            _ if paren_depth == 0 && bracket_depth == 0 => out.push(ch),
            _ => {}
        }
    }
    out.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// Cleans noisy browser/streaming metadata (e.g. `(Official Video)`, `[Explicit]`,
/// `(feat. ...)`, `- Topic`) so LRCLIB search matches songs across all players.
pub fn clean_track_metadata(title: &str, artist: &str) -> (String, String) {
    let mut clean_artist = strip_bracket_noise(artist);
    if let Some(stripped) = clean_artist.strip_suffix("- Topic") {
        clean_artist = stripped.trim().to_string();
    }

    let mut clean_title = strip_bracket_noise(title);
    for feat_marker in [" feat. ", " ft. ", " Feat. ", " Ft. "] {
        if let Some((head, _)) = clean_title.split_once(feat_marker) {
            clean_title = head.trim().to_string();
        }
    }

    // If artist is empty or generic (e.g. YouTube), split "Artist - Title"
    let artist_generic = clean_artist.is_empty()
        || clean_artist.eq_ignore_ascii_case("youtube")
        || clean_artist.eq_ignore_ascii_case("unknown artist");
    if artist_generic {
        if let Some((lhs, rhs)) = clean_title.split_once(" - ") {
            let l = lhs.trim();
            let r = rhs.trim();
            if !l.is_empty() && !r.is_empty() {
                clean_artist = l.to_string();
                clean_title = r.to_string();
            }
        }
    }

    (clean_title, clean_artist)
}

/// Parses LRCLIB's documented Retry-After seconds value. Missing or malformed
/// headers use a one-second safety pause, and the upper bound prevents hostile
/// or corrupted response headers from overflowing Instant arithmetic.
fn retry_after_seconds(value: Option<&str>) -> u64 {
    value
        .and_then(|raw| raw.trim().parse::<u64>().ok())
        .unwrap_or(1)
        .clamp(1, 86_400)
}

fn retry_after_jitter_ms(seconds: u64, seed: u32) -> u64 {
    let max_jitter_ms = seconds.saturating_mul(300);
    u64::from(seed) % max_jitter_ms.saturating_add(1)
}

pub fn percent_encode_query(input: &str) -> String {
    let mut out = String::with_capacity(input.len() * 2);
    for byte in input.bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(byte as char);
            }
            b' ' => out.push_str("%20"),
            _ => {
                use std::fmt::Write;
                let _ = write!(&mut out, "%{byte:02X}");
            }
        }
    }
    out
}

#[cfg(windows)]
pub fn fetch_lrclib_opt_in(
    title: &str,
    artist: &str,
    album: Option<&str>,
    duration_secs: Option<f64>,
) -> Result<Option<(String, &'static str)>, String> {
    use std::ffi::c_void;
    use std::ptr::null_mut;
    use windows::core::PCWSTR;
    use windows::Win32::Networking::WinHttp::{
        WinHttpCloseHandle, WinHttpConnect, WinHttpOpen, WinHttpOpenRequest,
        WinHttpQueryDataAvailable, WinHttpQueryHeaders, WinHttpReadData, WinHttpReceiveResponse,
        WinHttpSendRequest, WinHttpSetTimeouts, WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY,
        WINHTTP_FLAG_SECURE, WINHTTP_QUERY_FLAG_NUMBER, WINHTTP_QUERY_RETRY_AFTER,
        WINHTTP_QUERY_STATUS_CODE,
    };
    use std::sync::{Mutex, OnceLock};
    use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

    // Serialize all app lookups and leave a small gap between requests; LRCLIB now
    // rate-limits more strictly and asks clients to identify themselves.

    struct HandleGuard(*mut c_void);
    impl Drop for HandleGuard {
        fn drop(&mut self) {
            if !self.0.is_null() {
                unsafe {
                    let _ = WinHttpCloseHandle(self.0);
                }
            }
        }
    }

    fn to_wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    let clean_title = title.trim();
    if clean_title.is_empty() {
        return Ok(None);
    }

    static LRCLIB_REQUEST_LOCK: OnceLock<Mutex<()>> = OnceLock::new();
    static LRCLIB_COOLDOWN_UNTIL: OnceLock<Mutex<Option<Instant>>> = OnceLock::new();

    let send_get = |path: &str| -> Result<Option<String>, String> {
        let _request_guard = LRCLIB_REQUEST_LOCK
            .get_or_init(|| Mutex::new(()))
            .lock()
            .map_err(|_| "LRCLIB request lock was poisoned.".to_string())?;

        // A 429/503 response pauses every later LRCLIB request in this process.
        let cooldown_remaining = {
            let mut cooldown = LRCLIB_COOLDOWN_UNTIL
                .get_or_init(|| Mutex::new(None))
                .lock()
                .map_err(|_| "LRCLIB cooldown lock was poisoned.".to_string())?;
            match cooldown.as_ref() {
                Some(until) => match until.checked_duration_since(Instant::now()) {
                    Some(remaining) => Some(remaining),
                    None => {
                        *cooldown = None;
                        None
                    }
                },
                None => None,
            }
        };
        if let Some(remaining) = cooldown_remaining {
            std::thread::sleep(remaining);
        }
        std::thread::sleep(Duration::from_millis(250));

        let agent_w = to_wide("AtmosDesktop/1.0.0 (https://github.com/LuxShar007/atmos)");
        let host_w = to_wide("lrclib.net");
        let verb_w = to_wide("GET");
        let path_w = to_wide(path);

        let session_raw = unsafe {
            WinHttpOpen(
                PCWSTR(agent_w.as_ptr()),
                WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY,
                PCWSTR::null(),
                PCWSTR::null(),
                0,
            )
        };
        if session_raw.is_null() {
            return Err("Unable to initialize Windows HTTP session for lyrics lookup.".into());
        }
        let _session = HandleGuard(session_raw);
        let _ = unsafe { WinHttpSetTimeouts(session_raw, 5_000, 5_000, 10_000, 15_000) };

        let connect_raw = unsafe { WinHttpConnect(session_raw, PCWSTR(host_w.as_ptr()), 443, 0) };
        if connect_raw.is_null() {
            return Err("Unable to connect to lrclib.net.".into());
        }
        let _connect = HandleGuard(connect_raw);

        let request_raw = unsafe {
            WinHttpOpenRequest(
                connect_raw,
                PCWSTR(verb_w.as_ptr()),
                PCWSTR(path_w.as_ptr()),
                PCWSTR::null(),
                PCWSTR::null(),
                null_mut(),
                WINHTTP_FLAG_SECURE,
            )
        };
        if request_raw.is_null() {
            return Err("Unable to prepare HTTPS lyrics lookup request.".into());
        }
        let _request = HandleGuard(request_raw);
        if unsafe { WinHttpSendRequest(request_raw, None, None, 0, 0, 0) }.is_err() {
            return Err("Network request to lrclib.net failed.".into());
        }
        if unsafe { WinHttpReceiveResponse(request_raw, null_mut()) }.is_err() {
            return Err("No response received from lrclib.net.".into());
        }

        let mut status_code: u32 = 0;
        let mut status_len: u32 = std::mem::size_of::<u32>() as u32;
        let _ = unsafe {
            WinHttpQueryHeaders(
                request_raw,
                WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER,
                PCWSTR::null(),
                Some((&mut status_code as *mut u32).cast()),
                &mut status_len,
                null_mut(),
            )
        };

        if status_code == 404 {
            return Ok(None);
        }
        if status_code == 429 || status_code == 503 {
            let mut retry_header = [0u16; 64];
            let mut retry_header_len =
                (retry_header.len() * std::mem::size_of::<u16>()) as u32;
            let mut header_index = 0u32;
            let header_value = if unsafe {
                WinHttpQueryHeaders(
                    request_raw,
                    WINHTTP_QUERY_RETRY_AFTER,
                    PCWSTR::null(),
                    Some(retry_header.as_mut_ptr().cast()),
                    &mut retry_header_len,
                    &mut header_index,
                )
            }
            .is_ok()
            {
                let units = (retry_header_len as usize / std::mem::size_of::<u16>())
                    .min(retry_header.len());
                Some(String::from_utf16_lossy(&retry_header[..units]))
            } else {
                None
            };

            let retry_seconds = retry_after_seconds(header_value.as_deref());
            let jitter_seed = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap_or_default()
                .subsec_nanos();
            let jitter = Duration::from_millis(retry_after_jitter_ms(retry_seconds, jitter_seed));
            let cooldown_until = Instant::now() + Duration::from_secs(retry_seconds) + jitter;
            if let Ok(mut cooldown) = LRCLIB_COOLDOWN_UNTIL
                .get_or_init(|| Mutex::new(None))
                .lock()
            {
                *cooldown = Some(cooldown_until);
            }

            return Err(format!(
                "LRCLIB requested a {retry_seconds}-second cooldown (HTTP {status_code}); Atmos will wait before the next lyrics request."
            ));
        }
        if status_code >= 400 {
            return Err(format!("LRCLIB lookup returned HTTP {status_code}."));
        }

        let mut body = Vec::<u8>::with_capacity(8192);
        loop {
            let mut avail: u32 = 0;
            if unsafe { WinHttpQueryDataAvailable(request_raw, &mut avail) }.is_err() || avail == 0
            {
                break;
            }
            let chunk_size = avail.min(16384) as usize;
            let mut buf = vec![0u8; chunk_size];
            let mut read: u32 = 0;
            if unsafe {
                WinHttpReadData(
                    request_raw,
                    buf.as_mut_ptr().cast(),
                    avail.min(16384),
                    &mut read,
                )
            }
            .is_err()
                || read == 0
            {
                break;
            }
            body.extend_from_slice(&buf[..read as usize]);
            if body.len() > 512 * 1024 {
                break;
            }
        }
        Ok(Some(String::from_utf8_lossy(&body).to_string()))
    };

    // Clean streaming metadata for reliable lookup across media providers.
    let (norm_title, norm_artist) = clean_track_metadata(clean_title, artist);
    let mut fallback_hit: Option<(String, &'static str)> = None;

    // Stage 1: Exact /api/get. Keep a line-synced response as a fallback, but
    // continue searching because /api/search may expose richer word timing.
    if !artist.trim().is_empty() {
        let mut exact_path =
            format!("/api/get?track_name={}", percent_encode_query(clean_title));
        exact_path.push_str("&artist_name=");
        exact_path.push_str(&percent_encode_query(artist.trim()));
        if let Some(alb) = album.filter(|a| !a.trim().is_empty()) {
            exact_path.push_str("&album_name=");
            exact_path.push_str(&percent_encode_query(alb.trim()));
        }
        if let Some(dur) = duration_secs.filter(|d| *d > 1.0 && *d <= 3600.0) {
            exact_path.push_str(&format!("&duration={}", dur.round() as u64));
        }
        if let Some(text) = send_get(&exact_path)? {
            if let Some(hit) = parse_lrclib_get_payload(
                &text,
                duration_secs,
                clean_title,
                artist.trim(),
                album,
            ) {
                if lyrics_has_word_timing(&hit.0) {
                    return Ok(Some(hit));
                }
                fallback_hit = Some(hit);
            }
        }
    }

    if !norm_title.is_empty() {
        if !norm_artist.is_empty() {
            let mut clean_get =
                format!("/api/get?track_name={}", percent_encode_query(&norm_title));
            clean_get.push_str("&artist_name=");
            clean_get.push_str(&percent_encode_query(&norm_artist));
            if let Some(dur) = duration_secs.filter(|d| *d > 1.0 && *d <= 3600.0) {
                clean_get.push_str(&format!("&duration={}", dur.round() as u64));
            }
            if let Some(text) = send_get(&clean_get)? {
                if let Some(hit) = parse_lrclib_get_payload(
                    &text,
                    duration_secs,
                    &norm_title,
                    &norm_artist,
                    None,
                ) {
                    if lyrics_has_word_timing(&hit.0) {
                        return Ok(Some(hit));
                    }
                    let replace = fallback_hit
                        .as_ref()
                        .map(|current| {
                            lrclib_result_quality(&hit.0, hit.1)
                                > lrclib_result_quality(&current.0, current.1)
                        })
                        .unwrap_or(true);
                    if replace {
                        fallback_hit = Some(hit);
                    }
                }
            }
        }

        // Stage 3: /api/search?track_name=...&artist_name=...
        let mut search_path = format!(
            "/api/search?track_name={}",
            percent_encode_query(&norm_title)
        );
        if !norm_artist.is_empty() {
            search_path.push_str("&artist_name=");
            search_path.push_str(&percent_encode_query(&norm_artist));
        }
        if let Some(text) = send_get(&search_path)? {
            if let Some(hit) = parse_lrclib_search_payload(
                &text,
                duration_secs,
                &norm_title,
                &norm_artist,
            ) {
                if lyrics_has_word_timing(&hit.0) {
                    return Ok(Some(hit));
                }
                let replace = fallback_hit
                    .as_ref()
                    .map(|current| {
                            lrclib_result_quality(&hit.0, hit.1)
                                > lrclib_result_quality(&current.0, current.1)
                        })
                    .unwrap_or(true);
                if replace {
                    fallback_hit = Some(hit);
                }
            }
        }

        // Stage 4: Broad query /api/search?q=<title> <artist>
        let q = if norm_artist.is_empty() {
            norm_title.clone()
        } else {
            format!("{norm_title} {norm_artist}")
        };
        let broad_path = format!("/api/search?q={}", percent_encode_query(&q));
        if let Some(text) = send_get(&broad_path)? {
            if let Some(hit) = parse_lrclib_search_payload(
                &text,
                duration_secs,
                &norm_title,
                &norm_artist,
            ) {
                if lyrics_has_word_timing(&hit.0) {
                    return Ok(Some(hit));
                }
                let replace = fallback_hit
                    .as_ref()
                    .map(|current| {
                            lrclib_result_quality(&hit.0, hit.1)
                                > lrclib_result_quality(&current.0, current.1)
                        })
                    .unwrap_or(true);
                if replace {
                    fallback_hit = Some(hit);
                }
            }
        }
    }

    Ok(fallback_hit)
}

#[cfg(not(windows))]
pub fn fetch_lrclib_opt_in(
    _title: &str,
    _artist: &str,
    _album: Option<&str>,
    _duration_secs: Option<f64>,
) -> Result<Option<(String, &'static str)>, String> {
    Ok(None)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_retry_after_seconds_and_uses_a_safe_fallback() {
        assert_eq!(retry_after_seconds(Some("3")), 3);
        assert_eq!(retry_after_seconds(Some(" 12 ")), 12);
        assert_eq!(retry_after_seconds(None), 1);
        assert_eq!(retry_after_seconds(Some("not-a-number")), 1);
        assert_eq!(retry_after_seconds(Some("0")), 1);
        assert_eq!(retry_after_seconds(Some("999999999")), 86_400);
    }

    #[test]
    fn retry_after_jitter_is_bounded_to_thirty_percent() {
        for seed in [0, 1, 17, u32::MAX] {
            assert!(retry_after_jitter_ms(10, seed) <= 3_000);
            assert!(retry_after_jitter_ms(1, seed) <= 300);
        }
    }

    #[test]
    fn detects_word_timing_without_treating_line_sync_as_word_sync() {
        assert!(lyrics_has_word_timing("[00:01.000]<00:01.000>Hello <00:01.400>world"));
        assert!(!lyrics_has_word_timing("[00:01.00]Hello world"));
        assert_eq!(lrclib_result_quality("[00:01.00]Hello", "lrclib-synced"), 3);
        assert_eq!(lrclib_result_quality("[00:01.00]Hello", "lrclib-plain"), 1);
        assert_eq!(
            lrclib_result_quality("[00:01.00]<00:01.00>Hello", "lrclib-lyricsfile"),
            4
        );
    }

    #[test]
    fn parses_lrclib_lyricsfile_with_word_timestamps() {
        let yaml = r#"version: '1.0'
metadata:
  title: Example Song
  artist: Example Artist
lines:
  - text: Hello world
    start_ms: 1200
    end_ms: 2800
    words:
      - text: "Hello "
        start_ms: 1200
        end_ms: 1900
      - text: world
        start_ms: 1900
        end_ms: 2800
"#;
        let lrc = lyricsfile_to_lrc(yaml).expect("valid Lyricsfile should convert");
        assert!(lrc.contains("[00:01.200]"));
        assert!(lrc.contains("<00:01.200>Hello "));
        assert!(lrc.contains("<00:01.900>world"));
        assert!(lrc.contains("<end:00:01.900>"));
        assert!(lrc.contains("<end:00:02.800>"));
        assert!(lrc.contains("[line-end:00:02.800]"));
    }

    #[test]
    fn rejects_unknown_lyricsfile_versions_and_line_only_files_stay_line_synced() {
        let unknown = "version: '2.0'\nlines: []\n";
        assert!(lyricsfile_to_lrc(unknown).is_none());

        let line_only = r#"version: '1.0'
metadata:
  title: Example Song
  artist: Example Artist
lines:
  - text: "दिल से रे"
    start_ms: 5200
    end_ms: 6500
"#;
        let lrc = lyricsfile_to_lrc(line_only).expect("line-only Lyricsfile should convert");
        assert!(lrc.contains("[00:05.200]दिल से रे"));
        assert!(lrc.contains("[line-end:00:06.500]"));
        assert!(!lrc.contains('<'));
    }

    #[test]
    fn prefers_word_synced_lyricsfile_over_legacy_lrc() {
        let yaml = r#"version: '1.0'
metadata:
  title: Example
  artist: Artist
lines:
  - text: Hello world
    start_ms: 1200
    end_ms: 2800
    words:
      - text: "Hello "
        start_ms: 1200
        end_ms: 1900
      - text: world
        start_ms: 1900
        end_ms: 2800
"#;
        let payload = serde_json::json!({
            "syncedLyrics": "[00:01.20]Hello world",
            "lyricsfile": yaml,
        })
        .to_string();
        let (lyrics, source) = parse_lrclib_payload(&payload).expect("payload should parse");
        assert_eq!(source, "lrclib-lyricsfile");
        assert!(lyrics.contains("<00:01.900>world"));
    }

    #[test]
    fn search_results_prefer_word_synced_lyricsfile_over_line_synced_lrc() {
        let lyricsfile = r#"version: '1.0'
metadata:
  title: Passionfruit
  artist: Drake
lines:
  - text: "Passionate from miles away"
    start_ms: 10000
    end_ms: 12500
    words:
      - text: "Passionate "
        start_ms: 10000
        end_ms: 11200
      - text: "from miles away"
        start_ms: 11200
        end_ms: 12500
"#;
        let payload = serde_json::json!([{
            "trackName": "Passionfruit",
            "artistName": "Drake",
            "duration": 298.0,
            "syncedLyrics": "[00:10.00]Passionate from miles away",
            "lyricsfile": lyricsfile
        }])
        .to_string();

        let (lyrics, source) = parse_lrclib_search_payload(
            &payload,
            Some(299.0),
            "Passionfruit",
            "Drake",
        )
        .expect("search response with Lyricsfile should parse");
        assert_eq!(source, "lrclib-lyricsfile");
        assert!(lyrics.contains("<00:10.000>Passionate "));
        assert!(lyrics.contains("<00:11.200>from miles away"));
    }

    #[test]
    fn normalizes_track_keys_and_parses_lrclib_json() {
        assert_eq!(
            normalize_track_key("Midnight City (Live)", "M83"),
            "m83::midnight city live"
        );
        let payload = r#"{"syncedLyrics":"[00:12.00]Waiting in a car","plainLyrics":"Waiting"}"#;
        let parsed = parse_lrclib_payload(payload).expect("synced payload should parse");
        assert_eq!(parsed.1, "lrclib-synced");
        assert!(parsed.0.contains("Waiting in a car"));
    }

    #[test]
    fn validates_direct_get_metadata_and_duration_before_accepting_lyrics() {
        let exact = r#"{
            "trackName": "Passionfruit",
            "artistName": "Drake",
            "albumName": "More Life",
            "duration": 298.0,
            "syncedLyrics": "[00:10.00]Passionate from miles away"
        }"#;
        let accepted = parse_lrclib_get_payload(
            exact,
            Some(299.0),
            "Passionfruit",
            "Drake",
            Some("More Life"),
        )
        .expect("exact direct lookup should be accepted");
        assert_eq!(accepted.1, "lrclib-synced");

        let wrong_title = exact.replace("Passionfruit", "Passionfruit Tribute");
        assert!(parse_lrclib_get_payload(
            &wrong_title,
            Some(299.0),
            "Passionfruit",
            "Drake",
            Some("More Life"),
        )
        .is_none());

        let wrong_artist = exact.replace("Drake", "Drake Tribute");
        assert!(parse_lrclib_get_payload(
            &wrong_artist,
            Some(299.0),
            "Passionfruit",
            "Drake",
            Some("More Life"),
        )
        .is_none());

        let wrong_duration = exact.replace("298.0", "240.0");
        assert!(parse_lrclib_get_payload(
            &wrong_duration,
            Some(299.0),
            "Passionfruit",
            "Drake",
            Some("More Life"),
        )
        .is_none());
    }

    #[test]
    fn preserves_unicode_in_track_keys_for_multilingual_metadata() {
        assert_eq!(
            normalize_track_key("दिल से", "ए आर रहमान"),
            "ए आर रहमान::दिल से"
        );
        assert_eq!(
            normalize_track_key("نور", "عمرو دياب"),
            "عمرو دياب::نور"
        );
        assert_eq!(
            normalize_track_key("夜に駆ける", "YOASOBI"),
            "yoasobi::夜に駆ける"
        );
    }

    #[test]
    fn rejects_lrclib_search_results_for_the_wrong_recording_duration() {
        let mismatched = r#"[
            {"duration": 120.0, "syncedLyrics": "[00:05.00]Wrong recording"}
        ]"#;
        assert!(parse_lrclib_search_payload(
            mismatched,
            Some(299.0),
            "Expected track",
            "Expected artist",
        )
        .is_none());

        let unknown_durations = r#"[
            {
                "trackName": "Duration unavailable",
                "artistName": "Unknown artist",
                "syncedLyrics": "[00:05.00]Duration unavailable"
            }
        ]"#;
        let accepted = parse_lrclib_search_payload(
            unknown_durations,
            Some(299.0),
            "Duration unavailable",
            "Unknown artist",
        )
        .expect("when the provider supplies no durations, retain its candidate");
        assert!(accepted.0.contains("Duration unavailable"));
    }

    #[test]
    fn prefers_word_synced_lyricsfile_in_search_results() {
        let yaml = r#"version: '1.0'
metadata:
  title: Example
  artist: Artist
lines:
  - text: Hello world
    start_ms: 1200
    words:
      - text: "Hello "
        start_ms: 1200
      - text: world
        start_ms: 1900
"#;
        let payload = serde_json::json!([{
            "trackName": "Example Song",
            "artistName": "Example Artist",
            "duration": 120.0,
            "syncedLyrics": "[00:01.20]Hello world",
            "lyricsfile": yaml,
        }])
        .to_string();
        let (lyrics, source) = parse_lrclib_search_payload(
            &payload,
            Some(120.0),
            "Example Song",
            "Example Artist",
        )
        .expect("search payload should return lyrics");
        assert_eq!(source, "lrclib-lyricsfile");
        assert!(lyrics.contains("<00:01.900>world"));
    }

    #[test]
    fn scans_local_lrc_files_matching_artist_and_title() {
        let dir = std::env::temp_dir().join("atmos-lrc-test");
        let _ = std::fs::create_dir_all(&dir);
        let file = dir.join("Daft Punk - Instant Crush.lrc");
        std::fs::write(&file, "[00:08.50]I didn't want to be the one to forget")
            .expect("write test lrc");

        let hit =
            scan_local_lrc_for_track(std::slice::from_ref(&dir), "Instant Crush", "Daft Punk");
        let _ = std::fs::remove_file(&file);
        let _ = std::fs::remove_dir(&dir);
        let (text, source) = hit.expect("local lrc file should match");
        assert!(text.contains("one to forget"));
        assert!(source.starts_with("local:"));
    }

    #[test]
    fn cleans_streaming_metadata_and_ranks_search_results_by_duration() {
        let (t, a) = clean_track_metadata("Drake - Passionfruit (Official Audio) [Explicit]", "");
        assert_eq!(a, "Drake");
        assert_eq!(t, "Passionfruit");

        let (t2, a2) =
            clean_track_metadata("DNA. feat. Someone (Deluxe)", "Kendrick Lamar - Topic");
        assert_eq!(a2, "Kendrick Lamar");
        assert_eq!(t2, "DNA.");

        let search_json = r#"[
            {"duration": 120.0, "syncedLyrics": "[00:05.00]Wrong cut", "plainLyrics": "Wrong"},
            {"trackName":"Passionfruit","artistName":"Drake","duration":298.0,"syncedLyrics":"[00:10.00]Passionate from miles away","plainLyrics":"Passionate"}
        ]"#;
        let hit = parse_lrclib_search_payload(
            search_json,
            Some(299.0),
            "Passionfruit",
            "Drake",
        )
        .expect("match closest");
        assert_eq!(hit.1, "lrclib-synced");
        assert!(hit.0.contains("Passionate from miles away"));

        let wrong_metadata = r#"[{
            "trackName": "A different song",
            "artistName": "A different artist",
            "duration": 299.0,
            "syncedLyrics": "[00:10.00]Wrong match"
        }]"#;
        assert!(parse_lrclib_search_payload(
            wrong_metadata,
            Some(299.0),
            "Passionfruit",
            "Drake",
        )
        .is_none());

        let substring_metadata = r#"[{
            "trackName": "Passionfruit Tribute",
            "artistName": "Drake",
            "duration": 299.0,
            "syncedLyrics": "[00:10.00]Wrong title substring"
        }]"#;
        assert!(parse_lrclib_search_payload(
            substring_metadata,
            Some(299.0),
            "Passionfruit",
            "Drake",
        )
        .is_none());

        let missing_metadata = r#"[{
            "duration": 299.0,
            "syncedLyrics": "[00:10.00]Metadata missing"
        }]"#;
        assert!(parse_lrclib_search_payload(
            missing_metadata,
            Some(299.0),
            "Passionfruit",
            "Drake",
        )
        .is_none());
    }
}
