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
            .map(|c| if c.is_ascii_alphanumeric() { c } else { ' ' })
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
        synced_lyrics: Option<String>,
        plain_lyrics: Option<String>,
    }

    let parsed: LrcLibResponse = serde_json::from_str(body).ok()?;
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

    let mut path = format!("/api/get?track_name={}", percent_encode_query(clean_title));
    if !artist.trim().is_empty() {
        path.push_str("&artist_name=");
        path.push_str(&percent_encode_query(artist.trim()));
    }
    if let Some(alb) = album.filter(|a| !a.trim().is_empty()) {
        path.push_str("&album_name=");
        path.push_str(&percent_encode_query(alb.trim()));
    }
    if let Some(dur) = duration_secs.filter(|d| *d > 1.0) {
        path.push_str(&format!("&duration={}", dur.round() as u64));
    }

    let agent_w = to_wide("AtmosDesktop/0.1.0");
    let host_w = to_wide("lrclib.net");
    let verb_w = to_wide("GET");
    let path_w = to_wide(&path);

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

    let sent = unsafe { WinHttpSendRequest(request_raw, None, None, 0, 0, 0) };
    if sent.is_err() {
        return Err("Network request to lrclib.net failed.".into());
    }

    let recv = unsafe { WinHttpReceiveResponse(request_raw, null_mut()) };
    if recv.is_err() {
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
        if unsafe { WinHttpQueryDataAvailable(request_raw, &mut avail) }.is_err() || avail == 0 {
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

    let text = String::from_utf8_lossy(&body);
    Ok(parse_lrclib_payload(&text))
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
}
