//! Persistent task/project domain. No Tauri or windowing dependencies.
use rusqlite::{params, Connection, OptionalExtension, Transaction};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    path::Path,
    time::{Duration, SystemTime, UNIX_EPOCH},
};

pub mod activity_commands;
mod calendar;
pub mod calendar_series;
pub mod content_commands;
pub mod feed_commands;
pub mod participant_commands;
pub mod reminder_commands;
pub mod reminder_store;
mod sample_data;
pub mod search_store;

const BASE: &str = include_str!("../../migrations/001_initial_schema.sql");
const INDEXES: &str = include_str!("../../migrations/003_query_optimization_indexes.sql");
const BOARDS: &str = include_str!("../../migrations/004_project_board_contexts.sql");
const STATUSES: [&str; 3] = ["PENDING", "IN_PROGRESS", "COMPLETED"];
#[derive(Debug, Serialize)]
pub struct Error {
    pub code: String,
    pub message: String,
}
pub type Result<T> = std::result::Result<T, Error>;
fn fail(code: &str, message: impl Into<String>) -> Error {
    Error {
        code: code.into(),
        message: message.into(),
    }
}
impl From<rusqlite::Error> for Error {
    fn from(e: rusqlite::Error) -> Self {
        let code = match &e {
            rusqlite::Error::SqliteFailure(x, _)
                if matches!(
                    x.code,
                    rusqlite::ErrorCode::DatabaseBusy | rusqlite::ErrorCode::DatabaseLocked
                ) =>
            {
                "BUSY"
            }
            _ => "PERSISTENCE",
        };
        fail(code, e.to_string())
    }
}
fn hash(s: &str) -> String {
    format!("{:x}", Sha256::digest(s.as_bytes()))
}
fn exists(c: &Connection, name: &str) -> Result<bool> {
    Ok(c.query_row(
        "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name=?1)",
        [name],
        |r| r.get(0),
    )?)
}
fn check_integrity(c: &Connection) -> Result<()> {
    let integrity: String = c.query_row("PRAGMA integrity_check", [], |r| r.get(0))?;
    let fk = c.prepare("PRAGMA foreign_key_check")?.exists([])?;
    if integrity != "ok" || fk {
        return Err(fail(
            "UNSUPPORTED_SCHEMA",
            "Database integrity/foreign key check failed; restore or repair before upgrade",
        ));
    }
    Ok(())
}
fn validate_legacy(c: &Connection) -> Result<()> {
    for (table, required) in [
        (
            "tasks",
            vec![
                "id",
                "title",
                "description",
                "due_date",
                "priority",
                "status",
                "category_id",
                "recurring_rule_id",
                "kanban_column_id",
                "kanban_order",
                "completed_at",
                "created_at",
                "updated_at",
            ],
        ),
        ("kanban_columns", vec!["id", "name", "column_order"]),
        ("events", vec!["id", "start_time", "end_time"]),
        ("notes", vec!["id", "content"]),
        ("settings", vec!["key", "value"]),
    ] {
        let cols: Vec<String> = c
            .prepare(&format!("PRAGMA table_info({table})"))?
            .query_map([], |r| r.get(1))?
            .collect::<std::result::Result<_, _>>()?;
        if required.iter().any(|x| !cols.iter().any(|v| v == x)) {
            return Err(fail(
                "UNSUPPORTED_SCHEMA",
                format!("Unsupported legacy {table} schema"),
            ));
        }
    }
    let bad: i64 = c.query_row("SELECT count(*) FROM tasks WHERE status NOT IN ('PENDING','IN_PROGRESS','COMPLETED') OR (kanban_column_id IS NOT NULL AND kanban_column_id NOT IN (SELECT id FROM kanban_columns))", [], |r|r.get(0))?;
    if bad > 0 {
        return Err(fail(
            "UNSUPPORTED_SCHEMA",
            "Unknown task statuses or orphan column references; original database retained",
        ));
    }
    check_integrity(c)
}

