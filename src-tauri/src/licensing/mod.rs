use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use ring::digest;
use ring::signature::{UnparsedPublicKey, ED25519};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

pub const OFFLINE_GRACE_DAYS: u64 = 30;
pub const OFFLINE_GRACE_SECS: u64 = OFFLINE_GRACE_DAYS * 86_400;

/// Public Keygen account & Ed25519 verification key (no private/admin secrets).
/// Configured at build/release time via `ATMOS_KEYGEN_ACCOUNT_ID` and `ATMOS_KEYGEN_PUBLIC_KEY`.
pub const KEYGEN_ACCOUNT_ID: Option<&str> = option_env!("ATMOS_KEYGEN_ACCOUNT_ID");
pub const KEYGEN_PUBLIC_KEY_HEX: Option<&str> = option_env!("ATMOS_KEYGEN_PUBLIC_KEY");

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum PeachTier {
    #[serde(rename = "PEACH_1_DEVICE")]
    Peach1Device,
    #[serde(rename = "PEACH_3_DEVICES")]
    Peach3Devices,
    #[serde(rename = "PEACH_5_DEVICES")]
    Peach5Devices,
}

impl PeachTier {
    pub fn as_str(&self) -> &'static str {
        match self {
            PeachTier::Peach1Device => "PEACH_1_DEVICE",
            PeachTier::Peach3Devices => "PEACH_3_DEVICES",
            PeachTier::Peach5Devices => "PEACH_5_DEVICES",
        }
    }

    pub fn max_devices(&self) -> u8 {
        match self {
            PeachTier::Peach1Device => 1,
            PeachTier::Peach3Devices => 3,
            PeachTier::Peach5Devices => 5,
        }
    }

    pub fn label(&self) -> &'static str {
        match self {
            PeachTier::Peach1Device => "1 Device",
            PeachTier::Peach3Devices => "3 Devices",
            PeachTier::Peach5Devices => "5 Devices",
        }
    }

    pub fn from_max_devices(max: u8) -> Option<Self> {
        match max {
            1 => Some(Self::Peach1Device),
            3 => Some(Self::Peach3Devices),
            5 => Some(Self::Peach5Devices),
            _ => None,
        }
    }

    pub fn from_str_id(raw: &str) -> Option<Self> {
        match raw.trim() {
            "PEACH_1_DEVICE" => Some(Self::Peach1Device),
            "PEACH_3_DEVICES" => Some(Self::Peach3Devices),
            "PEACH_5_DEVICES" => Some(Self::Peach5Devices),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Edition {
    Free,
    Peach,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum EntitlementId {
    #[serde(rename = "peach.premium_scenes")]
    PeachPremiumScenes,
    #[serde(rename = "peach.advanced_visualizer")]
    PeachAdvancedVisualizer,
    #[serde(rename = "peach.multi_monitor")]
    PeachMultiMonitor,
    #[serde(rename = "peach.scene_studio")]
    PeachSceneStudio,
    #[serde(rename = "peach.advanced_widgets")]
    PeachAdvancedWidgets,
    #[serde(rename = "peach.theme_studio")]
    PeachThemeStudio,
}

impl EntitlementId {
    pub fn as_str(&self) -> &'static str {
        match self {
            EntitlementId::PeachPremiumScenes => "peach.premium_scenes",
            EntitlementId::PeachAdvancedVisualizer => "peach.advanced_visualizer",
            EntitlementId::PeachMultiMonitor => "peach.multi_monitor",
            EntitlementId::PeachSceneStudio => "peach.scene_studio",
            EntitlementId::PeachAdvancedWidgets => "peach.advanced_widgets",
            EntitlementId::PeachThemeStudio => "peach.theme_studio",
        }
    }

    pub fn all_peach() -> Vec<String> {
        vec![
            Self::PeachPremiumScenes.as_str().to_string(),
            Self::PeachAdvancedVisualizer.as_str().to_string(),
            Self::PeachMultiMonitor.as_str().to_string(),
            Self::PeachSceneStudio.as_str().to_string(),
            Self::PeachAdvancedWidgets.as_str().to_string(),
            Self::PeachThemeStudio.as_str().to_string(),
        ]
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum LicenseStatus {
    Free,
    Activated,
    OfflineGrace,
    ExpiredGrace,
    Invalid,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ActivatedDeviceInfo {
    pub id: String,
    pub name: String,
    pub fingerprint_short: String,
    pub platform: String,
    pub is_current: bool,
    pub activated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LicenseState {
    pub edition: Edition,
    pub tier: Option<PeachTier>,
    pub status: LicenseStatus,
    pub license_key_masked: Option<String>,
    pub entitlements: Vec<String>,
    pub activated_devices_count: u8,
    pub max_devices: u8,
    pub current_device: ActivatedDeviceInfo,
    pub devices: Vec<ActivatedDeviceInfo>,
    pub offline_grace_remaining_days: Option<u8>,
    pub last_validated_at: Option<u64>,
    pub last_error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KeygenSignedProof {
    pub method: String,
    pub path: String,
    pub host: String,
    pub date: String,
    pub digest: String,
    pub signature: String,
    pub body: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SignedLicenseCertificate {
    pub edition: Edition,
    pub tier: PeachTier,
    pub license_id: String,
    pub license_key_masked: String,
    pub entitlements: Vec<String>,
    pub max_devices: u8,
    pub device_fingerprint: String,
    pub issued_at: u64,
    pub validated_at: u64,
    pub devices: Vec<ActivatedDeviceInfo>,
    /// Hex or base64 Ed25519 signature over canonical certificate payload or Keygen proof.
    pub signature: String,
    #[serde(default)]
    pub keygen_proof: Option<KeygenSignedProof>,
}

#[derive(Debug, Clone)]
pub enum LicenseError {
    InvalidKey(String),
    DeviceLimitReached {
        count: u8,
        max: u8,
        devices: Vec<ActivatedDeviceInfo>,
    },
    NetworkUnavailable(String),
    ServerError(String),
    InvalidSignature(String),
    Unconfigured(String),
}

impl std::fmt::Display for LicenseError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            LicenseError::InvalidKey(m) => write!(f, "{m}"),
            LicenseError::DeviceLimitReached { count, max, .. } => {
                write!(
                    f,
                    "This Atmos Peach license is already activated on {count} of {max} Windows devices. Deactivate a slot to continue."
                )
            }
            LicenseError::NetworkUnavailable(m) => write!(f, "{m}"),
            LicenseError::ServerError(m) => write!(f, "{m}"),
            LicenseError::InvalidSignature(m) => write!(f, "{m}"),
            LicenseError::Unconfigured(m) => write!(f, "{m}"),
        }
    }
}

pub trait LicenseProvider: Send + Sync {
    fn activate(
        &self,
        license_key: &str,
        fingerprint: &str,
        device_name: &str,
    ) -> Result<(String, SignedLicenseCertificate), LicenseError>;

    fn validate_and_refresh(
        &self,
        license_key: &str,
        fingerprint: &str,
    ) -> Result<SignedLicenseCertificate, LicenseError>;

    fn deactivate(
        &self,
        license_key: &str,
        machine_id: &str,
        fingerprint: &str,
    ) -> Result<Vec<ActivatedDeviceInfo>, LicenseError>;
}

pub fn now_unix_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

pub fn mask_license_key(key: &str) -> String {
    let trimmed = key.trim();
    if trimmed.len() <= 8 {
        return "****".to_string();
    }
    let start = &trimmed[..4];
    let end = &trimmed[trimmed.len() - 4..];
    format!("{start}-****-****-{end}")
}

/// Computes a privacy-conscious, one-way SHA-256 device fingerprint.
/// Uses Windows Cryptography MachineGuid with an Atmos-specific salt; never
/// collects MAC addresses or raw hardware serials.
pub fn compute_device_fingerprint() -> String {
    let raw_id = read_windows_machine_guid().unwrap_or_else(|| {
        let host = std::env::var("COMPUTERNAME")
            .or_else(|_| std::env::var("HOSTNAME"))
            .unwrap_or_else(|_| "windows-host".into());
        let user = std::env::var("USERNAME")
            .or_else(|_| std::env::var("USER"))
            .unwrap_or_else(|_| "user".into());
        format!("{host}:{user}")
    });
    hash_device_id(&raw_id)
}

pub fn hash_device_id(raw_id: &str) -> String {
    let input = format!("atmos-peach-v1:{}", raw_id.trim());
    let d = digest::digest(&digest::SHA256, input.as_bytes());
    hex_encode(d.as_ref())
}

pub fn current_device_name() -> String {
    std::env::var("COMPUTERNAME")
        .or_else(|_| std::env::var("HOSTNAME"))
        .unwrap_or_else(|_| "Windows PC".into())
}

pub fn current_device_info(fingerprint: &str) -> ActivatedDeviceInfo {
    ActivatedDeviceInfo {
        id: "local".into(),
        name: current_device_name(),
        fingerprint_short: fingerprint.chars().take(12).collect(),
        platform: "Windows".into(),
        is_current: true,
        activated_at: String::new(),
    }
}

fn read_windows_machine_guid() -> Option<String> {
    #[cfg(windows)]
    {
        let out = std::process::Command::new("reg")
            .args([
                "query",
                r"HKLM\SOFTWARE\Microsoft\Cryptography",
                "/v",
                "MachineGuid",
            ])
            .output()
            .ok()?;
        if !out.status.success() {
            return None;
        }
        let stdout = String::from_utf8_lossy(&out.stdout);
        for line in stdout.lines() {
            if line.contains("MachineGuid") {
                if let Some(val) = line.split_whitespace().last() {
                    if !val.is_empty() {
                        return Some(val.to_string());
                    }
                }
            }
        }
        None
    }
    #[cfg(not(windows))]
    {
        None
    }
}

fn hex_encode(bytes: &[u8]) -> String {
    use std::fmt::Write;
    let mut out = String::with_capacity(bytes.len() * 2);
    for b in bytes {
        let _ = write!(&mut out, "{b:02x}");
    }
    out
}

fn hex_decode(raw: &str) -> Option<Vec<u8>> {
    let clean = raw.trim();
    if clean.len() % 2 != 0 {
        return None;
    }
    (0..clean.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(&clean[i..i + 2], 16).ok())
        .collect()
}

pub fn canonical_certificate_payload(cert: &SignedLicenseCertificate) -> Vec<u8> {
    format!(
        "atmos-peach-cert-v2|{}|{}|{}|{}|{}|{}|{}|{}",
        cert.tier.as_str(),
        cert.license_id,
        cert.license_key_masked,
        cert.entitlements.join(","),
        cert.max_devices,
        cert.device_fingerprint,
        cert.issued_at,
        cert.validated_at
    )
    .into_bytes()
}

pub fn verify_certificate_signature(
    cert: &SignedLicenseCertificate,
    public_key_hex: &str,
) -> Result<(), LicenseError> {
    let pub_bytes = decode_ed25519_public_key(public_key_hex)?;
    let sig_bytes = hex_decode(&cert.signature)
        .or_else(|| BASE64.decode(cert.signature.trim()).ok())
        .ok_or_else(|| LicenseError::InvalidSignature("Malformed certificate signature.".into()))?;

    let verifier = UnparsedPublicKey::new(&ED25519, &pub_bytes);
    let payload = canonical_certificate_payload(cert);
    verifier.verify(&payload, &sig_bytes).map_err(|_| {
        LicenseError::InvalidSignature("License signature verification failed.".into())
    })
}

fn decode_ed25519_public_key(raw: &str) -> Result<Vec<u8>, LicenseError> {
    let clean = raw.trim();
    hex_decode(clean)
        .or_else(|| BASE64.decode(clean).ok())
        .filter(|b| b.len() == 32)
        .ok_or_else(|| LicenseError::InvalidSignature("Invalid Ed25519 public key.".into()))
}

fn parse_keygen_signature_param(header: &str, key: &str) -> Option<String> {
    let prefix = format!("{key}=\"");
    let start = header.find(&prefix)? + prefix.len();
    let rest = &header[start..];
    let end = rest.find('"')?;
    Some(rest[..end].to_string())
}

pub fn verify_keygen_http_signature(
    proof: &KeygenSignedProof,
    expected_license_id: &str,
    public_key_hex: &str,
) -> Result<(), LicenseError> {
    let pub_bytes = decode_ed25519_public_key(public_key_hex)?;
    if proof.signature.trim().is_empty()
        || proof.date.trim().is_empty()
        || proof.digest.trim().is_empty()
    {
        return Err(LicenseError::InvalidSignature(
            "Missing Keygen HTTP signature headers.".into(),
        ));
    }

    if let Some(alg) = parse_keygen_signature_param(&proof.signature, "algorithm") {
        if alg != "ed25519" {
            return Err(LicenseError::InvalidSignature(format!(
                "Unsupported Keygen signature algorithm: {alg}"
            )));
        }
    }

    let sig_b64 = parse_keygen_signature_param(&proof.signature, "signature").ok_or_else(|| {
        LicenseError::InvalidSignature("Keygen signature parameter missing.".into())
    })?;
    let sig_bytes = BASE64.decode(sig_b64.trim()).map_err(|_| {
        LicenseError::InvalidSignature("Malformed Keygen Ed25519 signature.".into())
    })?;

    let computed_hash = digest::digest(&digest::SHA256, proof.body.as_bytes());
    let expected_digest = format!("sha-256={}", BASE64.encode(computed_hash.as_ref()));
    if proof.digest.trim() != expected_digest {
        return Err(LicenseError::InvalidSignature(
            "Keygen response digest mismatch.".into(),
        ));
    }

    let header_list = parse_keygen_signature_param(&proof.signature, "headers")
        .unwrap_or_else(|| "(request-target) host date digest".to_string());
    let mut lines = Vec::new();
    for name in header_list.split_whitespace() {
        match name {
            "(request-target)" => lines.push(format!(
                "(request-target): {} {}",
                proof.method.to_lowercase(),
                proof.path
            )),
            "host" => lines.push(format!("host: {}", proof.host.trim())),
            "date" => lines.push(format!("date: {}", proof.date.trim())),
            "digest" => lines.push(format!("digest: {}", proof.digest.trim())),
            other => {
                return Err(LicenseError::InvalidSignature(format!(
                    "Unsupported signed Keygen header: {other}"
                )));
            }
        }
    }
    let signing_string = lines.join("\n");

    let verifier = UnparsedPublicKey::new(&ED25519, &pub_bytes);
    verifier
        .verify(signing_string.as_bytes(), &sig_bytes)
        .map_err(|_| {
            LicenseError::InvalidSignature("Keygen Ed25519 response signature invalid.".into())
        })?;

    let parsed: serde_json::Value = serde_json::from_str(&proof.body)
        .map_err(|_| LicenseError::InvalidSignature("Malformed signed Keygen body.".into()))?;
    if !parsed["meta"]["valid"].as_bool().unwrap_or(false)
        || parsed["data"]["id"].as_str().unwrap_or("") != expected_license_id
    {
        return Err(LicenseError::InvalidSignature(
            "Signed Keygen payload does not match license.".into(),
        ));
    }

    Ok(())
}

fn decode_ed25519_public_key(raw: &str) -> Result<Vec<u8>, LicenseError> {
    let clean = raw.trim();
    hex_decode(clean)
        .or_else(|| BASE64.decode(clean).ok())
        .filter(|b| b.len() == 32)
        .ok_or_else(|| LicenseError::InvalidSignature("Invalid Ed25519 public key.".into()))
}

fn parse_keygen_signature_param(header: &str, key: &str) -> Option<String> {
    let prefix = format!("{key}=\"");
    let start = header.find(&prefix)? + prefix.len();
    let rest = &header[start..];
    let end = rest.find('"')?;
    Some(rest[..end].to_string())
}

pub fn verify_keygen_http_signature(
    proof: &KeygenSignedProof,
    expected_license_id: &str,
    public_key_hex: &str,
) -> Result<(), LicenseError> {
    let pub_bytes = decode_ed25519_public_key(public_key_hex)?;
    if proof.signature.trim().is_empty() || proof.date.trim().is_empty() || proof.digest.trim().is_empty()
    {
        return Err(LicenseError::InvalidSignature(
            "Missing Keygen HTTP signature headers.".into(),
        ));
    }

    if let Some(alg) = parse_keygen_signature_param(&proof.signature, "algorithm") {
        if alg != "ed25519" {
            return Err(LicenseError::InvalidSignature(format!(
                "Unsupported Keygen signature algorithm: {alg}"
            )));
        }
    }

    let sig_b64 = parse_keygen_signature_param(&proof.signature, "signature").ok_or_else(|| {
        LicenseError::InvalidSignature("Keygen signature parameter missing.".into())
    })?;
    let sig_bytes = BASE64.decode(sig_b64.trim()).map_err(|_| {
        LicenseError::InvalidSignature("Malformed Keygen Ed25519 signature.".into())
    })?;

    let computed_hash = digest::digest(&digest::SHA256, proof.body.as_bytes());
    let expected_digest = format!("sha-256={}", BASE64.encode(computed_hash.as_ref()));
    if proof.digest.trim() != expected_digest {
        return Err(LicenseError::InvalidSignature(
            "Keygen response digest mismatch.".into(),
        ));
    }

    let header_list = parse_keygen_signature_param(&proof.signature, "headers")
        .unwrap_or_else(|| "(request-target) host date digest".to_string());
    let mut lines = Vec::new();
    for name in header_list.split_whitespace() {
        match name {
            "(request-target)" => lines.push(format!(
                "(request-target): {} {}",
                proof.method.to_lowercase(),
                proof.path
            )),
            "host" => lines.push(format!("host: {}", proof.host.trim())),
            "date" => lines.push(format!("date: {}", proof.date.trim())),
            "digest" => lines.push(format!("digest: {}", proof.digest.trim())),
            other => {
                return Err(LicenseError::InvalidSignature(format!(
                    "Unsupported signed Keygen header: {other}"
                )));
            }
        }
    }
    let signing_string = lines.join("\n");

    let verifier = UnparsedPublicKey::new(&ED25519, &pub_bytes);
    verifier
        .verify(signing_string.as_bytes(), &sig_bytes)
        .map_err(|_| {
            LicenseError::InvalidSignature("Keygen Ed25519 response signature invalid.".into())
        })?;

    let parsed: serde_json::Value = serde_json::from_str(&proof.body)
        .map_err(|_| LicenseError::InvalidSignature("Malformed signed Keygen body.".into()))?;
    if !parsed["meta"]["valid"].as_bool().unwrap_or(false)
        || parsed["data"]["id"].as_str().unwrap_or("") != expected_license_id
    {
        return Err(LicenseError::InvalidSignature(
            "Signed Keygen payload does not match license.".into(),
        ));
    }

    Ok(())
}

#[derive(Debug, Serialize, Deserialize)]
struct StoredLicenseEnvelope {
    license_key: String,
    certificate: SignedLicenseCertificate,
}

fn protect_bytes(plain: &[u8]) -> Result<Vec<u8>, String> {
    #[cfg(windows)]
    {
        use windows::Win32::Foundation::{LocalFree, HLOCAL};
        use windows::Win32::Security::Cryptography::{
            CryptProtectData, CRYPTPROTECT_UI_FORBIDDEN, CRYPT_INTEGER_BLOB,
        };
        unsafe {
            let input = CRYPT_INTEGER_BLOB {
                cbData: plain.len() as u32,
                pbData: plain.as_ptr() as *mut u8,
            };
            let mut output = CRYPT_INTEGER_BLOB::default();
            CryptProtectData(
                &input,
                None,
                None,
                None,
                None,
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut output,
            )
            .map_err(|e| format!("DPAPI protect failed: {e}"))?;
            let slice = std::slice::from_raw_parts(output.pbData, output.cbData as usize).to_vec();
            let _ = LocalFree(Some(HLOCAL(output.pbData as *mut core::ffi::c_void)));
            Ok(slice)
        }
    }
    #[cfg(not(windows))]
    {
        Ok(plain.to_vec())
    }
}

fn unprotect_bytes(cipher: &[u8]) -> Result<Vec<u8>, String> {
    #[cfg(windows)]
    {
        use windows::Win32::Foundation::{LocalFree, HLOCAL};
        use windows::Win32::Security::Cryptography::{
            CryptUnprotectData, CRYPTPROTECT_UI_FORBIDDEN, CRYPT_INTEGER_BLOB,
        };
        unsafe {
            let input = CRYPT_INTEGER_BLOB {
                cbData: cipher.len() as u32,
                pbData: cipher.as_ptr() as *mut u8,
            };
            let mut output = CRYPT_INTEGER_BLOB::default();
            CryptUnprotectData(
                &input,
                None,
                None,
                None,
                None,
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut output,
            )
            .map_err(|e| format!("DPAPI unprotect failed: {e}"))?;
            let slice = std::slice::from_raw_parts(output.pbData, output.cbData as usize).to_vec();
            let _ = LocalFree(Some(HLOCAL(output.pbData as *mut core::ffi::c_void)));
            Ok(slice)
        }
    }
    #[cfg(not(windows))]
    {
        Ok(cipher.to_vec())
    }
}

pub struct KeygenLicenseProvider {
    pub account_id: Option<String>,
    pub public_key_hex: Option<String>,
}

impl Default for KeygenLicenseProvider {
    fn default() -> Self {
        Self {
            account_id: KEYGEN_ACCOUNT_ID.map(String::from),
            public_key_hex: KEYGEN_PUBLIC_KEY_HEX.map(String::from),
        }
    }
}

struct HttpJsonResponse {
    status: u16,
    body: String,
    date: String,
    digest: String,
    keygen_signature: String,
}

impl KeygenLicenseProvider {
    fn ensure_configured(&self) -> Result<(&str, &str), LicenseError> {
        let acct = self
            .account_id
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .ok_or_else(|| {
                LicenseError::Unconfigured(
                    "Atmos Peach licensing endpoint is not yet configured for this build.".into(),
                )
            })?;
        let pubk = self
            .public_key_hex
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .ok_or_else(|| {
                LicenseError::Unconfigured(
                    "Atmos Peach public verification key is not configured for this build.".into(),
                )
            })?;
        Ok((acct, pubk))
    }

    #[cfg(windows)]
    fn http_json(
        method: &str,
        url: &str,
        body: Option<&str>,
        bearer_license_key: Option<&str>,
    ) -> Result<(u16, String), LicenseError> {
        let res = Self::http_request_with_headers(method, url, body, bearer_license_key)?;
        Ok((res.status, res.body))
    }

    #[cfg(windows)]
    fn http_request_with_headers(
        method: &str,
        url: &str,
        body: Option<&str>,
        bearer_license_key: Option<&str>,
    ) -> Result<HttpJsonResponse, LicenseError> {
        use core::ffi::c_void;
        use std::ptr::null_mut;
        use windows::core::PCWSTR;
        use windows::Win32::Networking::WinHttp::{
            WinHttpCloseHandle, WinHttpConnect, WinHttpOpen, WinHttpOpenRequest,
            WinHttpQueryDataAvailable, WinHttpQueryHeaders, WinHttpReadData,
            WinHttpReceiveResponse, WinHttpSendRequest, WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY,
            WINHTTP_FLAG_SECURE, WINHTTP_QUERY_FLAG_NUMBER, WINHTTP_QUERY_RAW_HEADERS_CRLF,
            WINHTTP_QUERY_STATUS_CODE,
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

        let trimmed = url.strip_prefix("https://").ok_or_else(|| {
            LicenseError::NetworkUnavailable("Licensing API requires HTTPS.".into())
        })?;
        let (host, path) = trimmed.split_once('/').unwrap_or((trimmed, ""));
        let full_path = format!("/{path}");

        let agent_w = to_wide("AtmosDesktop/0.1.1");
        let host_w = to_wide(host);
        let verb_w = to_wide(method);
        let path_w = to_wide(&full_path);

        unsafe {
            let session_raw = WinHttpOpen(
                PCWSTR(agent_w.as_ptr()),
                WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY,
                PCWSTR::null(),
                PCWSTR::null(),
                0,
            );
            if session_raw.is_null() {
                return Err(LicenseError::NetworkUnavailable(
                    "WinHttpOpen failed.".into(),
                ));
            }
            let _session = HandleGuard(session_raw);

            let conn_raw = WinHttpConnect(session_raw, PCWSTR(host_w.as_ptr()), 443, 0);
            if conn_raw.is_null() {
                return Err(LicenseError::NetworkUnavailable(
                    "WinHttpConnect failed.".into(),
                ));
            }
            let _conn = HandleGuard(conn_raw);

            let req_raw = WinHttpOpenRequest(
                conn_raw,
                PCWSTR(verb_w.as_ptr()),
                PCWSTR(path_w.as_ptr()),
                PCWSTR::null(),
                PCWSTR::null(),
                null_mut(),
                WINHTTP_FLAG_SECURE,
            );
            if req_raw.is_null() {
                return Err(LicenseError::NetworkUnavailable(
                    "WinHttpOpenRequest failed.".into(),
                ));
            }
            let _req = HandleGuard(req_raw);

            let mut headers = String::from(
                "Accept: application/vnd.api+json\r\nContent-Type: application/vnd.api+json\r\n",
            );
            if let Some(key) = bearer_license_key {
                headers.push_str(&format!("Authorization: License {key}\r\n"));
            }
            let headers_w: Vec<u16> = headers.encode_utf16().collect();
            let body_bytes = body.map(|b| b.as_bytes()).unwrap_or(&[]);
            WinHttpSendRequest(
                req_raw,
                Some(&headers_w),
                if body_bytes.is_empty() {
                    None
                } else {
                    Some(body_bytes.as_ptr() as *const c_void)
                },
                body_bytes.len() as u32,
                body_bytes.len() as u32,
                0,
            )
            .map_err(|e| {
                LicenseError::NetworkUnavailable(format!("Unable to reach licensing server: {e}"))
            })?;

            WinHttpReceiveResponse(req_raw, null_mut()).map_err(|e| {
                LicenseError::NetworkUnavailable(format!("Licensing server response failed: {e}"))
            })?;

            let mut status_code: u32 = 0;
            let mut status_len: u32 = std::mem::size_of::<u32>() as u32;
            let _ = WinHttpQueryHeaders(
                req_raw,
                WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER,
                PCWSTR::null(),
                Some(&mut status_code as *mut u32 as *mut c_void),
                &mut status_len,
                null_mut(),
            );

            let mut raw_headers_len: u32 = 0;
            let _ = WinHttpQueryHeaders(
                req_raw,
                WINHTTP_QUERY_RAW_HEADERS_CRLF,
                PCWSTR::null(),
                None,
                &mut raw_headers_len,
                null_mut(),
            );
            let mut date_hdr = String::new();
            let mut digest_hdr = String::new();
            let mut keygen_sig_hdr = String::new();
            if raw_headers_len > 0 {
                let mut hdr_buf = vec![0u16; (raw_headers_len as usize) / 2 + 1];
                let mut buf_bytes = (hdr_buf.len() * std::mem::size_of::<u16>()) as u32;
                if WinHttpQueryHeaders(
                    req_raw,
                    WINHTTP_QUERY_RAW_HEADERS_CRLF,
                    PCWSTR::null(),
                    Some(hdr_buf.as_mut_ptr() as *mut c_void),
                    &mut buf_bytes,
                    null_mut(),
                )
                .is_ok()
                {
                    let used_u16 = (buf_bytes as usize) / 2;
                    let raw_text =
                        String::from_utf16_lossy(&hdr_buf[..used_u16.min(hdr_buf.len())]);
                    for line in raw_text.lines() {
                        if let Some((name, val)) = line.split_once(':') {
                            let val_trim = val.trim();
                            if name.eq_ignore_ascii_case("date") {
                                date_hdr = val_trim.to_string();
                            } else if name.eq_ignore_ascii_case("digest") {
                                digest_hdr = val_trim.to_string();
                            } else if name.eq_ignore_ascii_case("keygen-signature") {
                                keygen_sig_hdr = val_trim.to_string();
                            }
                        }
                    }
                }
            }

            let mut out = Vec::new();
            loop {
                let mut avail: u32 = 0;
                if WinHttpQueryDataAvailable(req_raw, &mut avail).is_err() || avail == 0 {
                    break;
                }
                let mut buf = vec![0u8; avail as usize];
                let mut read: u32 = 0;
                if WinHttpReadData(req_raw, buf.as_mut_ptr() as *mut c_void, avail, &mut read)
                    .is_err()
                    || read == 0
                {
                    break;
                }
                out.extend_from_slice(&buf[..read as usize]);
            }

            Ok(HttpJsonResponse {
                status: status_code as u16,
                body: String::from_utf8_lossy(&out).to_string(),
                date: date_hdr,
                digest: digest_hdr,
                keygen_signature: keygen_sig_hdr,
            })
        }
    }

    #[cfg(not(windows))]
    fn http_request_with_headers(
        _method: &str,
        _url: &str,
        _body: Option<&str>,
        _bearer_license_key: Option<&str>,
    ) -> Result<HttpJsonResponse, LicenseError> {
        Err(LicenseError::NetworkUnavailable(
            "Keygen network calls require Windows WinHTTP.".into(),
        ))
    }

    #[cfg(not(windows))]
    fn http_json(
        _method: &str,
        _url: &str,
        _body: Option<&str>,
        _bearer_license_key: Option<&str>,
    ) -> Result<(u16, String), LicenseError> {
        Err(LicenseError::NetworkUnavailable(
            "Keygen network calls require Windows WinHTTP.".into(),
        ))
    }
    fn resolve_tier_from_keygen(parsed: &serde_json::Value) -> (PeachTier, u8) {
        let meta_tier = parsed["data"]["attributes"]["metadata"]["tier"]
            .as_str()
            .and_then(PeachTier::from_str_id);
        let max_machines = parsed["data"]["attributes"]["maxMachines"]
            .as_u64()
            .and_then(|v| u8::try_from(v).ok());
        match (meta_tier, max_machines) {
            (Some(t), Some(m)) => (t, m),
            (Some(t), None) => (t, t.max_devices()),
            (None, Some(m)) => (
                PeachTier::from_max_devices(m).unwrap_or(PeachTier::Peach1Device),
                m,
            ),
            (None, None) => (PeachTier::Peach1Device, 1),
        }
    }

    fn fetch_active_machines(
        acct: &str,
        license_id: &str,
        license_key: &str,
        current_fingerprint: &str,
    ) -> Vec<ActivatedDeviceInfo> {
        let url =
            format!("https://api.keygen.sh/v1/accounts/{acct}/licenses/{license_id}/machines");
        let Ok((status, body)) = Self::http_json("GET", &url, None, Some(license_key.trim()))
        else {
            return vec![current_device_info(current_fingerprint)];
        };
        if status >= 400 {
            return vec![current_device_info(current_fingerprint)];
        }
        let Ok(parsed) = serde_json::from_str::<serde_json::Value>(&body) else {
            return vec![current_device_info(current_fingerprint)];
        };
        let Some(arr) = parsed["data"].as_array() else {
            return vec![current_device_info(current_fingerprint)];
        };
        arr.iter()
            .map(|m| {
                let fp = m["attributes"]["fingerprint"].as_str().unwrap_or("");
                ActivatedDeviceInfo {
                    id: m["id"].as_str().unwrap_or("").to_string(),
                    name: m["attributes"]["name"]
                        .as_str()
                        .unwrap_or("Windows PC")
                        .to_string(),
                    fingerprint_short: fp.chars().take(12).collect(),
                    platform: m["attributes"]["platform"]
                        .as_str()
                        .unwrap_or("Windows")
                        .to_string(),
                    is_current: fp == current_fingerprint,
                    activated_at: m["attributes"]["created"]
                        .as_str()
                        .unwrap_or("")
                        .to_string(),
                }
            })
            .collect()
    }
}

impl LicenseProvider for KeygenLicenseProvider {
    fn activate(
        &self,
        license_key: &str,
        fingerprint: &str,
        device_name: &str,
    ) -> Result<(String, SignedLicenseCertificate), LicenseError> {
        let (acct, _pubk) = self.ensure_configured()?;
        let validate_url =
            format!("https://api.keygen.sh/v1/accounts/{acct}/licenses/actions/validate-key");
        let payload = serde_json::json!({
            "meta": {
                "key": license_key.trim(),
                "scope": { "fingerprint": fingerprint }
            }
        })
        .to_string();
        let (status, body) = Self::http_json("POST", &validate_url, Some(&payload), None)?;
        if status >= 500 {
            return Err(LicenseError::ServerError(
                "Licensing server is temporarily unavailable.".into(),
            ));
        }
        let parsed: serde_json::Value = serde_json::from_str(&body)
            .map_err(|_| LicenseError::ServerError("Invalid JSON from licensing server.".into()))?;
        let (tier, max_devices) = Self::resolve_tier_from_keygen(&parsed);
        let valid = parsed["meta"]["valid"].as_bool().unwrap_or(false);
        let code = parsed["meta"]["code"].as_str().unwrap_or("");
        if !valid
            && code != "NO_MACHINE"
            && code != "NO_MACHINES"
            && code != "FINGERPRINT_SCOPE_MISMATCH"
        {
            if code == "TOO_MANY_MACHINES" || code == "MAX_MACHINES_EXCEEDED" {
                return Err(LicenseError::DeviceLimitReached {
                    count: max_devices,
                    max: max_devices,
                    devices: vec![],
                });
            }
            return Err(LicenseError::InvalidKey(
                parsed["meta"]["detail"]
                    .as_str()
                    .unwrap_or("Invalid Atmos Peach license key.")
                    .to_string(),
            ));
        }

        let license_id = parsed["data"]["id"]
            .as_str()
            .ok_or_else(|| LicenseError::InvalidKey("License ID missing.".into()))?
            .to_string();

        // Register machine activation for this Windows PC (scoped by license key bearer)
        let machine_url = format!("https://api.keygen.sh/v1/accounts/{acct}/machines");
        let machine_body = serde_json::json!({
            "data": {
                "type": "machines",
                "attributes": {
                    "fingerprint": fingerprint,
                    "name": device_name,
                    "platform": "Windows"
                },
                "relationships": {
                    "license": {
                        "data": { "type": "licenses", "id": license_id }
                    }
                }
            }
        })
        .to_string();
        let (m_status, m_body) = Self::http_json(
            "POST",
            &machine_url,
            Some(&machine_body),
            Some(license_key.trim()),
        )?;
        if m_status == 422 || m_status == 409 {
            let devices = Self::fetch_active_machines(acct, &license_id, license_key, fingerprint);
            return Err(LicenseError::DeviceLimitReached {
                count: (devices.len() as u8).max(max_devices),
                max: max_devices,
                devices,
            });
        }
        if m_status >= 400 {
            return Err(LicenseError::ServerError(format!(
                "Machine activation failed ({m_status}): {m_body}"
            )));
        }

        let cert = self.validate_and_refresh(license_key, fingerprint)?;
        let _ = tier;
        Ok((license_key.trim().to_string(), cert))
    }

    fn validate_and_refresh(
        &self,
        license_key: &str,
        fingerprint: &str,
    ) -> Result<SignedLicenseCertificate, LicenseError> {
        let (acct, pubk) = self.ensure_configured()?;
        let cert_path = format!("/v1/accounts/{acct}/licenses/actions/validate-key");
        let cert_url = format!("https://api.keygen.sh{cert_path}");
        let payload = serde_json::json!({
            "meta": {
                "key": license_key.trim(),
                "scope": { "fingerprint": fingerprint }
            }
        })
        .to_string();
        let resp = Self::http_request_with_headers("POST", &cert_url, Some(&payload), None)?;
        if resp.status >= 500 {
            return Err(LicenseError::ServerError(
                "Licensing server temporarily unavailable.".into(),
            ));
        }
        let parsed: serde_json::Value = serde_json::from_str(&resp.body)
            .map_err(|_| LicenseError::ServerError("Invalid JSON from licensing server.".into()))?;
        if !parsed["meta"]["valid"].as_bool().unwrap_or(false) {
            return Err(LicenseError::InvalidKey(
                parsed["meta"]["detail"]
                    .as_str()
                    .unwrap_or("License is no longer valid.")
                    .to_string(),
            ));
        }

        let (tier, max_devices) = Self::resolve_tier_from_keygen(&parsed);
        let license_id = parsed["data"]["id"].as_str().unwrap_or("").to_string();
        let proof = KeygenSignedProof {
            method: "POST".into(),
            path: cert_path,
            host: "api.keygen.sh".into(),
            date: resp.date,
            digest: resp.digest,
            signature: resp.keygen_signature,
            body: resp.body,
        };
        verify_keygen_http_signature(&proof, &license_id, pubk)?;

        let devices = Self::fetch_active_machines(acct, &license_id, license_key, fingerprint);
        let cert = SignedLicenseCertificate {
            edition: Edition::Peach,
            tier,
            license_id,
            license_key_masked: mask_license_key(license_key),
            entitlements: EntitlementId::all_peach(),
            max_devices,
            device_fingerprint: fingerprint.to_string(),
            issued_at: now_unix_secs(),
            validated_at: now_unix_secs(),
            devices,
            signature: proof.signature.clone(),
            keygen_proof: Some(proof),
        };
        Ok(cert)
    }

    fn deactivate(
        &self,
        license_key: &str,
        machine_id: &str,
        _fingerprint: &str,
    ) -> Result<Vec<ActivatedDeviceInfo>, LicenseError> {
        let (acct, _) = self.ensure_configured()?;
        let url = format!("https://api.keygen.sh/v1/accounts/{acct}/machines/{machine_id}");
        let (status, _) = Self::http_json("DELETE", &url, None, Some(license_key.trim()))?;
        if status >= 400 && status != 404 {
            return Err(LicenseError::ServerError(format!(
                "Failed to deactivate device ({status})."
            )));
        }
        Ok(vec![])
    }
}

pub struct LicenseManager {
    storage_path: PathBuf,
    fingerprint: String,
    public_key_hex: Option<String>,
    provider: Box<dyn LicenseProvider>,
    state: Mutex<LicenseState>,
    raw_key: Mutex<Option<String>>,
}

impl LicenseManager {
    pub fn new(
        storage_path: PathBuf,
        public_key_hex: Option<String>,
        provider: Box<dyn LicenseProvider>,
    ) -> Self {
        let fingerprint = compute_device_fingerprint();
        let current = current_device_info(&fingerprint);
        let mut manager = Self {
            storage_path,
            fingerprint,
            public_key_hex,
            provider,
            state: Mutex::new(Self::free_state(current)),
            raw_key: Mutex::new(None),
        };
        manager.load_from_disk();
        manager
    }

    fn free_state(current: ActivatedDeviceInfo) -> LicenseState {
        LicenseState {
            edition: Edition::Free,
            tier: None,
            status: LicenseStatus::Free,
            license_key_masked: None,
            entitlements: vec![],
            activated_devices_count: 0,
            max_devices: 0,
            current_device: current,
            devices: vec![],
            offline_grace_remaining_days: None,
            last_validated_at: None,
            last_error: None,
        }
    }

    fn load_from_disk(&mut self) {
        if !self.storage_path.is_file() {
            return;
        }
        let Ok(cipher) = std::fs::read(&self.storage_path) else {
            return;
        };
        let Ok(plain) = unprotect_bytes(&cipher) else {
            return;
        };
        let Ok(env) = serde_json::from_slice::<StoredLicenseEnvelope>(&plain) else {
            return;
        };

        let Some(pubk) = self.public_key_hex.as_deref() else {
            return;
        };
        let sig_ok = match env.certificate.keygen_proof.as_ref() {
            Some(proof) => {
                verify_keygen_http_signature(proof, &env.certificate.license_id, pubk).is_ok()
            }
            None => verify_certificate_signature(&env.certificate, pubk).is_ok(),
        };
        if !sig_ok || env.certificate.device_fingerprint != self.fingerprint {
            if let Ok(mut s) = self.state.lock() {
                *s = Self::free_state(current_device_info(&self.fingerprint));
                s.status = LicenseStatus::Invalid;
                s.last_error = Some("Local Peach license signature could not be verified.".into());
            }
            return;
        }

        let now = now_unix_secs();
        let age = now.saturating_sub(env.certificate.validated_at);
        if age > OFFLINE_GRACE_SECS {
            if let Ok(mut s) = self.state.lock() {
                *s = Self::free_state(current_device_info(&self.fingerprint));
                s.status = LicenseStatus::ExpiredGrace;
                s.license_key_masked = Some(env.certificate.license_key_masked);
                s.last_validated_at = Some(env.certificate.validated_at);
                s.last_error = Some(
                    "Offline grace period (30 days) expired. Connect to the internet to revalidate Atmos Peach."
                        .into(),
                );
            }
            if let Ok(mut k) = self.raw_key.lock() {
                *k = Some(env.license_key);
            }
            return;
        }

        let remaining_days = ((OFFLINE_GRACE_SECS - age) / 86_400).min(255) as u8;
        if let Ok(mut s) = self.state.lock() {
            *s = Self::state_from_cert(
                &env.certificate,
                &self.fingerprint,
                LicenseStatus::OfflineGrace,
                Some(remaining_days),
            );
        }
        if let Ok(mut k) = self.raw_key.lock() {
            *k = Some(env.license_key);
        }
    }

    fn state_from_cert(
        cert: &SignedLicenseCertificate,
        fingerprint: &str,
        status: LicenseStatus,
        grace_days: Option<u8>,
    ) -> LicenseState {
        let count = cert.devices.len().min(cert.max_devices as usize) as u8;
        LicenseState {
            edition: Edition::Peach,
            tier: Some(cert.tier),
            status,
            license_key_masked: Some(cert.license_key_masked.clone()),
            entitlements: cert.entitlements.clone(),
            activated_devices_count: count.max(1),
            max_devices: cert.max_devices,
            current_device: current_device_info(fingerprint),
            devices: cert.devices.clone(),
            offline_grace_remaining_days: grace_days,
            last_validated_at: Some(cert.validated_at),
            last_error: None,
        }
    }

    fn persist_envelope(&self, key: &str, cert: &SignedLicenseCertificate) -> Result<(), String> {
        if let Some(parent) = self.storage_path.parent() {
            std::fs::create_dir_all(parent)
                .map_err(|e| format!("Failed to create license directory: {e}"))?;
        }
        let env = StoredLicenseEnvelope {
            license_key: key.to_string(),
            certificate: cert.clone(),
        };
        let plain = serde_json::to_vec(&env).map_err(|e| e.to_string())?;
        let protected = protect_bytes(&plain)?;
        std::fs::write(&self.storage_path, protected)
            .map_err(|e| format!("Failed to persist license: {e}"))
    }

    pub fn snapshot(&self) -> LicenseState {
        self.state
            .lock()
            .map(|g| g.clone())
            .unwrap_or_else(|_| Self::free_state(current_device_info(&self.fingerprint)))
    }

    pub fn has_entitlement(&self, entitlement: EntitlementId) -> bool {
        self.state
            .lock()
            .map(|s| {
                s.edition == Edition::Peach
                    && (s.status == LicenseStatus::Activated
                        || s.status == LicenseStatus::OfflineGrace)
                    && s.entitlements.iter().any(|e| e == entitlement.as_str())
            })
            .unwrap_or(false)
    }

    pub fn require_entitlement(&self, entitlement: EntitlementId) -> Result<(), String> {
        if self.has_entitlement(entitlement) {
            Ok(())
        } else {
            Err("Available in Atmos Peach.".into())
        }
    }

    pub fn activate(&self, license_key: &str) -> Result<LicenseState, String> {
        let trimmed = license_key.trim();
        if trimmed.is_empty() {
            return Err("Enter your Atmos Peach license key.".into());
        }
        let device_name = current_device_name();
        match self
            .provider
            .activate(trimmed, &self.fingerprint, &device_name)
        {
            Ok((key, cert)) => {
                if let Some(pubk) = self.public_key_hex.as_deref() {
                    verify_certificate_signature(&cert, pubk).map_err(|e| e.to_string())?;
                }
                self.persist_envelope(&key, &cert)?;
                let next = Self::state_from_cert(
                    &cert,
                    &self.fingerprint,
                    LicenseStatus::Activated,
                    Some(OFFLINE_GRACE_DAYS as u8),
                );
                if let Ok(mut s) = self.state.lock() {
                    *s = next.clone();
                }
                if let Ok(mut k) = self.raw_key.lock() {
                    *k = Some(key);
                }
                Ok(next)
            }
            Err(err) => {
                let msg = err.to_string();
                if let Ok(mut s) = self.state.lock() {
                    s.last_error = Some(msg.clone());
                }
                Err(msg)
            }
        }
    }

    pub fn revalidate(&self) -> Result<LicenseState, String> {
        let key = self
            .raw_key
            .lock()
            .ok()
            .and_then(|g| g.clone())
            .ok_or_else(|| "No Atmos Peach license key stored on this device.".to_string())?;

        match self.provider.validate_and_refresh(&key, &self.fingerprint) {
            Ok(cert) => {
                if let Some(pubk) = self.public_key_hex.as_deref() {
                    verify_certificate_signature(&cert, pubk).map_err(|e| e.to_string())?;
                }
                self.persist_envelope(&key, &cert)?;
                let next = Self::state_from_cert(
                    &cert,
                    &self.fingerprint,
                    LicenseStatus::Activated,
                    Some(OFFLINE_GRACE_DAYS as u8),
                );
                if let Ok(mut s) = self.state.lock() {
                    *s = next.clone();
                }
                Ok(next)
            }
            Err(LicenseError::NetworkUnavailable(_)) | Err(LicenseError::ServerError(_)) => {
                // Keep existing offline grace valid during temporary outages
                Ok(self.snapshot())
            }
            Err(err) => Err(err.to_string()),
        }
    }

    pub fn deactivate_device(&self, machine_id: Option<&str>) -> Result<LicenseState, String> {
        let key = self.raw_key.lock().ok().and_then(|g| g.clone());
        let current_snap = self.snapshot();
        let target_id = machine_id
            .map(String::from)
            .or_else(|| {
                current_snap
                    .devices
                    .iter()
                    .find(|d| d.is_current)
                    .map(|d| d.id.clone())
            })
            .unwrap_or_else(|| "local".into());

        if let Some(k) = key.as_deref() {
            let _ = self
                .provider
                .deactivate(k, &target_id, &self.fingerprint)
                .map_err(|e| e.to_string())?;
        }

        let deactivating_current = machine_id.is_none()
            || current_snap
                .devices
                .iter()
                .any(|d| d.id == target_id && d.is_current);

        if deactivating_current {
            if self.storage_path.exists() {
                let _ = std::fs::remove_file(&self.storage_path);
            }
            if let Ok(mut k) = self.raw_key.lock() {
                *k = None;
            }
            let free = Self::free_state(current_device_info(&self.fingerprint));
            if let Ok(mut s) = self.state.lock() {
                *s = free.clone();
            }
            return Ok(free);
        }

        self.revalidate()
    }
}

pub fn default_license_storage_path(app_data_dir: &Path) -> PathBuf {
    app_data_dir.join("peach.lic.dat")
}

#[cfg(test)]
mod tests {
    use super::*;
    use ring::rand::SystemRandom;
    use ring::signature::{Ed25519KeyPair, KeyPair};
    use std::sync::atomic::{AtomicBool, Ordering};

    struct MockProvider {
        pub keypair_pkcs8: Vec<u8>,
        pub tier_for_key: std::collections::HashMap<String, PeachTier>,
        pub devices_by_key: Mutex<std::collections::HashMap<String, Vec<ActivatedDeviceInfo>>>,
        pub force_outage: AtomicBool,
    }

    impl MockProvider {
        fn new() -> (Self, String) {
            let rng = SystemRandom::new();
            let pkcs8 = Ed25519KeyPair::generate_pkcs8(&rng).unwrap();
            let kp = Ed25519KeyPair::from_pkcs8(pkcs8.as_ref()).unwrap();
            let pub_hex = hex_encode(kp.public_key().as_ref());
            let mut tier_for_key = std::collections::HashMap::new();
            tier_for_key.insert("PEACH-1DEV-0001".to_string(), PeachTier::Peach1Device);
            tier_for_key.insert("PEACH-3DEV-0001".to_string(), PeachTier::Peach3Devices);
            tier_for_key.insert("PEACH-5DEV-0001".to_string(), PeachTier::Peach5Devices);
            (
                Self {
                    keypair_pkcs8: pkcs8.as_ref().to_vec(),
                    tier_for_key,
                    devices_by_key: Mutex::new(std::collections::HashMap::new()),
                    force_outage: AtomicBool::new(false),
                },
                pub_hex,
            )
        }

        fn sign_cert(&self, mut cert: SignedLicenseCertificate) -> SignedLicenseCertificate {
            let kp = Ed25519KeyPair::from_pkcs8(&self.keypair_pkcs8).unwrap();
            let payload = canonical_certificate_payload(&cert);
            cert.signature = hex_encode(kp.sign(&payload).as_ref());
            cert
        }
    }

    impl LicenseProvider for MockProvider {
        fn activate(
            &self,
            license_key: &str,
            fingerprint: &str,
            device_name: &str,
        ) -> Result<(String, SignedLicenseCertificate), LicenseError> {
            if self.force_outage.load(Ordering::SeqCst) {
                return Err(LicenseError::NetworkUnavailable("Offline".into()));
            }
            let Some(&tier) = self.tier_for_key.get(license_key) else {
                return Err(LicenseError::InvalidKey("Invalid license key.".into()));
            };
            let max = tier.max_devices();
            let mut map = self.devices_by_key.lock().unwrap();
            let devs = map.entry(license_key.to_string()).or_default();
            let fp_short: String = fingerprint.chars().take(12).collect();
            if !devs.iter().any(|d| d.fingerprint_short == fp_short) {
                if devs.len() >= max as usize {
                    return Err(LicenseError::DeviceLimitReached {
                        count: devs.len() as u8,
                        max,
                        devices: devs.clone(),
                    });
                }
                let id = format!("m-{}", devs.len() + 1);
                devs.push(ActivatedDeviceInfo {
                    id,
                    name: device_name.to_string(),
                    fingerprint_short: fp_short,
                    platform: "Windows".into(),
                    is_current: true,
                    activated_at: "2026-12-02T00:00:00Z".into(),
                });
            }
            let cert = self.sign_cert(SignedLicenseCertificate {
                edition: Edition::Peach,
                tier,
                license_id: format!("lic-{}", tier.as_str()),
                license_key_masked: mask_license_key(license_key),
                entitlements: EntitlementId::all_peach(),
                max_devices: max,
                device_fingerprint: fingerprint.to_string(),
                issued_at: now_unix_secs(),
                validated_at: now_unix_secs(),
                devices: devs.clone(),
                signature: String::new(),
                keygen_proof: None,
            });
            Ok((license_key.to_string(), cert))
        }

        fn validate_and_refresh(
            &self,
            license_key: &str,
            fingerprint: &str,
        ) -> Result<SignedLicenseCertificate, LicenseError> {
            if self.force_outage.load(Ordering::SeqCst) {
                return Err(LicenseError::ServerError("503 outage".into()));
            }
            let Some(&tier) = self.tier_for_key.get(license_key) else {
                return Err(LicenseError::InvalidKey("Invalid license key.".into()));
            };
            let devs = self
                .devices_by_key
                .lock()
                .unwrap()
                .get(license_key)
                .cloned()
                .unwrap_or_default();
            Ok(self.sign_cert(SignedLicenseCertificate {
                edition: Edition::Peach,
                tier,
                license_id: format!("lic-{}", tier.as_str()),
                license_key_masked: mask_license_key(license_key),
                entitlements: EntitlementId::all_peach(),
                max_devices: tier.max_devices(),
                device_fingerprint: fingerprint.to_string(),
                issued_at: now_unix_secs(),
                validated_at: now_unix_secs(),
                devices: devs,
                signature: String::new(),
                keygen_proof: None,
            }))
        }

        fn deactivate(
            &self,
            license_key: &str,
            machine_id: &str,
            _fingerprint: &str,
        ) -> Result<Vec<ActivatedDeviceInfo>, LicenseError> {
            let mut map = self.devices_by_key.lock().unwrap();
            let devs = map.entry(license_key.to_string()).or_default();
            devs.retain(|d| d.id != machine_id);
            Ok(devs.clone())
        }
    }

    #[test]
    fn free_edition_works_offline_without_server() {
        let dir = std::env::temp_dir().join("atmos-lic-test-free");
        let _ = std::fs::remove_dir_all(&dir);
        let (mock, pub_hex) = MockProvider::new();
        let mgr = LicenseManager::new(dir.join("peach.lic.dat"), Some(pub_hex), Box::new(mock));
        let snap = mgr.snapshot();
        assert_eq!(snap.edition, Edition::Free);
        assert_eq!(snap.status, LicenseStatus::Free);
        assert_eq!(snap.tier, None);
        assert!(!mgr.has_entitlement(EntitlementId::PeachSceneStudio));
    }

    #[test]
    fn enforces_1_3_and_5_device_tiers_replacement_and_offline_grace() {
        let dir = std::env::temp_dir().join("atmos-lic-test-3tiers");
        let _ = std::fs::remove_dir_all(&dir);
        let (mock, pub_hex) = MockProvider::new();
        let shared = std::sync::Arc::new(mock);

        // 1-Device tier: PC 1 succeeds, PC 2 rejected
        assert!(shared.activate("PEACH-1DEV-0001", "fp-1", "PC-1").is_ok());
        assert!(matches!(
            shared.activate("PEACH-1DEV-0001", "fp-2", "PC-2"),
            Err(LicenseError::DeviceLimitReached {
                count: 1,
                max: 1,
                ..
            })
        ));

        // 3-Device tier: PCs 1-3 succeed, PC 4 rejected
        for i in 1..=3 {
            assert!(shared
                .activate("PEACH-3DEV-0001", &format!("fp3-{i}"), &format!("PC3-{i}"))
                .is_ok());
        }
        assert!(matches!(
            shared.activate("PEACH-3DEV-0001", "fp3-4", "PC3-4"),
            Err(LicenseError::DeviceLimitReached {
                count: 3,
                max: 3,
                ..
            })
        ));

        // 5-Device tier: PCs 1-5 succeed, PC 6 rejected
        for i in 1..=5 {
            assert!(shared
                .activate("PEACH-5DEV-0001", &format!("fp5-{i}"), &format!("PC5-{i}"))
                .is_ok());
        }
        assert!(matches!(
            shared.activate("PEACH-5DEV-0001", "fp5-6", "PC5-6"),
            Err(LicenseError::DeviceLimitReached {
                count: 5,
                max: 5,
                ..
            })
        ));

        // Deactivate slot on 1-Device tier and activate replacement via LicenseManager
        shared.deactivate("PEACH-1DEV-0001", "m-1", "").unwrap();

        struct ArcMock(std::sync::Arc<MockProvider>);
        impl LicenseProvider for ArcMock {
            fn activate(
                &self,
                k: &str,
                f: &str,
                n: &str,
            ) -> Result<(String, SignedLicenseCertificate), LicenseError> {
                self.0.activate(k, f, n)
            }
            fn validate_and_refresh(
                &self,
                k: &str,
                f: &str,
            ) -> Result<SignedLicenseCertificate, LicenseError> {
                self.0.validate_and_refresh(k, f)
            }
            fn deactivate(
                &self,
                k: &str,
                m: &str,
                f: &str,
            ) -> Result<Vec<ActivatedDeviceInfo>, LicenseError> {
                self.0.deactivate(k, m, f)
            }
        }

        let lic_path = dir.join("peach.lic.dat");
        let mgr = LicenseManager::new(
            lic_path.clone(),
            Some(pub_hex.clone()),
            Box::new(ArcMock(shared.clone())),
        );
        assert!(mgr.activate("PEACH-INVALID-KEY").is_err());

        let activated = mgr
            .activate("PEACH-1DEV-0001")
            .expect("replacement activates on 1-device tier");
        assert_eq!(activated.edition, Edition::Peach);
        assert_eq!(activated.tier, Some(PeachTier::Peach1Device));
        assert_eq!(activated.max_devices, 1);
        assert!(mgr.has_entitlement(EntitlementId::PeachSceneStudio));

        // Offline restart within 30-day grace succeeds
        shared.force_outage.store(true, Ordering::SeqCst);
        let mgr_offline = LicenseManager::new(
            lic_path.clone(),
            Some(pub_hex.clone()),
            Box::new(ArcMock(shared.clone())),
        );
        assert_eq!(mgr_offline.snapshot().edition, Edition::Peach);
        assert_eq!(mgr_offline.snapshot().tier, Some(PeachTier::Peach1Device));
        assert_eq!(mgr_offline.snapshot().status, LicenseStatus::OfflineGrace);

        // Tampered local file rejected
        std::fs::write(&lic_path, b"tampered-bytes").unwrap();
        let mgr_tampered = LicenseManager::new(lic_path, Some(pub_hex), Box::new(ArcMock(shared)));
        assert_eq!(mgr_tampered.snapshot().edition, Edition::Free);
        assert!(!mgr_tampered.has_entitlement(EntitlementId::PeachSceneStudio));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn verifies_keygen_http_signature_proof_and_rejects_tampering() {
        let rng = SystemRandom::new();
        let pkcs8 = Ed25519KeyPair::generate_pkcs8(&rng).unwrap();
        let kp = Ed25519KeyPair::from_pkcs8(pkcs8.as_ref()).unwrap();
        let pub_hex = hex_encode(kp.public_key().as_ref());

        let acct = "0a5d47cc-7fc9-4d94-b8cd-9c2d626fbf5c";
        let lic_id = "be7cd1c2-6aa2-4ecb-b1b6-b5229a204ee6";
        let path = format!("/v1/accounts/{acct}/licenses/actions/validate-key");
        let date = "Wed, 02 Dec 2026 16:34:53 GMT";
        let body = serde_json::json!({
            "meta": { "valid": true, "code": "VALID" },
            "data": { "id": lic_id, "attributes": { "maxMachines": 3, "metadata": { "tier": "PEACH_3_DEVICES" } } }
        })
        .to_string();
        let computed = digest::digest(&digest::SHA256, body.as_bytes());
        let digest_hdr = format!("sha-256={}", BASE64.encode(computed.as_ref()));
        let signing_string = format!(
            "(request-target): post {path}\nhost: api.keygen.sh\ndate: {date}\ndigest: {digest_hdr}"
        );
        let sig_b64 = BASE64.encode(kp.sign(signing_string.as_bytes()).as_ref());
        let sig_hdr = format!(
            "keyid=\"{acct}\", algorithm=\"ed25519\", signature=\"{sig_b64}\", headers=\"(request-target) host date digest\""
        );

        let proof = KeygenSignedProof {
            method: "POST".into(),
            path,
            host: "api.keygen.sh".into(),
            date: date.into(),
            digest: digest_hdr,
            signature: sig_hdr,
            body,
        };
        assert!(verify_keygen_http_signature(&proof, lic_id, &pub_hex).is_ok());
        assert!(verify_keygen_http_signature(&proof, "other-license", &pub_hex).is_err());

        let mut tampered_body = proof.clone();
        tampered_body.body = tampered_body
            .body
            .replace("PEACH_3_DEVICES", "PEACH_5_DEVICES");
        assert!(verify_keygen_http_signature(&tampered_body, lic_id, &pub_hex).is_err());
    }

    #[test]
    fn verifies_keygen_http_signature_proof_and_rejects_tampering() {
        let rng = SystemRandom::new();
        let pkcs8 = Ed25519KeyPair::generate_pkcs8(&rng).unwrap();
        let kp = Ed25519KeyPair::from_pkcs8(pkcs8.as_ref()).unwrap();
        let pub_hex = hex_encode(kp.public_key().as_ref());

        let acct = "0a5d47cc-7fc9-4d94-b8cd-9c2d626fbf5c";
        let lic_id = "be7cd1c2-6aa2-4ecb-b1b6-b5229a204ee6";
        let path = format!("/v1/accounts/{acct}/licenses/actions/validate-key");
        let date = "Wed, 02 Dec 2026 16:34:53 GMT";
        let body = serde_json::json!({
            "meta": { "valid": true, "code": "VALID" },
            "data": { "id": lic_id, "attributes": { "maxMachines": 3, "metadata": { "tier": "PEACH_3_DEVICES" } } }
        })
        .to_string();
        let computed = digest::digest(&digest::SHA256, body.as_bytes());
        let digest_hdr = format!("sha-256={}", BASE64.encode(computed.as_ref()));
        let signing_string = format!(
            "(request-target): post {path}\nhost: api.keygen.sh\ndate: {date}\ndigest: {digest_hdr}"
        );
        let sig_b64 = BASE64.encode(kp.sign(signing_string.as_bytes()).as_ref());
        let sig_hdr = format!(
            "keyid=\"{acct}\", algorithm=\"ed25519\", signature=\"{sig_b64}\", headers=\"(request-target) host date digest\""
        );

        let proof = KeygenSignedProof {
            method: "POST".into(),
            path,
            host: "api.keygen.sh".into(),
            date: date.into(),
            digest: digest_hdr,
            signature: sig_hdr,
            body,
        };
        assert!(verify_keygen_http_signature(&proof, lic_id, &pub_hex).is_ok());
        assert!(verify_keygen_http_signature(&proof, "other-license", &pub_hex).is_err());

        let mut tampered_body = proof.clone();
        tampered_body.body = tampered_body.body.replace("PEACH_3_DEVICES", "PEACH_5_DEVICES");
        assert!(verify_keygen_http_signature(&tampered_body, lic_id, &pub_hex).is_err());
    }
}
