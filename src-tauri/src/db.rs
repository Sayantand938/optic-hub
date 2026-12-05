//! The shop's records on disk: one SQLite file in the app's data folder.
//!
//! Every collection (customers, orders…) is a table of JSON documents keyed by id, so the TypeScript core
//! stays the single owner of the business rules and of the records' shape, while SQLite gives the app
//! crash-safe, transactional, offline storage. A change is a list of upserts and deletes applied in one
//! transaction: either all of it reaches the disk or none of it does.

use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

/// The tables of records. Anything else is refused, so a request can never name an arbitrary table.
pub const COLLECTIONS: [&str; 7] = [
    "customers",
    "consultants",
    "staff",
    "orders",
    "drafts",
    "appointments",
    "lenses",
];
/// Single values: the shop's settings and the device's preferences (theme, print size…).
pub const KV: &str = "kv";

/// How many automatic daily backups are kept.
const KEEP_BACKUPS: usize = 14;

/// The schema, one entry per version. A database opened by an older app is upgraded in order.
const MIGRATIONS: &[&str] = &[
    // 1: a table of JSON documents per collection, and a key-value table.
    r#"
    CREATE TABLE customers    (id TEXT PRIMARY KEY, data TEXT NOT NULL CHECK (json_valid(data)), updated_at TEXT NOT NULL);
    CREATE TABLE consultants  (id TEXT PRIMARY KEY, data TEXT NOT NULL CHECK (json_valid(data)), updated_at TEXT NOT NULL);
    CREATE TABLE staff        (id TEXT PRIMARY KEY, data TEXT NOT NULL CHECK (json_valid(data)), updated_at TEXT NOT NULL);
    CREATE TABLE orders       (id TEXT PRIMARY KEY, data TEXT NOT NULL CHECK (json_valid(data)), updated_at TEXT NOT NULL);
    CREATE TABLE drafts       (id TEXT PRIMARY KEY, data TEXT NOT NULL CHECK (json_valid(data)), updated_at TEXT NOT NULL);
    CREATE TABLE appointments (id TEXT PRIMARY KEY, data TEXT NOT NULL CHECK (json_valid(data)), updated_at TEXT NOT NULL);
    CREATE TABLE lenses       (id TEXT PRIMARY KEY, data TEXT NOT NULL CHECK (json_valid(data)), updated_at TEXT NOT NULL);
    CREATE TABLE kv           (key TEXT PRIMARY KEY, value TEXT NOT NULL CHECK (json_valid(value)), updated_at TEXT NOT NULL);
    CREATE INDEX orders_by_customer ON orders (json_extract(data, '$.customerId'));
    CREATE INDEX orders_by_date ON orders (json_extract(data, '$.date'));
    CREATE INDEX appointments_by_date ON appointments (json_extract(data, '$.date'));
    "#,
];

/// One change: `data` (a JSON document) replaces the record, or `None` deletes it.
#[derive(Debug, Deserialize)]
pub struct Op {
    pub table: String,
    pub id: String,
    pub data: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Backup {
    pub name: String,
    pub path: String,
    pub size_bytes: u64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Info {
    pub path: String,
    pub size_bytes: u64,
    pub backup_dir: String,
    pub backups: Vec<Backup>,
    pub sqlite_version: String,
}

pub struct Db {
    conn: Connection,
    path: PathBuf,
    backup_dir: PathBuf,
}

fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}

fn check_table(table: &str) -> Result<(), String> {
    if table == KV || COLLECTIONS.contains(&table) {
        Ok(())
    } else {
        Err(format!("Unknown table: {table}"))
    }
}

impl Db {
    /// Open (or create) the database at `path`, upgrade its schema and tune it for a desktop app.
    pub fn open(path: &Path) -> Result<Db, String> {
        if let Some(dir) = path.parent() {
            fs::create_dir_all(dir).map_err(err)?;
        }
        let conn = Connection::open(path).map_err(err)?;
        // WAL keeps reads fast while a write is in progress and survives a crash mid-write.
        conn.execute_batch(
            "PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;",
        )
        .map_err(err)?;
        let db = Db {
            conn,
            path: path.to_path_buf(),
            backup_dir: path.parent().unwrap_or(Path::new(".")).join("backups"),
        };
        db.migrate()?;
        Ok(db)
    }

