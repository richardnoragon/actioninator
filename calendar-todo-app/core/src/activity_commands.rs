//! Time tracking and lightweight library summaries in the active SQLite library.
type CalendarState<'a> = &'a std::sync::Mutex<crate::Database>;
use chrono::{DateTime, Utc};
use rusqlite::{params, OptionalExtension, TransactionBehavior};
use serde::{Deserialize, Serialize};
type Result<T> = std::result::Result<T, String>;
#[derive(Debug, Deserialize, Serialize)]
pub struct TimeEntry {
    pub id: Option<i64>,
    pub item_type: String,
    pub item_id: Option<i64>,
    pub start_time: String,
    pub end_time: Option<String>,
    pub duration_seconds: Option<i64>,
    pub timer_type: String,
    pub created_at: Option<String>,
}
fn row(r: &rusqlite::Row<'_>) -> rusqlite::Result<TimeEntry> {
    Ok(TimeEntry {
        id: r.get(0)?,
        item_type: r.get(1)?,
        item_id: r.get(2)?,
        start_time: r.get(3)?,
        end_time: r.get(4)?,
        duration_seconds: r.get(5)?,
        timer_type: r.get(6)?,
        created_at: r.get(7)?,
    })
}
fn instant(s: &str) -> Result<DateTime<Utc>> {
    DateTime::parse_from_rfc3339(s)
        .map(|v| v.with_timezone(&Utc))
        .or_else(|_| {
            chrono::NaiveDateTime::parse_from_str(s, "%Y-%m-%d %H:%M:%S").map(|d| d.and_utc())
        })
        .map_err(|_| "Invalid timer timestamp".into())
}
pub fn start_timer(entry: TimeEntry, db: CalendarState<'_>) -> Result<i64> {
    let start = instant(&entry.start_time)?.to_rfc3339();
    if !["MANUAL", "POMODORO", "COUNTDOWN"].contains(&entry.timer_type.as_str()) {
        return Err("Invalid timer type".into());
    }
    let mut db = db.lock().map_err(|e| e.to_string())?;
    let tx = db
        .conn
        .transaction_with_behavior(TransactionBehavior::Immediate)
        .map_err(|e| e.to_string())?;
    let table = match entry.item_type.as_str() {
        "TASK" => Some("tasks"),
        "EVENT" => Some("events"),
        "CATEGORY" => Some("categories"),
        "MANUAL" => None,
        _ => return Err("Invalid timer target".into()),
    };
    if let Some(table) = table {
        let exists: bool = tx
            .query_row(
                &format!("SELECT EXISTS(SELECT 1 FROM {table} WHERE id=?)"),
                [entry.item_id],
                |r| r.get(0),
            )
            .map_err(|e| e.to_string())?;
        if !exists {
            return Err("Timer target no longer exists".into());
        }
    }
    let active=tx.query_row("SELECT id,item_type,item_id,start_time,end_time,duration_seconds,timer_type,created_at FROM time_tracking WHERE end_time IS NULL ORDER BY id DESC LIMIT 1",[],row).optional().map_err(|e|e.to_string())?;
    if let Some(active) = active {
        if active.item_type == entry.item_type
            && active.item_id == entry.item_id
            && active.timer_type == entry.timer_type
        {
            return Ok(active.id.unwrap());
        }
        return Err("Stop the active timer before starting another".into());
    }
    tx.execute(
        "INSERT INTO time_tracking(item_type,item_id,start_time,timer_type) VALUES(?1,?2,?3,?4)",
        params![entry.item_type, entry.item_id, start, entry.timer_type],
    )
    .map_err(|e| e.to_string())?;
    let id = tx.last_insert_rowid();
    tx.commit().map_err(|e| e.to_string())?;
    Ok(id)
}
pub fn stop_timer(id: i64, end_time: String, db: CalendarState<'_>) -> Result<()> {
    let end = instant(&end_time)?;
    let mut db = db.lock().map_err(|e| e.to_string())?;
    let tx = db
        .conn
        .transaction_with_behavior(TransactionBehavior::Immediate)
        .map_err(|e| e.to_string())?;
    let entry=tx.query_row("SELECT id,item_type,item_id,start_time,end_time,duration_seconds,timer_type,created_at FROM time_tracking WHERE id=?",[id],row).map_err(|e|e.to_string())?;
    if entry.end_time.is_some() {
        return Ok(());
    }
    let duration = (end - instant(&entry.start_time)?).num_seconds();
    if duration < 0 {
        return Err("Timer end precedes its start".into());
    }
    tx.execute(
        "UPDATE time_tracking SET end_time=?1,duration_seconds=?2 WHERE id=?3",
        params![end.to_rfc3339(), duration, id],
    )
    .map_err(|e| e.to_string())?;
    tx.commit().map_err(|e| e.to_string())
}
pub fn get_active_timer(db: CalendarState<'_>) -> Result<Option<TimeEntry>> {
    let db = db.lock().map_err(|e| e.to_string())?;
    db.conn.query_row("SELECT id,item_type,item_id,start_time,end_time,duration_seconds,timer_type,created_at FROM time_tracking WHERE end_time IS NULL ORDER BY id DESC LIMIT 1",[],row).optional().map_err(|e|e.to_string())
}
pub fn get_time_entries(
    item_type: Option<String>,
    item_id: Option<i64>,
    start_date: Option<String>,
    end_date: Option<String>,
    db: CalendarState<'_>,
) -> Result<Vec<TimeEntry>> {
    let db = db.lock().map_err(|e| e.to_string())?;
    for date in [&start_date, &end_date].into_iter().flatten() {
        let valid: Option<f64> = db
            .conn
            .query_row("SELECT julianday(?)", [date], |r| r.get(0))
            .map_err(|e| e.to_string())?;
        if valid.is_none() {
            return Err("Invalid report date".into());
        }
    }
    let mut stmt=db.conn.prepare("SELECT id,item_type,item_id,start_time,end_time,duration_seconds,timer_type,created_at FROM time_tracking WHERE (?1 IS NULL OR item_type=?1) AND (?2 IS NULL OR item_id=?2) AND (?3 IS NULL OR julianday(start_time)>=julianday(?3)) AND (?4 IS NULL OR (length(?4)=10 AND julianday(start_time)<julianday(?4)+1) OR (length(?4)!=10 AND julianday(start_time)<=julianday(?4))) ORDER BY julianday(start_time) DESC,id DESC").map_err(|e|e.to_string())?;
    let rows = stmt
        .query_map(params![item_type, item_id, start_date, end_date], row)
        .map_err(|e| e.to_string())?;
    rows.collect::<rusqlite::Result<_>>()
        .map_err(|e| e.to_string())
}
