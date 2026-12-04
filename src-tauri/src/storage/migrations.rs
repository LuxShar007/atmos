use rusqlite::{Connection, Result as SqlResult};

struct Migration {
    version: i64,
    name: &'static str,
    sql: &'static str,
}

pub const LATEST_SCHEMA_VERSION: i64 = 5;

const MIGRATIONS: &[Migration] = &[
    Migration {
        version: 1,
        name: "initial_atmos_schema",
        sql: r#"
            CREATE TABLE IF NOT EXISTS app_kv (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS widgets (
                id TEXT PRIMARY KEY,
                kind TEXT NOT NULL,
                title TEXT NOT NULL,
                visible INTEGER NOT NULL,
                x INTEGER NOT NULL,
                y INTEGER NOT NULL,
                width INTEGER NOT NULL,
                height INTEGER NOT NULL,
                opacity REAL NOT NULL,
                custom_text TEXT,
                use_theme_accent INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS imported_themes (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                author TEXT NOT NULL,
                version TEXT NOT NULL,
                raw_json TEXT NOT NULL,
                imported_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS personal_modes (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                description TEXT NOT NULL,
                scene_id TEXT NOT NULL,
                theme_id TEXT NOT NULL,
                pulse_recommended INTEGER NOT NULL,
                visible_widgets_json TEXT NOT NULL
            );
        "#,
    },
    Migration {
        version: 2,
        name: "lyrics_tracks_library",
        sql: r#"
            CREATE TABLE IF NOT EXISTS lyrics_tracks (
                track_key TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                artist TEXT NOT NULL,
                raw_lrc TEXT NOT NULL,
                source TEXT NOT NULL,
                offset_ms INTEGER NOT NULL DEFAULT 0,
                updated_at TEXT NOT NULL DEFAULT (datetime('now'))
            );
        "#,
    },
    Migration {
        version: 3,
        name: "settings_schema_upgrade_v3",
        sql: r#"
            CREATE INDEX IF NOT EXISTS idx_lyrics_tracks_updated_at
                ON lyrics_tracks (updated_at DESC);
            INSERT OR IGNORE INTO app_kv (key, value)
                VALUES ('settings_schema_version', '3');
        "#,
    },
    Migration {
        version: 4,
        name: "enable_online_lyrics_lookup_by_default_v4",
        sql: r#"
            -- The previous application default was false. Flip it once during
            -- upgrade so existing installations receive automatic lookup too.
            -- Users can still turn the feature off afterwards in Lyrics settings.
            UPDATE app_kv
               SET value = json_set(value, '$.lyricsOnlineLookup', json('true'))
             WHERE key = 'app_settings' AND json_valid(value);
        "#,
    },
    Migration {
        version: 5,
        name: "single_perimeter_ray_and_remove_video_setting_v5",
        sql: r#"
            -- All prior active edge modes now map to one perimeter ray.
            -- Also drop the obsolete YouTube URL from persisted settings.
            UPDATE app_kv
               SET value = json_set(
                   json_remove(value, '$.wallpaperYoutubeVideoUrl'),
                   '$.screenEdgeLight',
                   CASE
                       WHEN json_extract(value, '$.screenEdgeLight') IN ('steady', 'beat-orbit', 'perimeter-ray')
                           THEN 'perimeter-ray'
                       ELSE 'off'
                   END
               )
             WHERE key = 'app_settings' AND json_valid(value);
        "#,
    },
];

pub fn current_schema_version(conn: &Connection) -> SqlResult<i64> {
    conn.query_row(
        "SELECT COALESCE(MAX(version), 0) FROM schema_migrations",
        [],
        |row| row.get(0),
    )
}

pub fn apply_migrations(conn: &Connection) -> SqlResult<()> {
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS schema_migrations (
            version INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            applied_at TEXT NOT NULL DEFAULT (datetime('now'))
        );",
    )?;

    for migration in MIGRATIONS {
        let already_applied: i64 = conn.query_row(
            "SELECT COUNT(1) FROM schema_migrations WHERE version = ?1",
            [migration.version],
            |row| row.get(0),
        )?;

        if already_applied == 0 {
            let tx = conn.unchecked_transaction()?;
            tx.execute_batch(migration.sql)?;
            tx.execute(
                "INSERT INTO schema_migrations (version, name) VALUES (?1, ?2)",
                (migration.version, migration.name),
            )?;
            tx.commit()?;
        }
    }

    Ok(())
}


#[cfg(test)]
mod tests {
    use super::*;

    fn connection_at_version(version: i64, settings_json: &str) -> Connection {
        let connection = Connection::open_in_memory().expect("in-memory database");
        connection
            .execute_batch(
                "CREATE TABLE schema_migrations (
                    version INTEGER PRIMARY KEY,
                    name TEXT NOT NULL,
                    applied_at TEXT NOT NULL DEFAULT (datetime('now'))
                );
                CREATE TABLE app_kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
                CREATE TABLE lyrics_tracks (
                    track_key TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    artist TEXT NOT NULL,
                    raw_lrc TEXT NOT NULL,
                    source TEXT NOT NULL,
                    offset_ms INTEGER NOT NULL DEFAULT 0,
                    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
                );",
            )
            .expect("base migration tables");
        for applied in 1..=version {
            connection
                .execute(
                    "INSERT INTO schema_migrations (version, name) VALUES (?1, ?2)",
                    (applied, format!("migration_{applied}")),
                )
                .expect("seed migration history");
        }
        connection
            .execute(
                "INSERT INTO app_kv (key, value) VALUES ('app_settings', ?1)",
                [settings_json],
            )
            .expect("seed application settings");
        connection
    }

    #[test]
    fn upgrades_legacy_wallpaper_settings_and_enables_online_lyrics_once() {
        let connection = connection_at_version(
            3,
            r#"{
                "lyricsOnlineLookup": false,
                "screenEdgeLight": "steady",
                "wallpaperYoutubeVideoUrl": "https://youtube.com/watch?v=old"
            }"#,
        );

        apply_migrations(&connection).expect("latest migrations should apply");

        let raw: String = connection
            .query_row(
                "SELECT value FROM app_kv WHERE key = 'app_settings'",
                [],
                |row| row.get(0),
            )
            .expect("updated settings should exist");
        let settings: serde_json::Value =
            serde_json::from_str(&raw).expect("settings JSON should remain valid");

        assert!(settings["lyricsOnlineLookup"].as_bool().unwrap());
        assert_eq!(settings["screenEdgeLight"], "perimeter-ray");
        assert!(settings.get("wallpaperYoutubeVideoUrl").is_none());
        assert_eq!(current_schema_version(&connection).unwrap(), LATEST_SCHEMA_VERSION);
    }

    #[test]
    fn new_wallpaper_migration_preserves_a_user_opt_out_of_online_lyrics() {
        let connection = connection_at_version(
            4,
            r#"{
                "lyricsOnlineLookup": false,
                "screenEdgeLight": "beat-orbit",
                "wallpaperYoutubeVideoUrl": ""
            }"#,
        );

        apply_migrations(&connection).expect("version 5 migration should apply");

        let raw: String = connection
            .query_row(
                "SELECT value FROM app_kv WHERE key = 'app_settings'",
                [],
                |row| row.get(0),
            )
            .expect("updated settings should exist");
        let settings: serde_json::Value =
            serde_json::from_str(&raw).expect("settings JSON should remain valid");

        assert!(!settings["lyricsOnlineLookup"].as_bool().unwrap());
        assert_eq!(settings["screenEdgeLight"], "perimeter-ray");
        assert!(settings.get("wallpaperYoutubeVideoUrl").is_none());
    }
}
