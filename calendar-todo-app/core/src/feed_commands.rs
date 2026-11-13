//! Bounded, atomic synchronization of explicitly dated holiday feeds.
use crate::Database;
type CalendarState<'a> = &'a std::sync::Mutex<Database>;
use chrono::{Duration, NaiveDate, NaiveDateTime};
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
type Result<T> = std::result::Result<T, String>;
#[derive(Debug, Deserialize, Serialize)]
pub struct HolidayFeed {
    pub id: Option<i64>,
    pub url: String,
    pub name: String,
    pub is_visible: bool,
    pub last_sync_time: Option<String>,
    pub sync_error: Option<String>,
    pub created_at: Option<String>,
    pub updated_at: Option<String>,
}
pub fn initialize(conn: &Connection) -> Result<()> {
    let has:bool=conn.query_row("SELECT EXISTS(SELECT 1 FROM pragma_table_info('holiday_feeds') WHERE name='sync_token')",[],|r|r.get(0)).map_err(|e|e.to_string())?;
    if !has {
        conn.execute_batch(
            "ALTER TABLE holiday_feeds ADD COLUMN sync_token INTEGER NOT NULL DEFAULT 0;",
        )
        .map_err(|e| e.to_string())?;
    }
    conn.execute_batch("CREATE TABLE IF NOT EXISTS holiday_feed_events(feed_id INTEGER NOT NULL REFERENCES holiday_feeds(id) ON DELETE CASCADE,event_uid TEXT NOT NULL,event_id INTEGER NOT NULL UNIQUE REFERENCES events(id) ON DELETE CASCADE,PRIMARY KEY(feed_id,event_uid)); CREATE TRIGGER IF NOT EXISTS native_feed_delete BEFORE DELETE ON holiday_feeds BEGIN DELETE FROM events WHERE id IN (SELECT event_id FROM holiday_feed_events WHERE feed_id=OLD.id); END;").map_err(|e|e.to_string())
}
fn validate(feed: &HolidayFeed) -> Result<()> {
    if feed.name.trim().is_empty() {
        return Err("Feed name is required".into());
    }
    let url = reqwest::Url::parse(&feed.url).map_err(|_| "Invalid feed URL")?;
    if !["http", "https"].contains(&url.scheme()) || url.host_str().is_none() {
        return Err("Use an HTTP or HTTPS feed URL".into());
    }
    Ok(())
}
pub fn get_holiday_feeds(db: CalendarState<'_>) -> Result<Vec<HolidayFeed>> {
    let db = db.lock().map_err(|e| e.to_string())?;
    let mut stmt=db.conn.prepare("SELECT id,url,name,is_visible,last_sync_time,sync_error,created_at,updated_at FROM holiday_feeds ORDER BY name,id").map_err(|e|e.to_string())?;
    let rows = stmt
        .query_map([], |r| {
            Ok(HolidayFeed {
                id: r.get(0)?,
                url: r.get(1)?,
                name: r.get(2)?,
                is_visible: r.get(3)?,
                last_sync_time: r.get(4)?,
                sync_error: r.get(5)?,
                created_at: r.get(6)?,
                updated_at: r.get(7)?,
            })
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<rusqlite::Result<_>>()
        .map_err(|e| e.to_string())
}
pub fn create_holiday_feed(feed: HolidayFeed, db: CalendarState<'_>) -> Result<i64> {
    validate(&feed)?;
    let db = db.lock().map_err(|e| e.to_string())?;
    db.conn
        .execute(
            "INSERT INTO holiday_feeds(url,name,is_visible) VALUES(?1,?2,?3)",
            params![feed.url, feed.name.trim(), feed.is_visible],
        )
        .map_err(|e| e.to_string())?;
    Ok(db.conn.last_insert_rowid())
}
pub fn update_holiday_feed(feed: HolidayFeed, db: CalendarState<'_>) -> Result<()> {
    validate(&feed)?;
    let db = db.lock().map_err(|e| e.to_string())?;
    let n=db.conn.execute("UPDATE holiday_feeds SET url=?1,name=?2,is_visible=?3,sync_token=sync_token+1 WHERE id=?4",params![feed.url,feed.name.trim(),feed.is_visible,feed.id.ok_or("Feed ID is required")?]).map_err(|e|e.to_string())?;
    if n == 0 {
        return Err("Feed no longer exists".into());
    }
    Ok(())
}
pub fn delete_holiday_feed(id: i64, db: CalendarState<'_>) -> Result<()> {
    db.lock()
        .map_err(|e| e.to_string())?
        .conn
        .execute("DELETE FROM holiday_feeds WHERE id=?", [id])
        .map_err(|e| e.to_string())?;
    Ok(())
}
struct FeedEvent {
    uid: String,
    title: String,
    description: Option<String>,
    start: String,
    end: String,
    all_day: bool,
}
fn text(s: &str) -> String {
    s.replace("\\n", "\n")
        .replace("\\N", "\n")
        .replace("\\,", ",")
        .replace("\\;", ";")
        .replace("\\\\", "\\")
}
fn feed_time(s: &str) -> Result<(String, bool)> {
    if s.len() == 8 {
        let d = NaiveDate::parse_from_str(s, "%Y%m%d").map_err(|_| "Invalid feed date")?;
        return Ok((format!("{d}T00:00:00Z"), true));
    }
    let d = NaiveDateTime::parse_from_str(s, "%Y%m%dT%H%M%SZ")
        .map_err(|_| "Feed times must be all-day dates or UTC timestamps")?;
    Ok((d.and_utc().to_rfc3339(), false))
}
fn parse(body: &str) -> Result<Vec<FeedEvent>> {
    if body.len() > 2_000_000 {
        return Err("Feed exceeds 2 MB".into());
    }
    let mut output = vec![];
    let mut seen = HashSet::new();
    let mut calendars = 0;
    for calendar in ical::IcalParser::new(std::io::Cursor::new(body.as_bytes())) {
        let calendar = calendar.map_err(|e| format!("Invalid calendar: {e}"))?;
        calendars += 1;
        for event in calendar.events {
            if event.properties.iter().any(|p| {
                ["RRULE", "RDATE", "EXDATE", "RECURRENCE-ID", "DURATION"].contains(&p.name.as_str())
            }) {
                return Err("Feed recurrence and duration rules are not supported. Use a feed with explicit event dates.".into());
            }
            let get = |name: &str| {
                event
                    .properties
                    .iter()
                    .find(|p| p.name == name)
                    .and_then(|p| p.value.clone())
            };
            let uid = get("UID")
                .filter(|v| !v.is_empty())
                .ok_or("Feed event needs a UID")?;
            if !seen.insert(uid.clone()) {
                return Err("Duplicate feed event UID".into());
            }
            if get("STATUS").as_deref() == Some("CANCELLED") {
                continue;
            }
            let title = text(&get("SUMMARY").ok_or("Feed event needs a title")?);
            let (start, all_day) =
                feed_time(&get("DTSTART").ok_or("Feed event needs a start date")?)?;
            let end = if let Some(end) = get("DTEND") {
                let (end, end_all_day) = feed_time(&end)?;
                if all_day != end_all_day {
                    return Err("Feed start/end date types differ".into());
                }
                end
            } else if all_day {
                (chrono::DateTime::parse_from_rfc3339(&start).map_err(|e| e.to_string())?
                    + Duration::days(1))
                .to_rfc3339()
            } else {
                start.clone()
            };
            if chrono::DateTime::parse_from_rfc3339(&end).map_err(|e| e.to_string())?
                < chrono::DateTime::parse_from_rfc3339(&start).map_err(|e| e.to_string())?
            {
                return Err("Feed event ends before it starts".into());
            }
            output.push(FeedEvent {
                uid,
                title,
                description: get("DESCRIPTION").map(|s| text(&s)),
                start,
                end,
                all_day,
            });
            if output.len() > 10000 {
                return Err("Feed exceeds 10,000 events".into());
            }
        }
    }
    if calendars != 1 {
        return Err("Expected one VCALENDAR".into());
    }
    Ok(output)
}
fn apply(db: &mut Database, id: i64, token: i64, body: &str) -> Result<()> {
    let events = parse(body)?;
    let tx = db.conn.transaction().map_err(|e| e.to_string())?;
    let current: Option<i64> = tx
        .query_row(
            "SELECT sync_token FROM holiday_feeds WHERE id=?",
            [id],
            |r| r.get(0),
        )
        .optional()
        .map_err(|e| e.to_string())?;
    if current != Some(token) {
        return Err("Feed changed during synchronization. Retry.".into());
    }
    let old = {
        let mut stmt = tx
            .prepare("SELECT event_uid,event_id FROM holiday_feed_events WHERE feed_id=?")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([id], |r| Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?)))
            .map_err(|e| e.to_string())?;
        rows.collect::<rusqlite::Result<HashMap<_, _>>>()
            .map_err(|e| e.to_string())?
    };
    let keep: HashSet<_> = events.iter().map(|e| e.uid.as_str()).collect();
    for (uid, event_id) in &old {
        if !keep.contains(uid.as_str()) {
            tx.execute("DELETE FROM events WHERE id=?", [event_id])
                .map_err(|e| e.to_string())?;
        }
    }
    for e in events {
        if let Some(event_id) = old.get(&e.uid) {
            tx.execute("UPDATE events SET title=?1,description=?2,start_time=?3,end_time=?4,is_all_day=?5 WHERE id=?6",params![e.title,e.description,e.start,e.end,e.all_day,event_id]).map_err(|e|e.to_string())?;
        } else {
            tx.execute("INSERT INTO events(title,description,start_time,end_time,is_all_day) VALUES(?1,?2,?3,?4,?5)",params![e.title,e.description,e.start,e.end,e.all_day]).map_err(|e|e.to_string())?;
            let event_id = tx.last_insert_rowid();
            tx.execute(
                "INSERT INTO holiday_feed_events(feed_id,event_uid,event_id) VALUES(?1,?2,?3)",
                params![id, e.uid, event_id],
            )
            .map_err(|e| e.to_string())?;
        }
    }
    tx.execute(
        "UPDATE holiday_feeds SET last_sync_time=datetime('now'),sync_error=NULL WHERE id=?",
        [id],
    )
    .map_err(|e| e.to_string())?;
    tx.commit().map_err(|e| e.to_string())
}
pub async fn sync_holiday_feed(id: i64, db: CalendarState<'_>) -> Result<()> {
    let (url, token) = {
        let mut db = db.lock().map_err(|e| e.to_string())?;
        let tx = db.conn.transaction().map_err(|e| e.to_string())?;
        tx.execute(
            "UPDATE holiday_feeds SET sync_token=sync_token+1 WHERE id=?",
            [id],
        )
        .map_err(|e| e.to_string())?;
        let result = tx
            .query_row(
                "SELECT url,sync_token FROM holiday_feeds WHERE id=?",
                [id],
                |r| Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?)),
            )
            .map_err(|e| e.to_string())?;
        tx.commit().map_err(|e| e.to_string())?;
        result
    };
    let downloaded = async {
        let client = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(10))
            .redirect(reqwest::redirect::Policy::limited(5))
            .build()
            .map_err(|e| e.to_string())?;
        let mut response = client
            .get(url)
            .send()
            .await
            .map_err(|e| e.to_string())?
            .error_for_status()
            .map_err(|e| e.to_string())?;
        let mut body = vec![];
        while let Some(chunk) = response.chunk().await.map_err(|e| e.to_string())? {
            if body.len() + chunk.len() > 2_000_000 {
                return Err("Feed exceeds 2 MB".into());
            }
            body.extend_from_slice(&chunk);
        }
        String::from_utf8(body).map_err(|e| e.to_string())
    }
    .await;
    let mut db = db.lock().map_err(|e| e.to_string())?;
    let result = downloaded.and_then(|body| apply(&mut db, id, token, &body));
    if let Err(error) = &result {
        db.conn
            .execute(
                "UPDATE holiday_feeds SET sync_error=?1 WHERE id=?2 AND sync_token=?3",
                params![error, id, token],
            )
            .map_err(|e| e.to_string())?;
    }
    result
}