pub struct Database {
    conn: Connection,
}
impl Database {
    pub fn open(path: impl AsRef<Path>) -> Result<Self> {
        let path = path.as_ref();
        if let Some(parent) = path.parent() {
            if !parent.as_os_str().is_empty() {
                std::fs::create_dir_all(parent).map_err(|e| fail("PERSISTENCE", e.to_string()))?;
            }
        }
        let mut conn = Connection::open(path)?;
        conn.busy_timeout(Duration::from_secs(3))?;
        conn.pragma_update(None, "foreign_keys", true)?;
        let legacy = exists(&conn, "tasks")?;
        let ledger = exists(&conn, "schema_migrations")?;
        if ledger {
            let newest: i64 = conn.query_row(
                "SELECT COALESCE(max(version),0) FROM schema_migrations",
                [],
                |r| r.get(0),
            )?;
            if newest > 9 {
                return Err(fail(
                    "UNSUPPORTED_SCHEMA",
                    "Database is newer than this application",
                ));
            }
            let recorded: Option<String> = conn
                .query_row(
                    "SELECT checksum FROM schema_migrations WHERE version=4",
                    [],
                    |r| r.get(0),
                )
                .optional()?;
            if let Some(checksum) = recorded {
                if checksum != hash(BOARDS) {
                    return Err(fail("UNSUPPORTED_SCHEMA", "Migration checksum mismatch"));
                }
                for (version, expected) in [
                    (1, hash(BASE)),
                    (
                        2,
                        hash(include_str!(
                            "../../migrations/002_default_kanban_columns.sql"
                        )),
                    ),
                    (3, hash(INDEXES)),
                ] {
                    let actual: Option<String> = conn
                        .query_row(
                            "SELECT checksum FROM schema_migrations WHERE version=?1",
                            [version],
                            |r| r.get(0),
                        )
                        .optional()?;
                    if actual != Some(expected) {
                        return Err(fail("UNSUPPORTED_SCHEMA", "Migration manifest mismatch"));
                    }
                }
                check_integrity(&conn)?;
                init_task_search(&conn)?;
                calendar_series::migrate(&mut conn)?;
                content_commands::migrate(&mut conn)?;
                reminder_store::migrate(&mut conn)?;
                search_store::migrate(&mut conn)?;
                feed_commands::migrate(&mut conn)?;
                return Ok(Self { conn });
            }
            return Err(fail(
                "UNSUPPORTED_SCHEMA",
                "Unrecognized partial migration ledger",
            ));
        }
        if !legacy {
            let count:i64=conn.query_row("SELECT count(*) FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'",[],|r|r.get(0))?;
            if count > 0 {
                return Err(fail("UNSUPPORTED_SCHEMA", "Unrecognized nonempty database"));
            }
        } else {
            validate_legacy(&conn)?;
        }
        let backup = if legacy && path != Path::new(":memory:") {
            let stamp = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map_err(|e| fail("PERSISTENCE", e.to_string()))?
                .as_nanos();
            let dest = path.with_extension(format!("pre-projects-{stamp}.sqlite"));
            let mut target = Connection::open(&dest)?;
            rusqlite::backup::Backup::new(&conn, &mut target)?.run_to_completion(
                128,
                Duration::from_millis(5),
                None,
            )?;
            check_integrity(&target)?;
            let digest =
                hash_bytes(&std::fs::read(&dest).map_err(|e| fail("PERSISTENCE", e.to_string()))?);
            Some(json!({"path":dest,"sha256":digest}))
        } else {
            None
        };
        let tx = conn.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)?;
        if !legacy {
            tx.execute_batch(BASE)?;
        }
        // Known extensions are additive. 002's duplicate default seeds are superseded.
        tx.execute_batch("CREATE TABLE IF NOT EXISTS reminder_delivery_log(id INTEGER PRIMARY KEY,reminder_id INTEGER NOT NULL REFERENCES reminders(id) ON DELETE CASCADE,delivery_key TEXT NOT NULL UNIQUE,claimed_at TEXT NOT NULL DEFAULT (datetime('now')));")?;
        tx.execute_batch(INDEXES)?;
        tx.execute_batch(BOARDS)?;
        tx.execute_batch("CREATE TABLE schema_migrations(version INTEGER PRIMARY KEY,name TEXT NOT NULL,checksum TEXT NOT NULL,mode TEXT NOT NULL,applied_at TEXT NOT NULL DEFAULT (datetime('now'))); CREATE TABLE board_migration_map(legacy_column_id INTEGER NOT NULL,status TEXT NOT NULL,new_column_id INTEGER NOT NULL,PRIMARY KEY(legacy_column_id,status)); CREATE TABLE migration_reports(version INTEGER PRIMARY KEY,report_json TEXT NOT NULL);")?;
        let standalone = make_board(&tx, None)?;
        let columns: Vec<(i64, String)> = tx
            .prepare("SELECT id,name FROM kanban_columns ORDER BY column_order,id")?
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?
            .collect::<std::result::Result<_, _>>()?;
        for (id, name) in columns.into_iter().filter(|_| legacy) {
            let mut statuses: Vec<String> = tx
                .prepare(
                    "SELECT DISTINCT status FROM tasks WHERE kanban_column_id=?1 ORDER BY status",
                )?
                .query_map([id], |r| r.get(0))?
                .collect::<std::result::Result<_, _>>()?;
            if statuses.is_empty() {
                statuses = STATUSES.iter().map(|x| x.to_string()).collect();
            }
            for status in statuses {
                let col = make_column(&tx, standalone, &name, &status)?;
                tx.execute(
                    "INSERT INTO board_migration_map VALUES(?1,?2,?3)",
                    params![id, status, col],
                )?;
            }
        }
        tx.execute("INSERT INTO task_contexts(task_id,board_id,column_id,status,completed_at,status_order,project_order) SELECT t.id,?1,COALESCE(m.new_column_id,d.column_id),t.status,t.completed_at,0,0 FROM tasks t JOIN board_status_defaults d ON d.board_id=?1 AND d.status=t.status LEFT JOIN board_migration_map m ON m.legacy_column_id=t.kanban_column_id AND m.status=t.status",[standalone])?;
        let rows: Vec<i64> = tx
            .prepare("SELECT id FROM tasks ORDER BY kanban_order IS NULL,kanban_order,id")?
            .query_map([], |r| r.get(0))?
            .collect::<std::result::Result<_, _>>()?;
        for (i, id) in rows.iter().enumerate() {
            tx.execute(
                "UPDATE task_contexts SET status_order=?1,project_order=?1 WHERE task_id=?2",
                params![i as i64, id],
            )?;
            tx.execute("INSERT INTO task_revisions VALUES(?1,0)", [id])?;
        }
        normalize(&tx)?;
        let anomalies:i64=tx.query_row("SELECT count(*) FROM tasks WHERE (status='COMPLETED' AND completed_at IS NULL) OR (status!='COMPLETED' AND completed_at IS NOT NULL)",[],|r|r.get(0))?;
        let details=crate::rows(&tx,"SELECT id,status,completed_at FROM tasks WHERE (status='COMPLETED' AND completed_at IS NULL) OR (status!='COMPLETED' AND completed_at IS NOT NULL) ORDER BY id")?;
        let report = json!({"task_count":rows.len(),"project_memberships":0,"preserved_timestamp_anomalies":anomalies,"anomalies":details,"backup":backup});
        for (v, name, checksum, mode) in [
            (
                1,
                "initial",
                hash(BASE),
                if legacy { "adopted" } else { "applied" },
            ),
            (
                2,
                "duplicate-default-seeds",
                hash(include_str!(
                    "../../migrations/002_default_kanban_columns.sql"
                )),
                "superseded",
            ),
            (3, "performance", hash(INDEXES), "applied"),
            (4, "project-contexts", hash(BOARDS), "applied"),
        ] {
            tx.execute(
                "INSERT INTO schema_migrations(version,name,checksum,mode) VALUES(?1,?2,?3,?4)",
                params![v, name, checksum, mode],
            )?;
        }
        tx.execute(
            "INSERT INTO migration_reports VALUES(4,?1)",
            [report.to_string()],
        )?;
        validate(&tx)?;
        check_integrity(&tx)?;
        tx.commit()?;
        {
            init_task_search(&conn)?;
            calendar_series::migrate(&mut conn)?;
            content_commands::migrate(&mut conn)?;
            reminder_store::migrate(&mut conn)?;
            search_store::migrate(&mut conn)?;
            feed_commands::migrate(&mut conn)?;
            Ok(Self { conn })
        }
    }
    pub fn connection(&self) -> &Connection {
        &self.conn
    }
    pub fn snapshot(&self) -> Result<Value> {
        snapshot(&self.conn)
    }
    pub fn mutate(&mut self, request: Request) -> Result<Value> {
        if request.operation_id.trim().is_empty() {
            return Err(fail("VALIDATION", "Operation ID required"));
        }
        let fingerprint = hash(
            &serde_json::to_string(&request.action)
                .map_err(|e| fail("VALIDATION", e.to_string()))?,
        );
        let tx = self
            .conn
            .transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)?;
        let receipt:Option<(String,String)>=tx.query_row("SELECT request_fingerprint,response_json FROM board_mutation_receipts WHERE operation_id=?1",[&request.operation_id],|r|Ok((r.get(0)?,r.get(1)?))).optional()?;
        if let Some((prior, _response)) = receipt {
            if prior != fingerprint {
                return Err(fail("CONFLICT", "Operation ID reused with different input"));
            }
            return snapshot(&tx);
        }
        let rev: i64 = tx.query_row(
            "SELECT revision FROM task_boards WHERE project_id IS NULL",
            [],
            |r| r.get(0),
        )?;
        if rev != request.expected_revision {
            return Err(fail("CONFLICT", "Data changed; refresh before retrying"));
        }
        apply(&tx, &request.action)?;
        normalize(&tx)?;
        validate(&tx)?;
        // A global snapshot revision serializes this single-user application's writes.
        tx.execute("UPDATE task_boards SET revision=revision+1", [])?;
        let result = snapshot(&tx)?;
        tx.execute("INSERT INTO board_mutation_receipts(operation_id,request_fingerprint,response_json) VALUES(?1,?2,?3)",params![request.operation_id,fingerprint,json!({"revision":result["revision"]}).to_string()])?;
        tx.commit()?;
        Ok(result)
    }
}
fn hash_bytes(bytes: &[u8]) -> String {
    format!("{:x}", Sha256::digest(bytes))
}
#[derive(Debug, Deserialize, Serialize)]
pub struct Request {
    pub operation_id: String,
    pub expected_revision: i64,
    pub action: Value,
}
fn num(v: &Value, k: &str) -> Result<i64> {
    v[k].as_i64()
        .ok_or_else(|| fail("VALIDATION", format!("{k} required")))
}
fn txt<'a>(v: &'a Value, k: &str) -> Result<&'a str> {
    v[k].as_str()
        .filter(|s| !s.trim().is_empty())
        .ok_or_else(|| fail("VALIDATION", format!("{k} required")))
}
fn status(s: &str) -> Result<()> {
    if !STATUSES.contains(&s) {
        Err(fail("VALIDATION", "Unknown status"))
    } else {
        Ok(())
    }
}
fn make_column(c: &Connection, board: i64, name: &str, s: &str) -> Result<i64> {
    status(s)?;
    if name.trim().is_empty() {
        return Err(fail("VALIDATION", "Column name required"));
    }
    c.execute("INSERT INTO status_columns(board_id,name,status,column_order) VALUES(?1,?2,?3,(SELECT COALESCE(max(column_order)+1,0) FROM status_columns WHERE board_id=?1))",params![board,name.trim(),s])?;
    Ok(c.last_insert_rowid())
}
fn make_board(c: &Connection, project: Option<i64>) -> Result<i64> {
    c.execute("INSERT INTO task_boards(project_id) VALUES(?1)", [project])?;
    let b = c.last_insert_rowid();
    for (s, name) in STATUSES.iter().zip(["To Do", "In Progress", "Done"]) {
        let col = make_column(c, b, name, s)?;
        c.execute(
            "INSERT INTO board_status_defaults VALUES(?1,?2,?3)",
            params![b, s, col],
        )?;
    }
    Ok(b)
}
fn default_col(c: &Connection, b: i64, s: &str) -> Result<i64> {
    status(s)?;
    c.query_row(
        "SELECT column_id FROM board_status_defaults WHERE board_id=?1 AND status=?2",
        params![b, s],
        |r| r.get(0),
    )
    .optional()?
    .ok_or_else(|| fail("NOT_FOUND", "Board/default not found"))
}
fn standalone(c: &Connection) -> Result<i64> {
    Ok(c.query_row(
        "SELECT id FROM task_boards WHERE project_id IS NULL",
        [],
        |r| r.get(0),
    )?)
}
fn col_status(c: &Connection, b: i64, col: i64) -> Result<String> {
    c.query_row(
        "SELECT status FROM status_columns WHERE board_id=?1 AND id=?2",
        params![b, col],
        |r| r.get(0),
    )
    .optional()?
    .ok_or_else(|| fail("VALIDATION", "Column does not belong to destination board"))
}
fn context(c: &Connection, t: i64, b: i64) -> Result<(String, Option<String>, i64)> {
    c.query_row(
        "SELECT status,completed_at,column_id FROM task_contexts WHERE task_id=?1 AND board_id=?2",
        params![t, b],
        |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
    )
    .optional()?
    .ok_or_else(|| fail("NOT_FOUND", "Task membership not found"))
}
fn now(c: &Connection) -> Result<String> {
    Ok(
        c.query_row("SELECT strftime('%Y-%m-%dT%H:%M:%fZ','now')", [], |r| {
            r.get(0)
        })?,
    )
}
fn add_context(c: &Connection, t: i64, b: i64, col: i64, completion: Option<String>) -> Result<()> {
    let s = col_status(c, b, col)?;
    c.execute("INSERT INTO task_contexts(task_id,board_id,column_id,status,completed_at,status_order,project_order) VALUES(?1,?2,?3,?4,?5,2147483647,2147483647)",params![t,b,col,s,completion])?;
    Ok(())
}
fn move_status(c: &Connection, t: i64, b: i64, col: i64, position: Option<i64>) -> Result<()> {
    let (old, completion, oldcol) = context(c, t, b)?;
    let s = col_status(c, b, col)?;
    let completed = if s == "COMPLETED" {
        if old == s {
            completion
        } else {
            Some(now(c)?)
        }
    } else {
        None
    };
    let mut ids:Vec<i64>=c.prepare("SELECT task_id FROM task_contexts WHERE board_id=?1 AND column_id=?2 AND task_id!=?3 ORDER BY status_order,task_id")?.query_map(params![b,col,t],|r|r.get(0))?.collect::<std::result::Result<_,_>>()?;
    let pos = position.unwrap_or(if oldcol == col {
        c.query_row(
            "SELECT status_order FROM task_contexts WHERE task_id=?1 AND board_id=?2",
            params![t, b],
            |r| r.get(0),
        )?
    } else {
        ids.len() as i64
    });
    if pos < 0 {
        return Err(fail("VALIDATION", "Negative position"));
    }
    ids.insert((pos as usize).min(ids.len()), t);
    c.execute("UPDATE task_contexts SET column_id=?1,status=?2,completed_at=?3,updated_at=?4 WHERE task_id=?5 AND board_id=?6",params![col,s,completed,now(c)?,t,b])?;
    for (i, id) in ids.iter().enumerate() {
        c.execute(
            "UPDATE task_contexts SET status_order=?1 WHERE task_id=?2 AND board_id=?3",
            params![i as i64, id, b],
        )?;
    }
    Ok(())
}
fn normalize(c: &Connection) -> Result<()> {
    let boards: Vec<i64> = c
        .prepare("SELECT id FROM task_boards")?
        .query_map([], |r| r.get(0))?
        .collect::<std::result::Result<_, _>>()?;
    for b in boards {
        for kind in ["project_order", "status_order"] {
            let query = if kind == "status_order" {
                "SELECT task_id,column_id FROM task_contexts WHERE board_id=?1 ORDER BY column_id,status_order,task_id"
            } else {
                "SELECT task_id,column_id FROM task_contexts WHERE board_id=?1 ORDER BY project_order,task_id"
            };
            let rows: Vec<(i64, i64)> = c
                .prepare(query)?
                .query_map([b], |r| Ok((r.get(0)?, r.get(1)?)))?
                .collect::<std::result::Result<_, _>>()?;
            let mut prev = None;
            let mut i = 0;
            for (t, col) in rows {
                if kind == "status_order" && prev != Some(col) {
                    i = 0;
                    prev = Some(col);
                }
                c.execute(
                    &format!("UPDATE task_contexts SET {kind}=?1 WHERE task_id=?2 AND board_id=?3"),
                    params![i, t, b],
                )?;
                i += 1;
            }
        }
    }
    Ok(())
}
fn validate(c: &Connection) -> Result<()> {
    let bad:i64=c.query_row("SELECT count(*) FROM task_boards b WHERE (SELECT count(*) FROM board_status_defaults d WHERE d.board_id=b.id)!=3",[],|r|r.get(0))?;
    let missing:i64=c.query_row("SELECT count(*) FROM tasks t WHERE NOT EXISTS(SELECT 1 FROM task_contexts x JOIN task_boards b ON b.id=x.board_id WHERE x.task_id=t.id AND b.project_id IS NULL)",[],|r|r.get(0))?;
    if bad > 0 || missing > 0 {
        return Err(fail(
            "VALIDATION",
            "Every board needs three defaults; every task needs standalone state",
        ));
    }
    Ok(())
}
fn apply(c: &Transaction<'_>, a: &Value) -> Result<()> {
    match txt(a, "type")? {
        "create_project" => {
            c.execute(
                "INSERT INTO projects(name) VALUES(?1)",
                [txt(a, "name")?.trim()],
            )?;
            make_board(c, Some(c.last_insert_rowid()))?;
        }
        "project_status" => {
            let changed=c.execute("UPDATE projects SET manual_status=?1,revision=revision+1,updated_at=?2 WHERE id=?3",params![txt(a,"status")?.trim(),now(c)?,num(a,"project_id")?])?;
            if changed == 0 {
                return Err(fail("NOT_FOUND", "Project not found"));
            }
        }
        "create_column" => {
            make_column(c, num(a, "board_id")?, txt(a, "name")?, txt(a, "status")?)?;
        }
        "set_default" => {
            let b = num(a, "board_id")?;
            let col = num(a, "column_id")?;
            let s = col_status(c, b, col)?;
            c.execute(
                "UPDATE board_status_defaults SET column_id=?1 WHERE board_id=?2 AND status=?3",
                params![col, b, s],
            )?;
        }
        "create_task" => {
            let p = a["priority"].as_i64().unwrap_or(3);
            if !(1..=5).contains(&p) {
                return Err(fail("VALIDATION", "Priority must be 1–5"));
            }
            c.execute("INSERT INTO tasks(title,description,due_date,priority,status) VALUES(?1,?2,?3,?4,'PENDING')",params![txt(a,"title")?.trim(),a["description"].as_str(),a["due_date"].as_str(),p])?;
            let t = c.last_insert_rowid();
            let b = standalone(c)?;
            add_context(c, t, b, default_col(c, b, "PENDING")?, None)?;
            c.execute("INSERT INTO task_revisions VALUES(?1,0)", [t])?;
            if let Some(board) = a["board_id"].as_i64() {
                let col = if let Some(col) = a["column_id"].as_i64() {
                    col
                } else {
                    default_col(c, board, "PENDING")?
                };
                if board == b {
                    move_status(c, t, b, col, None)?;
                } else {
                    let completed = if col_status(c, board, col)? == "COMPLETED" {
                        Some(now(c)?)
                    } else {
                        None
                    };
                    add_context(c, t, board, col, completed)?;
                }
            }
        }
        "edit_task" => {
            let t = num(a, "task_id")?;
            let p = num(a, "priority")?;
            if !(1..=5).contains(&p) {
                return Err(fail("VALIDATION", "Priority must be 1–5"));
            }
            let changed = c.execute(
                "UPDATE tasks SET title=?1,description=?2,due_date=?3,priority=?4 WHERE id=?5",
                params![
                    txt(a, "title")?.trim(),
                    a["description"].as_str(),
                    a["due_date"].as_str(),
                    p,
                    t
                ],
            )?;
            if changed == 0 {
                return Err(fail("NOT_FOUND", "Task not found"));
            }
            c.execute(
                "UPDATE task_revisions SET revision=revision+1 WHERE task_id=?1",
                [t],
            )?;
        }
        "status" | "move_status" => {
            let t = num(a, "task_id")?;
            let b = num(a, "board_id")?;
            let col = if let Some(col) = a["column_id"].as_i64() {
                col
            } else {
                let s = txt(a, "status")?;
                let (old, _, col) = context(c, t, b)?;
                if old == s {
                    col
                } else {
                    default_col(c, b, s)?
                }
            };
            move_status(c, t, b, col, a["position"].as_i64())?;
        }
        "add_membership" => {
            let t = num(a, "task_id")?;
            let source = num(a, "source_board_id")?;
            let b = num(a, "board_id")?;
            let (s, _, _) = context(c, t, source)?;
            if b == standalone(c)? {
                return Err(fail("VALIDATION", "Use Remove from project to unassign"));
            }
            if context(c, t, b).is_ok() {
                return Ok(());
            }
            let col = match txt(a, "choice")? {
                "copy" => default_col(c, b, &s)?,
                "existing" => num(a, "column_id")?,
                "new" => make_column(c, b, txt(a, "name")?, txt(a, "status")?)?,
                _ => return Err(fail("VALIDATION", "Choose copy, existing, or new")),
            };
            let completed = if col_status(c, b, col)? == "COMPLETED" {
                Some(now(c)?)
            } else {
                None
            };
            add_context(c, t, b, col, completed)?;
        }
        "remove_membership" => {
            let b = num(a, "board_id")?;
            if b == standalone(c)? {
                return Err(fail("VALIDATION", "Standalone state cannot be removed"));
            }
            let t = num(a, "task_id")?;
            context(c, t, b)?;
            c.execute(
                "DELETE FROM task_contexts WHERE task_id=?1 AND board_id=?2",
                params![t, b],
            )?;
        }
        "reorder_project" => {
            let b = num(a, "board_id")?;
            let t = num(a, "task_id")?;
            context(c, t, b)?;
            let p = num(a, "position")?;
            if p < 0 {
                return Err(fail("VALIDATION", "Negative position"));
            }
            let mut ids:Vec<i64>=c.prepare("SELECT task_id FROM task_contexts WHERE board_id=?1 AND task_id!=?2 ORDER BY project_order,task_id")?.query_map(params![b,t],|r|r.get(0))?.collect::<std::result::Result<_,_>>()?;
            ids.insert((p as usize).min(ids.len()), t);
            for (i, t) in ids.iter().enumerate() {
                c.execute(
                    "UPDATE task_contexts SET project_order=?1 WHERE board_id=?2 AND task_id=?3",
                    params![i as i64, b, t],
                )?;
            }
        }
        "delete_column" => {
            let b = num(a, "board_id")?;
            let col = num(a, "column_id")?;
            let old = col_status(c, b, col)?;
            let dest = num(a, "destination_column_id")?;
            if col == dest {
                return Err(fail("VALIDATION", "Choose another column"));
            }
            col_status(c, b, dest)?;
            let default: i64 = default_col(c, b, &old)?;
            if default == col {
                let replacement = a["replacement_default_id"].as_i64().unwrap_or(dest);
                if replacement == col || col_status(c, b, replacement)? != old {
                    return Err(fail(
                        "VALIDATION",
                        "Choose another default with the same status",
                    ));
                }
                c.execute(
                    "UPDATE board_status_defaults SET column_id=?1 WHERE board_id=?2 AND status=?3",
                    params![replacement, b, old],
                )?;
            }
            let ids:Vec<i64>=c.prepare("SELECT task_id FROM task_contexts WHERE board_id=?1 AND column_id=?2 ORDER BY status_order,task_id")?.query_map(params![b,col],|r|r.get(0))?.collect::<std::result::Result<_,_>>()?;
            for t in ids {
                move_status(c, t, b, dest, Some(i64::MAX))?;
            }
            c.execute("DELETE FROM status_columns WHERE id=?1", [col])?;
        }
        "delete_project" => {
            let b = num(a, "board_id")?;
            if b == standalone(c)? {
                return Err(fail("VALIDATION", "Cannot delete Unassigned"));
            }
            let project: Option<i64> = c
                .query_row("SELECT project_id FROM task_boards WHERE id=?1", [b], |r| {
                    r.get(0)
                })
                .optional()?
                .flatten();
            let project = project.ok_or_else(|| fail("NOT_FOUND", "Project not found"))?;
            let rows:Vec<(i64,String,Option<String>)>=c.prepare("SELECT task_id,status,completed_at FROM task_contexts WHERE board_id=?1 ORDER BY project_order,task_id")?.query_map([b],|r|Ok((r.get(0)?,r.get(1)?,r.get(2)?)))?.collect::<std::result::Result<_,_>>()?;
            if !rows.is_empty() {
                let dest = num(a, "destination_board_id")?;
                if dest == b || dest == standalone(c)? {
                    return Err(fail("VALIDATION", "Choose another project"));
                }
                for (t, s, time) in rows {
                    if context(c, t, dest).is_err() {
                        add_context(c, t, dest, default_col(c, dest, &s)?, time)?;
                    }
                }
            }
            c.execute("DELETE FROM task_contexts WHERE board_id=?1", [b])?;
            c.execute("DELETE FROM board_status_defaults WHERE board_id=?1", [b])?;
            c.execute("DELETE FROM status_columns WHERE board_id=?1", [b])?;
            c.execute("DELETE FROM task_boards WHERE id=?1", [b])?;
            c.execute("DELETE FROM projects WHERE id=?1", [project])?;
        }
        "delete_task" => {
            let t = num(a, "task_id")?;
            let changed = c.execute("DELETE FROM tasks WHERE id=?1", [t])?;
            if changed == 0 {
                return Err(fail("NOT_FOUND", "Task not found"));
            }
            c.execute(
                "DELETE FROM reminders WHERE item_type='TASK' AND item_id=?1",
                [t],
            )?; /* Tracking history is retained. */
        }
        _ => return Err(fail("VALIDATION", "Unknown operation")),
    }
    Ok(())
}
fn rows(c: &Connection, sql: &str) -> Result<Value> {
    let mut stmt = c.prepare(sql)?;
    let names: Vec<String> = stmt.column_names().iter().map(|s| s.to_string()).collect();
    let data = stmt
        .query_map([], |r| {
            let mut m = serde_json::Map::new();
            for (i, n) in names.iter().enumerate() {
                let v = match r.get_ref(i)? {
                    rusqlite::types::ValueRef::Null => Value::Null,
                    rusqlite::types::ValueRef::Integer(v) => json!(v),
                    rusqlite::types::ValueRef::Real(v) => json!(v),
                    rusqlite::types::ValueRef::Text(v) => json!(String::from_utf8_lossy(v)),
                    rusqlite::types::ValueRef::Blob(_) => Value::Null,
                };
                m.insert(n.clone(), v);
            }
            Ok(Value::Object(m))
        })?
        .collect::<std::result::Result<Vec<_>, _>>()?;
    Ok(json!(data))
}
fn snapshot(c: &Connection) -> Result<Value> {
    Ok(json!({
        "revision":c.query_row("SELECT revision FROM task_boards WHERE project_id IS NULL",[],|r|r.get::<_,i64>(0))?,
        "tasks":rows(c,"SELECT id,title,description,due_date,priority,category_id,recurring_rule_id FROM tasks ORDER BY id")?,
        "boards":rows(c,"SELECT b.id,b.project_id,p.name,p.manual_status, b.revision,(SELECT count(*) FROM task_contexts x WHERE x.board_id=b.id) AS total,(SELECT count(*) FROM task_contexts x WHERE x.board_id=b.id AND x.status='COMPLETED') AS done FROM task_boards b LEFT JOIN projects p ON p.id=b.project_id ORDER BY b.id")?,
        "columns":rows(c,"SELECT * FROM status_columns ORDER BY board_id,column_order,id")?,
        "defaults":rows(c,"SELECT * FROM board_status_defaults ORDER BY board_id,status")?,
        "contexts":rows(c,"SELECT * FROM task_contexts ORDER BY board_id,project_order,task_id")?,
        "migration_report":c.query_row("SELECT report_json FROM migration_reports WHERE version=4",[],|r|r.get::<_,String>(0))?
    }))
}

