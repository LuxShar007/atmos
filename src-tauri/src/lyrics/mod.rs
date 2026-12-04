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
    // Keep Unicode letters, numbers, and non-ASCII combining marks so Hindi,
    // Japanese, Arabic, Cyrillic and other scripts receive stable cache keys.
    let clean = |s: &str| -> String {
        s.to_lowercase()
            .chars()
            .map(|c| {
                let code = c as u32;
                let combining = matches!(
                    code,
                    0x0300..=0x036F
                        | 0x0483..=0x0489
                        | 0x0591..=0x05BD
                        | 0x05BF..=0x05C7
                        | 0x0610..=0x061A
                        | 0x064B..=0x065F
                        | 0x0670
                        | 0x06D6..=0x06ED
                        | 0x0900..=0x0903
                        | 0x093A..=0x094F
                        | 0x0951..=0x0957
                        | 0x0962..=0x0963
                );
                if c.is_alphanumeric() || combining {
                    c
                } else {
                    ' '
                }
            })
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

pub fn parse_lrclib_payload(body: &str) -> Option<(String, &'static str)> {
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct LrcLibResponse {
        lyricsfile: Option<String>,
        has_word_sync: Option<bool>,
        synced_lyrics: Option<String>,
        plain_lyrics: Option<String>,
    }

    let parsed: LrcLibResponse = serde_json::from_str(body).ok()?;
    // Lyricsfile carries explicit line end times and, for some records, true
    // word timestamps. Prefer it to legacy LRC because it preserves gaps and
    // overlapping sections that LRC cannot represent.
    if let Some(file) = parsed.lyricsfile {
        if file.contains("lines:") {
            return Some((
                file,
                if parsed.has_word_sync.unwrap_or(false) {
                    "lrclib-word-synced"
                } else {
                    "lrclib-lyricsfile"
                },
            ));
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
/// Parses an LRCLIB search response, preferring the closest metadata/duration
/// match and retaining Lyricsfile word timings when present.
pub fn parse_lrclib_search_payload(
    body: &str,
    target_duration_secs: Option<f64>,
) -> Option<(String, &'static str)> {
    parse_lrclib_search_payload_for_track(body, target_duration_secs, None, None)
}

pub fn parse_lrclib_search_payload_for_track(
    body: &str,
    target_duration_secs: Option<f64>,
    target_title: Option<&str>,
    target_artist: Option<&str>,
) -> Option<(String, &'static str)> {
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct LrcLibSearchItem {
        track_name: Option<String>,
        artist_name: Option<String>,
        lyricsfile: Option<String>,
        has_word_sync: Option<bool>,
        synced_lyrics: Option<String>,
        plain_lyrics: Option<String>,
        duration: Option<f64>,
    }

    fn metadata_penalty(candidate: Option<&str>, target: Option<&str>) -> f64 {
        let (Some(candidate), Some(target)) = (candidate, target) else {
            return 0.0;
        };
        if target.trim().is_empty() || candidate.trim().is_empty() {
            return 0.0;
        }
        let candidate = normalize_track_key(candidate, "");
        let target = normalize_track_key(target, "");
        if candidate == target {
            0.0
        } else if candidate.contains(&target) || target.contains(&candidate) {
            18.0
        } else {
            10_000.0
        }
    }

    let items: Vec<LrcLibSearchItem> = serde_json::from_str(body).ok()?;
    let duration_penalty = |dur: Option<f64>| -> f64 {
        match (dur, target_duration_secs) {
            (Some(d), Some(t)) if t > 1.0 => (d - t).abs(),
            (None, Some(_)) => 12.0,
            _ => 0.0,
        }
    };
    let score = |item: &LrcLibSearchItem| {
        duration_penalty(item.duration)
            + metadata_penalty(item.track_name.as_deref(), target_title)
            + metadata_penalty(item.artist_name.as_deref(), target_artist)
            - if item.has_word_sync.unwrap_or(false) { 0.25 } else { 0.0 }
    };

    let best_file = items
        .iter()
        .filter_map(|item| {
            let file = item.lyricsfile.as_deref()?.trim();
            if file.is_empty() || !file.contains("lines:") {
                return None;
            }
            Some((score(item), file.to_string(), item.has_word_sync.unwrap_or(false)))
        })
        .min_by(|a, b| a.0.total_cmp(&b.0));

    if let Some((_, file, word_synced)) = best_file {
        return Some((
            file,
            if word_synced {
                "lrclib-word-synced"
            } else {
                "lrclib-lyricsfile"
            },
        ));
    }

    let best_synced = items
        .iter()
        .filter_map(|item| {
            let lyrics = item.synced_lyrics.as_deref()?.trim();
            if lyrics.is_empty() {
                return None;
            }
            Some((score(item), lyrics.to_string()))
        })
        .min_by(|a, b| a.0.total_cmp(&b.0));
    if let Some((_, lyrics)) = best_synced {
        return Some((lyrics, "lrclib-synced"));
    }

    items
        .iter()
        .filter_map(|item| {
            let lyrics = item.plain_lyrics.as_deref()?.trim();
            if lyrics.is_empty() {
                return None;
            }
            Some((score(item), lyrics.to_string()))
        })
        .min_by(|a, b| a.0.total_cmp(&b.0))
        .map(|(_, lyrics)| (lyrics, "lrclib-plain"))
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
        WinHttpSendRequest, WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY, WINHTTP_FLAG_SECURE,
        WINHTTP_QUERY_FLAG_NUMBER, WINHTTP_QUERY_STATUS_CODE,
    };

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

    let send_get = |path: &str| -> Result<Option<String>, String> {
        let agent_w = to_wide("Atmos/1.0.0 (https://github.com/LuxShar007/atmos)");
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

    // Stage 1: Exact /api/get
    let mut exact_path = format!("/api/get?track_name={}", percent_encode_query(clean_title));
    if !artist.trim().is_empty() {
        exact_path.push_str("&artist_name=");
        exact_path.push_str(&percent_encode_query(artist.trim()));
    }
    if let Some(alb) = album.filter(|a| !a.trim().is_empty()) {
        exact_path.push_str("&album_name=");
        exact_path.push_str(&percent_encode_query(alb.trim()));
    }
    if let Some(dur) = duration_secs.filter(|d| *d > 1.0) {
        exact_path.push_str(&format!("&duration={}", dur.round() as u64));
    }
    if let Some(text) = send_get(&exact_path)? {
        if let Some(hit) = parse_lrclib_payload(&text) {
            return Ok(Some(hit));
        }
    }

    // Stage 2: Cleaned title + artist on /api/get (without strict album/duration)
    let (norm_title, norm_artist) = clean_track_metadata(clean_title, artist);
    if !norm_title.is_empty() {
        let mut clean_get = format!("/api/get?track_name={}", percent_encode_query(&norm_title));
        if !norm_artist.is_empty() {
            clean_get.push_str("&artist_name=");
            clean_get.push_str(&percent_encode_query(&norm_artist));
        }
        if clean_get != exact_path {
            if let Some(text) = send_get(&clean_get)? {
                if let Some(hit) = parse_lrclib_payload(&text) {
                    return Ok(Some(hit));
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
            if let Some(hit) = parse_lrclib_search_payload_for_track(&text, duration_secs, Some(&norm_title), Some(&norm_artist)) {
                return Ok(Some(hit));
            }
        }

        // Stage 4: Broad query /api/search?q=<title> <artist>
        let q = if norm_artist.is_empty() {
            norm_title
        } else {
            format!("{norm_title} {norm_artist}")
        };
        let broad_path = format!("/api/search?q={}", percent_encode_query(&q));
        if let Some(text) = send_get(&broad_path)? {
            if let Some(hit) = parse_lrclib_search_payload(&text, duration_secs) {
                return Ok(Some(hit));
            }
        }
    }

    Ok(None)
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
    fn preserves_non_latin_track_names_in_cache_keys() {
        let key = normalize_track_key("दिल से", "A. R. Rahman");
        assert!(key.contains("दिल"));
        assert!(key.contains("रहमान"));
        assert!(!key.trim().is_empty());
    }

    #[test]
    fn prefers_word_synced_lyricsfile_from_lrclib() {
        let payload = r#"{"hasWordSync":true,"lyricsfile":"version: '1.0'\\nmetadata:\\n  title: Song\\nlines:\\n  - text: Hello\\n    start_ms: 1000\\n    end_ms: 2000\\n    words:\\n      - text: Hello\\n        start_ms: 1000\\n        end_ms: 2000"}"#;
        let parsed = parse_lrclib_payload(payload).expect("Lyricsfile should parse");
        assert_eq!(parsed.1, "lrclib-word-synced");
        assert!(parsed.0.contains("words:"));
    }

    #[test]
    fn search_prefers_exact_track_and_artist_before_duration_only_matches() {
        let search_json = r#"[
            {"trackName":"Different Song","artistName":"Other Artist","duration":180.0,"syncedLyrics":"[00:01.00]Wrong"},
            {"trackName":"Dil Se","artistName":"A R Rahman","duration":181.0,"hasWordSync":true,"lyricsfile":"version: '1.0'\\nlines:\\n  - text: Dil se\\n    start_ms: 1000"}
        ]"#;
        let hit = parse_lrclib_search_payload_for_track(
            search_json,
            Some(181.0),
            Some("Dil Se"),
            Some("A R Rahman"),
        ).expect("exact track should match");
        assert_eq!(hit.1, "lrclib-word-synced");
        assert!(hit.0.contains("Dil se"));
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
            {"duration": 298.0, "syncedLyrics": "[00:10.00]Passionate from miles away", "plainLyrics": "Passionate"}
        ]"#;
        let hit = parse_lrclib_search_payload(search_json, Some(299.0)).expect("match closest");
        assert_eq!(hit.1, "lrclib-synced");
        assert!(hit.0.contains("Passionate from miles away"));
    }
}
