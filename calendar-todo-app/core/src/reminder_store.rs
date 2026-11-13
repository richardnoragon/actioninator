//! Persistent reminder inbox; claiming is idempotent, dismissal is occurrence-specific.
use crate::Database;
use chrono::{DateTime, NaiveDateTime, SecondsFormat, Utc};
use rusqlite::{params, Connection, OptionalExtension, TransactionBehavior};
use serde::{Deserialize, Serialize};
type Result<T> = std::result::Result<T, String>;
#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Reminder {
    pub id: Option<i64>,
    pub item_type: String,
    pub item_id: i64,
    pub trigger_time: String,
    pub offset_description: String,
    pub is_dismissed: bool,
    pub created_at: Option<String>,
    #[serde(default)]
    pub item_title: Option<String>,
}
const FIELDS: &str = "id,item_type,item_id,trigger_time,offset_description,is_dismissed,created_at,CASE item_type WHEN 'TASK' THEN (SELECT title FROM tasks WHERE tasks.id=reminders.item_id) ELSE (SELECT title FROM events WHERE events.id=reminders.item_id) END";
fn row(r: &rusqlite::Row<'_>) -> rusqlite::Result<Reminder> {
    Ok(Reminder {
        id: r.get(0)?,
        item_type: r.get(1)?,
        item_id: r.get(2)?,
        trigger_time: r.get(3)?,
        offset_description: r.get(4)?,
        is_dismissed: r.get(5)?,
        created_at: r.get(6)?,
        item_title: r.get(7)?,
    })
}
fn normalize(value: &str) -> Result<String> {
    let time = DateTime::parse_from_rfc3339(value)
        .map(|d| d.with_timezone(&Utc))
        .or_else(|_| NaiveDateTime::parse_from_str(value, "%Y-%m-%d %H:%M:%S").map(|d| d.and_utc()))
        .map_err(|_| "Invalid reminder time")?;
    Ok(time.to_rfc3339_opts(SecondsFormat::Millis, true))
}
fn table(kind: &str) -> Result<&'static str> {
    match kind {
        "EVENT" => Ok("events"),
        "TASK" => Ok("tasks"),
        _ => Err("Invalid reminder item type".into()),
    }
}
pub fn initialize(conn: &Connection) -> Result<()> {
    conn.execute_batch("CREATE TABLE IF NOT EXISTS reminder_delivery_log (id INTEGER PRIMARY KEY AUTOINCREMENT,reminder_id INTEGER NOT NULL REFERENCES reminders(id) ON DELETE CASCADE,delivery_key TEXT NOT NULL UNIQUE,claimed_at TEXT NOT NULL DEFAULT (datetime('now')));
      CREATE INDEX IF NOT EXISTS idx_reminders_due_active ON reminders(julianday(trigger_time),id) WHERE is_dismissed=0;
      CREATE TRIGGER IF NOT EXISTS native_reminder_task_delete AFTER DELETE ON tasks BEGIN DELETE FROM reminders WHERE item_type='TASK' AND item_id=OLD.id; END;
      CREATE TRIGGER IF NOT EXISTS native_reminder_event_delete AFTER DELETE ON events BEGIN DELETE FROM reminders WHERE item_type='EVENT' AND item_id=OLD.id; END;").map_err(|e|e.to_string())?;
    // Older libraries included the item type and unnormalized time in claim keys.
    // Preserve those claims when switching to instant-based occurrence identity.
    let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
    let legacy = {
        let mut stmt = tx.prepare("SELECT l.id,l.reminder_id,l.delivery_key,r.item_type,l.claimed_at FROM reminder_delivery_log l JOIN reminders r ON r.id=l.reminder_id WHERE instr(l.delivery_key, ':TASK:')>0 OR instr(l.delivery_key, ':EVENT:')>0").map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| {
                Ok((
                    r.get::<_, i64>(0)?,
                    r.get::<_, i64>(1)?,
                    r.get::<_, String>(2)?,
                    r.get::<_, String>(3)?,
                    r.get::<_, String>(4)?,
                ))
            })
            .map_err(|e| e.to_string())?;
        rows.collect::<rusqlite::Result<Vec<_>>>()
            .map_err(|e| e.to_string())?
    };
    for (log_id, id, key, kind, claimed_at) in legacy {
        if let Some(time) = key.strip_prefix(&format!("{id}:{kind}:")) {
            if let Ok(time) = normalize(time) {
                tx.execute("INSERT OR IGNORE INTO reminder_delivery_log(reminder_id,delivery_key,claimed_at) VALUES(?1,?2,?3)",params![id,format!("{id}:{time}"),claimed_at]).map_err(|e|e.to_string())?;
                tx.execute("DELETE FROM reminder_delivery_log WHERE id=?", [log_id])
                    .map_err(|e| e.to_string())?;
            }
        }
    }
    tx.commit().map_err(|e| e.to_string())
}
fn due(conn: &Connection, now: &str) -> Result<Vec<Reminder>> {
    let mut stmt=conn.prepare(&format!("SELECT {FIELDS} FROM reminders WHERE is_dismissed=0 AND julianday(trigger_time)<=julianday(?) AND ((item_type='TASK' AND EXISTS(SELECT 1 FROM tasks WHERE id=reminders.item_id)) OR (item_type='EVENT' AND EXISTS(SELECT 1 FROM events WHERE id=reminders.item_id))) ORDER BY julianday(trigger_time),id")).map_err(|e|e.to_string())?;
    let rows = stmt.query_map([now], row).map_err(|e| e.to_string())?;
    rows.collect::<rusqlite::Result<Vec<_>>>()
        .map_err(|e| e.to_string())
}
impl Database {
    pub fn get_reminder(&self, kind: &str, id: i64) -> Result<Option<Reminder>> {
        table(kind)?;
        self.conn
            .query_row(
                &format!("SELECT {FIELDS} FROM reminders WHERE item_type=?1 AND item_id=?2"),
                params![kind, id],
                row,
            )
            .optional()
            .map_err(|e| e.to_string())
    }
    pub fn save_reminder(&mut self, r: &Reminder, create: bool) -> Result<i64> {
        let target = table(&r.item_type)?;
        let when = normalize(&r.trigger_time)?;
        let tx = self
            .conn
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(|e| e.to_string())?;
        let exists: bool = tx
            .query_row(
                &format!("SELECT EXISTS(SELECT 1 FROM {target} WHERE id=?)"),
                [r.item_id],
                |r| r.get(0),
            )
            .map_err(|e| e.to_string())?;
        if !exists {
            return Err("Reminder target no longer exists".into());
        }
        let id = if create {
            // Repeated creates return the existing reminder without resetting its schedule/dismissal.
            tx.execute("INSERT INTO reminders(item_type,item_id,trigger_time,offset_description,is_dismissed) VALUES(?1,?2,?3,?4,?5) ON CONFLICT(item_type,item_id) DO NOTHING",params![r.item_type,r.item_id,when,r.offset_description,r.is_dismissed]).map_err(|e|e.to_string())?;
            tx.query_row(
                "SELECT id FROM reminders WHERE item_type=?1 AND item_id=?2",
                params![r.item_type, r.item_id],
                |r| r.get(0),
            )
            .map_err(|e| e.to_string())?
        } else {
            let id = r.id.ok_or("Reminder ID is required")?;
            if tx.execute("UPDATE reminders SET trigger_time=?1,offset_description=?2,is_dismissed=?3 WHERE id=?4 AND item_type=?5 AND item_id=?6",params![when,r.offset_description,r.is_dismissed,id,r.item_type,r.item_id]).map_err(|e|e.to_string())?==0{return Err("Reminder no longer exists".into());}
            id
        };
        tx.commit().map_err(|e| e.to_string())?;
        Ok(id)
    }
    pub fn delete_reminder(&self, kind: &str, id: i64) -> Result<()> {
        table(kind)?;
        self.conn
            .execute(
                "DELETE FROM reminders WHERE item_type=?1 AND item_id=?2",
                params![kind, id],
            )
            .map_err(|e| e.to_string())?;
        Ok(())
    }
    pub fn dismiss_reminder(&self, id: i64, trigger: &str) -> Result<()> {
        let when = normalize(trigger)?;
        let changed=self.conn.execute("UPDATE reminders SET is_dismissed=1 WHERE id=?1 AND julianday(trigger_time)=julianday(?2)",params![id,when]).map_err(|e|e.to_string())?;
        if changed == 0 {
            return Err("Reminder changed. Refresh before dismissing it.".into());
        }
        Ok(())
    }
    pub fn claim_reminders(&mut self, now: &str) -> Result<Vec<Reminder>> {
        let now = normalize(now)?;
        let tx = self
            .conn
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(|e| e.to_string())?;
        let mut claimed = vec![];
        for reminder in due(&tx, &now)? {
            let key = format!(
                "{}:{}",
                reminder.id.unwrap(),
                normalize(&reminder.trigger_time)?
            );
            if tx.execute("INSERT OR IGNORE INTO reminder_delivery_log(reminder_id,delivery_key,claimed_at) VALUES(?1,?2,?3)",params![reminder.id,key,now]).map_err(|e|e.to_string())?>0 {claimed.push(reminder);}
        }
        tx.commit().map_err(|e| e.to_string())?;
        Ok(claimed)
    }
    pub fn pending_reminders(&mut self) -> Result<Vec<Reminder>> {
        let now = Utc::now().to_rfc3339();
        self.claim_reminders(&now)?;
        // Claimed reminders remain visible until acknowledged, including after a crash/restart.
        due(&self.conn, &now)
    }
}