impl Database {
    /// Shared-task search returns a task once; project states stay in explicit contexts.
    pub fn search(&self, query: &str) -> Result<Value> {
        let pattern = format!(
            "%{}%",
            query
                .replace('\\', "\\\\")
                .replace('%', "\\%")
                .replace('_', "\\_")
        );
        let fts = exists(&self.conn, "task_search_index")?;
        let literal = format!("\"{}\"", query.replace('"', "\"\""));
        let sql = if fts && !query.trim().is_empty() {
            "SELECT t.id,t.title,t.description,t.due_date,t.category_id,t.priority FROM tasks t JOIN task_search_index f ON f.rowid=t.id WHERE task_search_index MATCH ?1 ORDER BY t.id"
        } else {
            "SELECT id,title,description,due_date,category_id,priority FROM tasks WHERE title LIKE ?1 ESCAPE '\\' OR COALESCE(description,'') LIKE ?1 ESCAPE '\\' ORDER BY id"
        };
        // Punctuation-only queries use the literal LIKE fallback.
        let use_fts = fts && query.chars().any(char::is_alphanumeric);
        let sql = if use_fts {
            sql
        } else {
            "SELECT id,title,description,due_date,category_id,priority FROM tasks WHERE title LIKE ?1 ESCAPE '\\' OR COALESCE(description,'') LIKE ?1 ESCAPE '\\' ORDER BY id"
        };
        let mut statement = self.conn.prepare(sql)?;
        let results=statement.query_map([if use_fts{literal}else{pattern}],|r|Ok(json!({"id":r.get::<_,i64>(0)?,"title":r.get::<_,String>(1)?,"description":r.get::<_,Option<String>>(2)?,"date":r.get::<_,Option<String>>(3)?,"category_id":r.get::<_,Option<i64>>(4)?,"priority":r.get::<_,i64>(5)?,"item_type":"TASK"})))?.collect::<std::result::Result<Vec<_>,_>>()?;
        Ok(json!(results))
    }
}