    fn migrate(&self) -> Result<(), String> {
        let version: usize = self
            .conn
            .query_row("PRAGMA user_version", [], |r| r.get(0))
            .map_err(err)?;
        for (i, sql) in MIGRATIONS.iter().enumerate().skip(version) {
            let tx = self.conn.unchecked_transaction().map_err(err)?;
            tx.execute_batch(sql).map_err(err)?;
            tx.execute_batch(&format!("PRAGMA user_version = {}", i + 1))
                .map_err(err)?;
            tx.commit().map_err(err)?;
        }
        Ok(())
    }

    /// Everything stored, as one JSON text: `{"fresh":bool,"collections":{"customers":[…],…},"kv":{"settings":…}}`.
    /// The documents are already JSON, so they are joined as they are instead of being parsed and written again.
    pub fn load(&self) -> Result<String, String> {
        let mut out = String::with_capacity(64 * 1024);
        let mut empty = true;
        out.push_str("{\"collections\":{");
        for (n, table) in COLLECTIONS.iter().enumerate() {
            if n > 0 {
                out.push(',');
            }
            out.push_str(&format!("\"{table}\":["));
            // rowid keeps the order records were first added in; an update keeps a record's place.
            let mut stmt = self
                .conn
                .prepare(&format!("SELECT data FROM {table} ORDER BY rowid"))
                .map_err(err)?;
            let mut rows = stmt.query([]).map_err(err)?;
            let mut first = true;
            while let Some(row) = rows.next().map_err(err)? {
                if !first {
                    out.push(',');
                }
                first = false;
                empty = false;
                out.push_str(row.get_ref(0).map_err(err)?.as_str().map_err(err)?);
            }
            out.push(']');
        }
        out.push_str("},\"kv\":{");
        let mut stmt = self
            .conn
            .prepare("SELECT key, value FROM kv ORDER BY key")
            .map_err(err)?;
        let mut rows = stmt.query([]).map_err(err)?;
        let mut first = true;
        while let Some(row) = rows.next().map_err(err)? {
            if !first {
                out.push(',');
            }
            first = false;
            let key: String = row.get(0).map_err(err)?;
            if key == "settings" {
                empty = false;
            }
            out.push_str(&serde_json::to_string(&key).map_err(err)?);
            out.push(':');
            out.push_str(row.get_ref(1).map_err(err)?.as_str().map_err(err)?);
        }
        out.push_str(&format!("}},\"fresh\":{empty}}}"));
        Ok(out)
    }

    /// Apply every change in one transaction: all of them are stored, or none.
    pub fn apply(&mut self, ops: &[Op]) -> Result<(), String> {
        let now = now_iso();
        let tx = self.conn.transaction().map_err(err)?;
        for op in ops {
            check_table(&op.table)?;
            let key = if op.table == KV { "key" } else { "id" };
            let value = if op.table == KV { "value" } else { "data" };
            match &op.data {
                Some(data) => {
                    // ON CONFLICT … DO UPDATE keeps the row (and its place); INSERT OR REPLACE would move it to the end.
                    let sql = format!(
                        "INSERT INTO {t} ({key}, {value}, updated_at) VALUES (?1, ?2, ?3) \
                         ON CONFLICT({key}) DO UPDATE SET {value} = excluded.{value}, updated_at = excluded.updated_at",
                        t = op.table
                    );
                    tx.execute(&sql, params![op.id, data, now]).map_err(err)?;
                }
                None => {
                    tx.execute(
                        &format!("DELETE FROM {} WHERE {key} = ?1", op.table),
                        params![op.id],
                    )
                    .map_err(err)?;
                }
            }
        }
        tx.commit().map_err(err)
    }

