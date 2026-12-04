use serde::{Deserialize, Serialize};
use std::time::Duration;

const RELEASES_API_URL: &str =
    "https://api.github.com/repos/LuxShar007/atmos-releases/releases?per_page=100";
const TRUSTED_ASSET_PREFIX: &str =
    "https://github.com/LuxShar007/atmos-releases/releases/download/";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum UpdateChannel {
    Stable,
    Beta,
}

impl UpdateChannel {
    pub fn parse(value: &str) -> Result<Self, String> {
        match value.trim().to_ascii_lowercase().as_str() {
            "stable" => Ok(Self::Stable),
            "beta" => Ok(Self::Beta),
            _ => Err("Unsupported Atmos update channel.".into()),
        }
    }

    fn manifest_name(self) -> &'static str {
        match self {
            Self::Stable => "latest.json",
            Self::Beta => "latest-beta.json",
        }
    }
}

#[derive(Debug, Deserialize)]
struct GithubRelease {
    #[serde(default)]
    draft: bool,
    #[serde(default)]
    prerelease: bool,
    published_at: Option<String>,
    #[serde(default)]
    assets: Vec<GithubReleaseAsset>,
}

#[derive(Debug, Deserialize)]
struct GithubReleaseAsset {
    name: String,
    browser_download_url: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppUpdateInfo {
    pub version: String,
    pub body: Option<String>,
    pub date: Option<String>,
    pub manifest_url: String,
    pub signature_present: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppUpdateCheck {
    pub channel: String,
    pub manifest_available: bool,
    pub update: Option<AppUpdateInfo>,
    pub message: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppUpdateProgress {
    pub stage: String,
    pub downloaded_bytes: u64,
    pub total_bytes: Option<u64>,
}

fn select_manifest_asset(
    releases: &[GithubRelease],
    channel: UpdateChannel,
) -> Option<String> {
    let manifest_name = channel.manifest_name();

    releases
        .iter()
        .filter(|release| {
            !release.draft
                && release.published_at.is_some()
                && match channel {
                    UpdateChannel::Stable => !release.prerelease,
                    UpdateChannel::Beta => release.prerelease,
                }
        })
        .filter_map(|release| {
            let published_at = release.published_at.as_deref()?;
            let asset = release.assets.iter().find(|asset| asset.name == manifest_name)?;
            Some((published_at, asset.browser_download_url.as_str()))
        })
        .max_by(|(date_a, _), (date_b, _)| date_a.cmp(date_b))
        .map(|(_, url)| url.to_string())
        .filter(|url| url.starts_with(TRUSTED_ASSET_PREFIX))
}

pub async fn resolve_published_manifest(
    channel: UpdateChannel,
) -> Result<Option<String>, String> {
    let client = reqwest::Client::builder()
        .user_agent(format!("AtmosUpdater/{}", env!("CARGO_PKG_VERSION")))
        .timeout(Duration::from_secs(12))
        .build()
        .map_err(|error| format!("Could not prepare the update service: {error}"))?;

    let response = client
        .get(RELEASES_API_URL)
        .header(reqwest::header::ACCEPT, "application/vnd.github+json")
        .send()
        .await
        .map_err(|error| format!("Could not reach the Atmos release service: {error}"))?;

    let status = response.status();
    if !status.is_success() {
        let detail = response.text().await.unwrap_or_default();
        let detail = detail.chars().take(240).collect::<String>();
        return Err(format!(
            "Atmos release service returned HTTP {status}. {detail}"
        ));
    }

    let body = response
        .text()
        .await
        .map_err(|error| format!("Could not read the Atmos release index: {error}"))?;
    let releases: Vec<GithubRelease> = serde_json::from_str(&body)
        .map_err(|error| format!("Atmos release index was not valid JSON: {error}"))?;

    Ok(select_manifest_asset(&releases, channel))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn release(
        draft: bool,
        prerelease: bool,
        published_at: Option<&str>,
        manifest_name: &str,
        manifest_url: &str,
    ) -> GithubRelease {
        GithubRelease {
            draft,
            prerelease,
            published_at: published_at.map(str::to_string),
            assets: vec![GithubReleaseAsset {
                name: manifest_name.to_string(),
                browser_download_url: manifest_url.to_string(),
            }],
        }
    }

    #[test]
    fn stable_channel_uses_latest_published_stable_manifest_only() {
        let releases = vec![
            release(
                false,
                false,
                Some("2026-12-01T12:00:00Z"),
                "latest.json",
                "https://github.com/LuxShar007/atmos-releases/releases/download/v1.0.0/latest.json",
            ),
            release(
                false,
                true,
                Some("2026-12-03T12:00:00Z"),
                "latest-beta.json",
                "https://github.com/LuxShar007/atmos-releases/releases/download/v1.0.1-rc.2/latest-beta.json",
            ),
            release(
                true,
                false,
                None,
                "latest.json",
                "https://github.com/LuxShar007/atmos-releases/releases/download/v1.0.1/latest.json",
            ),
        ];

        assert_eq!(
            select_manifest_asset(&releases, UpdateChannel::Stable).as_deref(),
            Some("https://github.com/LuxShar007/atmos-releases/releases/download/v1.0.0/latest.json")
        );
    }

    #[test]
    fn beta_channel_uses_latest_published_prerelease_and_skips_drafts() {
        let releases = vec![
            release(
                false,
                true,
                Some("2026-12-02T12:00:00Z"),
                "latest-beta.json",
                "https://github.com/LuxShar007/atmos-releases/releases/download/v1.0.1-rc.2/latest-beta.json",
            ),
            release(
                true,
                true,
                None,
                "latest-beta.json",
                "https://github.com/LuxShar007/atmos-releases/releases/download/v1.0.1-rc.4/latest-beta.json",
            ),
        ];

        assert_eq!(
            select_manifest_asset(&releases, UpdateChannel::Beta).as_deref(),
            Some("https://github.com/LuxShar007/atmos-releases/releases/download/v1.0.1-rc.2/latest-beta.json")
        );
    }

    #[test]
    fn missing_stable_manifest_is_reported_as_not_published_not_as_a_fake_endpoint() {
        let releases = vec![release(
            false,
            false,
            Some("2026-12-01T12:00:00Z"),
            "SHA256SUMS.txt",
            "https://github.com/LuxShar007/atmos-releases/releases/download/v1.0.0/SHA256SUMS.txt",
        )];

        assert_eq!(select_manifest_asset(&releases, UpdateChannel::Stable), None);
    }

    #[test]
    fn rejects_manifest_assets_outside_the_trusted_release_repository() {
        let releases = vec![release(
            false,
            false,
            Some("2026-12-01T12:00:00Z"),
            "latest.json",
            "https://evil.example/latest.json",
        )];

        assert_eq!(select_manifest_asset(&releases, UpdateChannel::Stable), None);
    }
}