fn init_task_search(c: &Connection) -> Result<()> {
    c.execute_batch("SAVEPOINT optional_task_search")?;
    let result=c.execute_batch(r#"
      CREATE VIRTUAL TABLE IF NOT EXISTS task_search_index USING fts5(title,description);
      INSERT INTO task_search_index(rowid,title,description) SELECT id,title,COALESCE(description,'') FROM tasks WHERE id NOT IN(SELECT rowid FROM task_search_index);
      CREATE TRIGGER IF NOT EXISTS task_workspace_search_ai AFTER INSERT ON tasks BEGIN
        INSERT INTO task_search_index(rowid,title,description) VALUES(NEW.id,NEW.title,COALESCE(NEW.description,'')); END;
      CREATE TRIGGER IF NOT EXISTS task_workspace_search_ad AFTER DELETE ON tasks BEGIN
        DELETE FROM task_search_index WHERE rowid=OLD.id; END;
      CREATE TRIGGER IF NOT EXISTS task_workspace_search_au AFTER UPDATE OF title,description ON tasks BEGIN
        DELETE FROM task_search_index WHERE rowid=OLD.id;
        INSERT INTO task_search_index(rowid,title,description) VALUES(NEW.id,NEW.title,COALESCE(NEW.description,'')); END;
    "#);
    match result {
        Ok(()) => c.execute_batch("RELEASE optional_task_search")?,
        Err(e) => {
            c.execute_batch("ROLLBACK TO optional_task_search; RELEASE optional_task_search")?;
            if !e.to_string().contains("no such module: fts5") {
                return Err(e.into());
            }
        }
    }
    Ok(())
}