    /// A consistent copy of the whole database in the backup folder, named after `stem`. Returns its path.
    pub fn backup(&self, stem: &str) -> Result<PathBuf, String> {
        fs::create_dir_all(&self.backup_dir).map_err(err)?;
        let target = self.backup_dir.join(format!("{stem}.db"));
        if target.exists() {
            fs::remove_file(&target).map_err(err)?;
        }
        // VACUUM INTO writes a compact, consistent snapshot even while the app is running.
        self.conn
            .execute("VACUUM INTO ?1", params![target.to_string_lossy()])
            .map_err(err)?;
        Ok(target)
    }

    /// Once a day: a dated backup, keeping the newest few. Does nothing on a day that already has one.
    pub fn daily_backup(&self) -> Result<Option<PathBuf>, String> {
        let stem = format!("optic-hub-{}", today_utc());
        if self.backup_dir.join(format!("{stem}.db")).exists() {
            return Ok(None);
        }
        let has_records: bool = self
            .conn
            .query_row(
                "SELECT EXISTS (SELECT 1 FROM kv WHERE key = 'settings')",
                [],
                |r| r.get(0),
            )
            .optional()
            .map_err(err)?
            .unwrap_or(false);
        if !has_records {
            return Ok(None);
        }
        let path = self.backup(&stem)?;
        let mut daily: Vec<Backup> = self
            .backups()?
            .into_iter()
            .filter(|b| is_daily(&b.name))
            .collect();
        // Names carry the date, so sorting by name is sorting by day; the newest stay.
        daily.sort_by(|a, b| b.name.cmp(&a.name));
        for old in daily.iter().skip(KEEP_BACKUPS) {
            let _ = fs::remove_file(&old.path);
        }
        Ok(Some(path))
    }

    pub fn backups(&self) -> Result<Vec<Backup>, String> {
        let mut out = Vec::new();
        if let Ok(entries) = fs::read_dir(&self.backup_dir) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.extension().is_some_and(|e| e == "db") {
                    out.push(Backup {
                        name: entry.file_name().to_string_lossy().into_owned(),
                        path: path.to_string_lossy().into_owned(),
                        size_bytes: entry.metadata().map(|m| m.len()).unwrap_or(0),
                    });
                }
            }
        }
        out.sort_by(|a, b| b.name.cmp(&a.name));
        Ok(out)
    }

    pub fn info(&self) -> Result<Info, String> {
        let page_count: u64 = self
            .conn
            .query_row("PRAGMA page_count", [], |r| r.get(0))
            .map_err(err)?;
        let page_size: u64 = self
            .conn
            .query_row("PRAGMA page_size", [], |r| r.get(0))
            .map_err(err)?;
        let sqlite_version: String = self
            .conn
            .query_row("SELECT sqlite_version()", [], |r| r.get(0))
            .map_err(err)?;
        Ok(Info {
            path: self.path.to_string_lossy().into_owned(),
            size_bytes: page_count * page_size,
            backup_dir: self.backup_dir.to_string_lossy().into_owned(),
            backups: self.backups()?,
            sqlite_version,
        })
    }
}

fn is_daily(name: &str) -> bool {
    name.len() == "optic-hub-0000-00-00.db".len()
        && name.starts_with("optic-hub-")
        && name.ends_with(".db")
}

/// Today's date (UTC) as YYYY-MM-DD, without pulling in a date library.
fn today_utc() -> String {
    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let (y, m, d) = civil_from_days((secs / 86_400) as i64);
    format!("{y:04}-{m:02}-{d:02}")
}

fn now_iso() -> String {
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default();
    let secs = now.as_secs();
    let (y, m, d) = civil_from_days((secs / 86_400) as i64);
    let rem = secs % 86_400;
    format!(
        "{y:04}-{m:02}-{d:02}T{:02}:{:02}:{:02}.{:03}Z",
        rem / 3600,
        rem % 3600 / 60,
        rem % 60,
        now.subsec_millis()
    )
}