pub(crate) fn migrate(conn: &mut Connection) -> crate::Result<()> {
    let sql = include_str!("../../migrations/009_holiday_feeds.sql");
    let checksum = crate::hash(sql);
    let existing: Option<String> = conn
        .query_row(
            "SELECT checksum FROM schema_migrations WHERE version=9",
            [],
            |r| r.get(0),
        )
        .optional()?;
    if let Some(existing) = existing {
        if existing != checksum {
            return Err(crate::fail(
                "UNSUPPORTED_SCHEMA",
                "Feed migration checksum mismatch",
            ));
        }
        return Ok(());
    }
    let tx = conn.transaction()?;
    tx.execute_batch(sql)?;
    tx.execute("INSERT INTO schema_migrations(version,name,checksum,mode) VALUES(9,'holiday_feeds',?1,'apply')", [checksum])?;
    tx.commit()?;
    Ok(())
}
#[cfg(test)]
mod tests {
    use super::*;
    fn ics(title: &str) -> String {
        format!("BEGIN:VCALENDAR\r\nVERSION:2.conn\r\nBEGIN:VEVENT\r\nUID:holiday\r\nSUMMARY:{title}\r\nDTSTART;VALUE=DATE:20261004\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n")
    }
    #[test]
    fn sync_preserves_ids_isolates_feeds_and_rejects_bad_or_obsolete_updates() {
        let mut db = Database::open(std::path::Path::new(":memory:")).unwrap();
        db.conn.execute_batch("INSERT INTO holiday_feeds(url,name) VALUES('https://example.test/a','A'),('https://example.test/b','B'); INSERT INTO events(title,start_time,end_time) VALUES('Personal','2026-10-04','2026-10-05');").unwrap();
        apply(&mut db, 1, 0, &ics("First")).unwrap();
        apply(&mut db, 2, 0, &ics("Other feed")).unwrap();
        let id: i64 = db
            .conn
            .query_row(
                "SELECT event_id FROM holiday_feed_events WHERE feed_id=1",
                [],
                |r| r.get(0),
            )
            .unwrap();
        apply(&mut db, 1, 0, &ics("Edited")).unwrap();
        assert_eq!(
            db.conn
                .query_row("SELECT title FROM events WHERE id=?", [id], |r| r
                    .get::<_, String>(0))
                .unwrap(),
            "Edited"
        );
        assert!(apply(&mut db, 1, 0, "invalid").is_err());
        assert!(apply(&mut db, 1, 99, &ics("Stale")).is_err());
        assert!(apply(
            &mut db,
            1,
            0,
            &ics("Repeated").replace("END:VEVENT", "RRULE:FREQ=YEARLY\r\nEND:VEVENT")
        )
        .is_err());
        let count: i64 = db
            .conn
            .query_row("SELECT count(*) FROM events", [], |r| r.get(0))
            .unwrap();
        assert_eq!(count, 3);
        db.conn
            .execute("DELETE FROM holiday_feeds WHERE id=1", [])
            .unwrap();
        assert_eq!(
            db.conn
                .query_row("SELECT count(*) FROM events", [], |r| r.get::<_, i64>(0))
                .unwrap(),
            2
        );
        apply(
            &mut db,
            2,
            0,
            &ics("Cancelled").replace("END:VEVENT", "STATUS:CANCELLED\r\nEND:VEVENT"),
        )
        .unwrap();
        assert_eq!(
            db.conn
                .query_row("SELECT count(*) FROM events", [], |r| r.get::<_, i64>(0))
                .unwrap(),
            1
        );
    }
    #[test]
    fn date_parsing_rejects_floating_and_timezone_times() {
        assert_eq!(
            parse(&ics("Holiday")).unwrap()[0].end,
            "2026-10-05T00:00:00+00:00"
        );
        assert!(parse(&ics("Bad").replace(
            "DTSTART;VALUE=DATE:20261004",
            "DTSTART;TZID=Europe/Berlin:20261004T100000"
        ))
        .is_err());
        assert!(parse(&ics("Duplicate").replace(
            "END:VCALENDAR",
            "BEGIN:VEVENT\r\nUID:holiday\r\nEND:VEVENT\r\nEND:VCALENDAR"
        ))
        .is_err());
    }
}