pub(crate) fn migrate(conn: &mut Connection) -> crate::Result<()> {
    let sql = include_str!("../../migrations/007_reminder_inbox.sql");
    let checksum = crate::hash(sql);
    let existing: Option<String> = conn
        .query_row(
            "SELECT checksum FROM schema_migrations WHERE version=7",
            [],
            |r| r.get(0),
        )
        .optional()?;
    if let Some(existing) = existing {
        if existing != checksum {
            return Err(crate::fail(
                "UNSUPPORTED_SCHEMA",
                "Reminder migration checksum mismatch",
            ));
        }
        return Ok(());
    }
    let tx = conn.transaction()?;
    tx.execute_batch(sql)?;
    tx.execute("INSERT INTO schema_migrations(version,name,checksum,mode) VALUES(7,'reminder_inbox',?1,'apply')", [checksum])?;
    tx.commit()?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    fn draft() -> Reminder {
        Reminder {
            id: None,
            item_type: "TASK".into(),
            item_id: 1,
            trigger_time: "2020-01-01T13:00:00+01:00".into(),
            offset_description: "15 minutes before".into(),
            is_dismissed: false,
            created_at: None,
            item_title: None,
        }
    }
    #[test]
    fn claims_recover_and_dismissals_protect_rescheduled_occurrences() {
        let mut db = Database::open(std::path::Path::new(":memory:")).unwrap();
        db.conn
            .execute("INSERT INTO tasks(title) VALUES('Test')", [])
            .unwrap();
        let mut r = draft();
        r.id = Some(db.save_reminder(&r, true).unwrap());
        assert_eq!(db.save_reminder(&r, true).unwrap(), r.id.unwrap());
        assert_eq!(db.claim_reminders("2020-01-01T12:00:00Z").unwrap().len(), 1);
        assert!(db
            .claim_reminders("2020-01-01T12:00:00Z")
            .unwrap()
            .is_empty());
        assert_eq!(db.pending_reminders().unwrap().len(), 1);
        db.dismiss_reminder(r.id.unwrap(), &r.trigger_time).unwrap();
        assert!(db.pending_reminders().unwrap().is_empty());
        db.save_reminder(&r, true).unwrap();
        assert!(db.pending_reminders().unwrap().is_empty());
        let old = r.trigger_time.clone();
        r.trigger_time = "2020-01-02T12:00:00Z".into();
        db.save_reminder(&r, false).unwrap();
        assert!(db.dismiss_reminder(r.id.unwrap(), &old).is_err());
        assert_eq!(db.claim_reminders("2020-01-03T12:00:00Z").unwrap().len(), 1);
        db.conn.execute("DELETE FROM tasks WHERE id=1", []).unwrap();
        assert!(db.pending_reminders().unwrap().is_empty());
        let logs: i64 = db
            .conn
            .query_row("SELECT count(*) FROM reminder_delivery_log", [], |r| {
                r.get(0)
            })
            .unwrap();
        assert_eq!(logs, 0);
        assert!(db.save_reminder(&r, true).is_err());
    }
    #[test]
    fn legacy_claim_keys_keep_their_identity_after_upgrade() {
        let mut db = Database::open(std::path::Path::new(":memory:")).unwrap();
        db.conn
            .execute("INSERT INTO tasks(title) VALUES('Legacy')", [])
            .unwrap();
        let id = db.save_reminder(&draft(), true).unwrap();
        db.conn
            .execute(
                "INSERT INTO reminder_delivery_log(reminder_id,delivery_key) VALUES(?1,?2)",
                params![id, format!("{id}:TASK:2020-01-01 12:00:00")],
            )
            .unwrap();
        initialize(&db.conn).unwrap();
        assert!(db
            .claim_reminders("2020-01-02T00:00:00Z")
            .unwrap()
            .is_empty());
        assert_eq!(db.pending_reminders().unwrap().len(), 1);
        assert_eq!(
            db.pending_reminders().unwrap()[0].item_title.as_deref(),
            Some("Legacy")
        );
    }
    #[test]
    fn concurrent_claims_and_restart_preserve_inbox() {
        let path = std::env::temp_dir().join(format!(
            "reminders-{}-{}.db",
            std::process::id(),
            Utc::now().timestamp_nanos_opt().unwrap()
        ));
        let mut db = Database::open(&path).unwrap();
        db.conn
            .execute("INSERT INTO tasks(title) VALUES('Restart')", [])
            .unwrap();
        let id = db.save_reminder(&draft(), true).unwrap();
        let mut other = Database::open(&path).unwrap();
        let thread = std::thread::spawn(move || {
            other.claim_reminders("2020-01-02T00:00:00Z").unwrap().len()
        });
        let count = db.claim_reminders("2020-01-02T00:00:00Z").unwrap().len();
        assert_eq!(count + thread.join().unwrap(), 1);
        drop(db);
        let mut db = Database::open(&path).unwrap();
        assert_eq!(db.pending_reminders().unwrap().len(), 1);
        db.dismiss_reminder(id, &draft().trigger_time).unwrap();
        drop(db);
        let mut db = Database::open(&path).unwrap();
        assert!(db.pending_reminders().unwrap().is_empty());
        let plan:String=db.conn.query_row("EXPLAIN QUERY PLAN SELECT id FROM reminders WHERE is_dismissed=0 AND julianday(trigger_time)<=julianday('2020-01-01') ORDER BY julianday(trigger_time),id",[],|r|r.get(3)).unwrap();
        assert!(plan.contains("idx_reminders_due_active"), "{plan}");
        drop(db);
        std::fs::remove_file(path).unwrap();
    }
}
