use crate::themes::AtmosTheme;
use thiserror::Error;

pub const MAX_THEME_BYTES: usize = 128 * 1024;

#[derive(Debug, Error)]
pub enum ThemeValidationError {
    #[error("Theme exceeds maximum size of {MAX_THEME_BYTES} bytes.")]
    PayloadTooLarge,
    #[error("Invalid .atmos JSON structure: {0}")]
    InvalidJson(String),
    #[error("Unsupported schemaVersion {0}; expected 1.")]
    UnsupportedSchemaVersion(u32),
    #[error("Field `{0}` failed validation: {1}")]
    InvalidField(&'static str, String),
    #[error("Disallowed script-like or external resource sequence in `{0}`.")]
    UnsafeContent(&'static str),
}

pub fn validate_atmos_theme_json(raw: &str) -> Result<AtmosTheme, ThemeValidationError> {
    if raw.len() > MAX_THEME_BYTES {
        return Err(ThemeValidationError::PayloadTooLarge);
    }

    let mut theme: AtmosTheme =
        serde_json::from_str(raw).map_err(|e| ThemeValidationError::InvalidJson(e.to_string()))?;

    if theme.schema_version != 1 {
        return Err(ThemeValidationError::UnsupportedSchemaVersion(
            theme.schema_version,
        ));
    }

    validate_theme_id(&theme.id)?;
    theme.name = validate_safe_text("name", &theme.name, 1, 64)?;
    theme.author = validate_safe_text("author", &theme.author, 1, 64)?;
    validate_semver(&theme.version)?;
    theme.description = validate_safe_text("description", &theme.description, 0, 240)?;

    theme.colors.background = validate_hex("colors.background", &theme.colors.background)?;
    theme.colors.surface = validate_hex("colors.surface", &theme.colors.surface)?;
    theme.colors.surface_elevated =
        validate_hex("colors.surfaceElevated", &theme.colors.surface_elevated)?;
    theme.colors.accent = validate_hex("colors.accent", &theme.colors.accent)?;
    theme.colors.highlight = validate_hex("colors.highlight", &theme.colors.highlight)?;
    theme.colors.text_primary = validate_hex("colors.textPrimary", &theme.colors.text_primary)?;
    theme.colors.text_secondary =
        validate_hex("colors.textSecondary", &theme.colors.text_secondary)?;
    theme.colors.border = validate_hex("colors.border", &theme.colors.border)?;

    validate_range(
        "typography.baseScale",
        theme.typography.base_scale,
        0.85,
        1.25,
    )?;
    validate_range(
        "motion.animationIntensity",
        theme.motion.animation_intensity,
        0.0,
        1.5,
    )?;
    validate_range("motion.glassOpacity", theme.motion.glass_opacity, 0.2, 0.95)?;
    validate_range("motion.blurRadius", theme.motion.blur_radius, 0.0, 40.0)?;

    Ok(theme)
}

fn validate_theme_id(id: &str) -> Result<(), ThemeValidationError> {
    if id.len() < 2 || id.len() > 49 {
        return Err(ThemeValidationError::InvalidField(
            "id",
            "must be 2..49 characters".into(),
        ));
    }
    let mut chars = id.chars();
    let Some(first) = chars.next() else {
        return Err(ThemeValidationError::InvalidField(
            "id",
            "cannot be empty".into(),
        ));
    };
    if !(first.is_ascii_lowercase() || first.is_ascii_digit()) {
        return Err(ThemeValidationError::InvalidField(
            "id",
            "must begin with lowercase ASCII letter or digit".into(),
        ));
    }
    if !chars.all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-') {
        return Err(ThemeValidationError::InvalidField(
            "id",
            "must contain only lowercase letters, digits, or hyphens".into(),
        ));
    }
    Ok(())
}

fn validate_semver(version: &str) -> Result<(), ThemeValidationError> {
    let parts: Vec<&str> = version.split('.').collect();
    if parts.len() != 3
        || parts
            .iter()
            .any(|p| p.is_empty() || !p.chars().all(|c| c.is_ascii_digit()))
    {
        return Err(ThemeValidationError::InvalidField(
            "version",
            "must use major.minor.patch numeric format".into(),
        ));
    }
    Ok(())
}

fn validate_safe_text(
    field: &'static str,
    input: &str,
    min_len: usize,
    max_len: usize,
) -> Result<String, ThemeValidationError> {
    let trimmed = input.trim();
    if trimmed.chars().count() < min_len || trimmed.chars().count() > max_len {
        return Err(ThemeValidationError::InvalidField(
            field,
            format!("length must be between {min_len} and {max_len}"),
        ));
    }
    if trimmed.chars().any(|c| c.is_control() && c != '\n') {
        return Err(ThemeValidationError::InvalidField(
            field,
            "contains disallowed control characters".into(),
        ));
    }
    let lower = trimmed.to_ascii_lowercase();
    for forbidden in [
        "<script",
        "javascript:",
        "expression(",
        "url(",
        "@import",
        "file://",
        "data:",
    ] {
        if lower.contains(forbidden) {
            return Err(ThemeValidationError::UnsafeContent(field));
        }
    }
    Ok(trimmed.to_string())
}

fn validate_hex(field: &'static str, color: &str) -> Result<String, ThemeValidationError> {
    let bytes = color.as_bytes();
    if bytes.len() != 7 || bytes[0] != b'#' || !bytes[1..].iter().all(|b| b.is_ascii_hexdigit()) {
        return Err(ThemeValidationError::InvalidField(
            field,
            "must be a 6-digit hex color (#RRGGBB)".into(),
        ));
    }
    Ok(color.to_ascii_uppercase())
}

fn validate_range(
    field: &'static str,
    value: f64,
    min: f64,
    max: f64,
) -> Result<(), ThemeValidationError> {
    if !value.is_finite() || value < min || value > max {
        return Err(ThemeValidationError::InvalidField(
            field,
            format!("must be between {min} and {max}"),
        ));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_valid_declarative_theme() {
        let json = include_str!("../../../themes/atmos-obsidian.atmos.json");
        let parsed = validate_atmos_theme_json(json).expect("built-in theme should validate");
        assert_eq!(parsed.id, "atmos-obsidian");
        assert_eq!(parsed.colors.accent, "#7C5CFF");
    }

    #[test]
    fn rejects_script_injection_and_unknown_fields() {
        let malicious = r##"{
          "schemaVersion": 1,
          "id": "bad-theme",
          "name": "<script>alert(1)</script>",
          "author": "Attacker",
          "version": "1.0.0",
          "description": "unsafe",
          "colors": {
            "background": "#09090B",
            "surface": "#121216",
            "surfaceElevated": "#18181D",
            "accent": "#7C5CFF",
            "highlight": "#B8A9FF",
            "textPrimary": "#F5F5F7",
            "textSecondary": "#9A9AA6",
            "border": "#26262E"
          },
          "typography": { "fontFamily": "inter", "baseScale": 1.0 },
          "motion": { "animationIntensity": 0.8, "glassOpacity": 0.7, "blurRadius": 20 },
          "defaultSceneId": "drift"
        }"##;

        let err = validate_atmos_theme_json(malicious).unwrap_err();
        assert!(matches!(err, ThemeValidationError::UnsafeContent("name")));
    }

    #[test]
    fn rejects_oversized_malformed_and_unsupported_schema_imports() {
        let oversized = "a".repeat(MAX_THEME_BYTES + 1);
        assert!(matches!(
            validate_atmos_theme_json(&oversized),
            Err(ThemeValidationError::PayloadTooLarge)
        ));

        assert!(matches!(
            validate_atmos_theme_json("{not valid json"),
            Err(ThemeValidationError::InvalidJson(_))
        ));

        let v2 = include_str!("../../../themes/atmos-obsidian.atmos.json")
            .replace("\"schemaVersion\": 1", "\"schemaVersion\": 2");
        assert!(matches!(
            validate_atmos_theme_json(&v2),
            Err(ThemeValidationError::UnsupportedSchemaVersion(2))
        ));
    }

    #[test]
    fn rejects_invalid_values_and_unsafe_paths_in_atmos_imports() {
        let base = include_str!("../../../themes/atmos-obsidian.atmos.json");

        let bad_id = base.replace("\"id\": \"atmos-obsidian\"", "\"id\": \"../../evil\"");
        assert!(matches!(
            validate_atmos_theme_json(&bad_id),
            Err(ThemeValidationError::InvalidField("id", _))
        ));

        let bad_hex = base.replace("#7C5CFF", "#GGGGGG");
        assert!(matches!(
            validate_atmos_theme_json(&bad_hex),
            Err(ThemeValidationError::InvalidField("colors.accent", _))
        ));

        let bad_scale = base.replace("\"baseScale\": 1.0", "\"baseScale\": 4.5");
        assert!(matches!(
            validate_atmos_theme_json(&bad_scale),
            Err(ThemeValidationError::InvalidField(
                "typography.baseScale",
                _
            ))
        ));

        let mut v: serde_json::Value = serde_json::from_str(base).expect("valid json");
        v["description"] =
            serde_json::Value::String("Load file://C:/Windows/System32/cmd.exe".into());
        let unsafe_uri = v.to_string();
        assert!(matches!(
            validate_atmos_theme_json(&unsafe_uri),
            Err(ThemeValidationError::UnsafeContent("description"))
        ));
    }
}