/// Days since 1970-01-01 to a calendar date (Howard Hinnant's algorithm).
fn civil_from_days(z: i64) -> (i64, u32, u32) {
    let z = z + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = (doy - (153 * mp + 2) / 5 + 1) as u32;
    let m = if mp < 10 { mp + 3 } else { mp - 9 } as u32;
    (if m <= 2 { y + 1 } else { y }, m, d)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp() -> (tempfile::TempDir, Db) {
        let dir = tempfile::tempdir().unwrap();
        let db = Db::open(&dir.path().join("test.db")).unwrap();
        (dir, db)
    }

    fn up(table: &str, id: &str, data: &str) -> Op {
        Op {
            table: table.into(),
            id: id.into(),
            data: Some(data.into()),
        }
    }

    #[test]
    fn fresh_database_is_empty() {
        let (_dir, db) = temp();
        let v: serde_json::Value = serde_json::from_str(&db.load().unwrap()).unwrap();
        assert_eq!(v["fresh"], true);
        assert_eq!(v["collections"]["orders"], serde_json::json!([]));
    }

    #[test]
    fn upserts_keep_their_place_and_deletes_remove() {
        let (_dir, mut db) = temp();
        db.apply(&[
            up("customers", "a", r#"{"id":"a","n":1}"#),
            up("customers", "b", r#"{"id":"b"}"#),
        ])
        .unwrap();
        db.apply(&[
            up("customers", "a", r#"{"id":"a","n":2}"#),
            up("kv", "settings", r#"{"shopName":"X"}"#),
        ])
        .unwrap();
        let v: serde_json::Value = serde_json::from_str(&db.load().unwrap()).unwrap();
        assert_eq!(v["fresh"], false);
        assert_eq!(v["collections"]["customers"][0]["n"], 2);
        assert_eq!(v["collections"]["customers"][1]["id"], "b");
        assert_eq!(v["kv"]["settings"]["shopName"], "X");
        db.apply(&[Op {
            table: "customers".into(),
            id: "a".into(),
            data: None,
        }])
        .unwrap();
        let v: serde_json::Value = serde_json::from_str(&db.load().unwrap()).unwrap();
        assert_eq!(v["collections"]["customers"].as_array().unwrap().len(), 1);
    }

    #[test]
    fn a_bad_change_stores_nothing() {
        let (_dir, mut db) = temp();
        let bad = db.apply(&[
            up("orders", "1", r#"{"id":"1"}"#),
            up("orders", "2", "not json"),
        ]);
        assert!(bad.is_err());
        assert!(db.apply(&[up("sqlite_master", "x", "{}")]).is_err());
        let v: serde_json::Value = serde_json::from_str(&db.load().unwrap()).unwrap();
        assert_eq!(v["collections"]["orders"], serde_json::json!([]));
    }

    #[test]
    fn reopening_keeps_records_and_backups_work() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("shop.db");
        {
            let mut db = Db::open(&path).unwrap();
            db.apply(&[
                up("kv", "settings", "{}"),
                up("lenses", "l", r#"{"id":"l"}"#),
            ])
            .unwrap();
            assert!(db.daily_backup().unwrap().is_some());
            assert!(db.daily_backup().unwrap().is_none(), "one backup a day");
            assert_eq!(db.info().unwrap().backups.len(), 1);
        }
        let db = Db::open(&path).unwrap();
        let v: serde_json::Value = serde_json::from_str(&db.load().unwrap()).unwrap();
        assert_eq!(v["collections"]["lenses"][0]["id"], "l");
    }

    #[test]
    fn dates() {
        assert_eq!(civil_from_days(0), (1970, 1, 1));
        assert_eq!(civil_from_days(19_723), (2024, 1, 1));
        assert_eq!(civil_from_days(20_513), (2026, 3, 1));
        assert!(is_daily("optic-hub-2026-12-05.db"));
        assert!(!is_daily("manual-2026-12-05.db"));
    }
}
