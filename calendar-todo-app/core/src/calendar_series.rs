//! Calendar persistence shares the desktop library connection and transaction boundary.
use crate::Database;
use chrono::{
    DateTime, Datelike, Duration, FixedOffset, LocalResult, NaiveDate, NaiveDateTime, Offset,
    TimeZone,
};
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
type Result<T> = std::result::Result<T, String>;
fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}
fn timestamp(value: &str) -> Result<DateTime<FixedOffset>> {
    DateTime::parse_from_rfc3339(value).map_err(err)
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Event {
    pub id: Option<i64>,
    pub title: String,
    pub description: Option<String>,
    pub start_time: String,
    pub end_time: String,
    #[serde(default)]
    pub is_all_day: bool,
    pub location: Option<String>,
    pub priority: Option<i32>,
    pub category_id: Option<i64>,
    pub recurring_rule_id: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub original_start_time: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub original_local_date: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub local_start_time: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub local_end_time: Option<String>,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Rule {
    pub id: Option<i64>,
    pub frequency: String,
    pub interval: i32,
    pub days_of_week: Option<String>,
    pub day_of_month: Option<u32>,
    pub month_of_year: Option<u32>,
    pub end_date: Option<String>,
    pub end_occurrences: Option<u32>,
    pub timezone: Option<String>,
    pub gap_policy: Option<String>,
    pub fold_policy: Option<String>,
    pub duration_mode: Option<String>,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Exception {
    pub id: Option<i64>,
    pub event_id: i64,
    pub original_date: String,
    pub is_cancelled: bool,
    pub modified_title: Option<String>,
    pub modified_description: Option<String>,
    pub modified_start_time: Option<String>,
    pub modified_end_time: Option<String>,
    pub modified_location: Option<String>,
}
const FIELDS: &str = "id,title,description,start_time,end_time,is_all_day,location,priority,category_id,recurring_rule_id";
fn calendar_query() -> String {
    format!("SELECT {FIELDS} FROM events WHERE NOT EXISTS(SELECT 1 FROM holiday_feed_events h JOIN holiday_feeds f ON f.id=h.feed_id WHERE h.event_id=events.id AND f.is_visible=0) AND recurring_rule_id IS NOT NULL UNION ALL SELECT {FIELDS} FROM events WHERE NOT EXISTS(SELECT 1 FROM holiday_feed_events h JOIN holiday_feeds f ON f.id=h.feed_id WHERE h.event_id=events.id AND f.is_visible=0) AND recurring_rule_id IS NULL AND julianday(start_time)<julianday(?2) AND (julianday(end_time)>julianday(?1) OR (julianday(start_time)=julianday(end_time) AND julianday(start_time)>=julianday(?1)))")
}

fn event_row(r: &rusqlite::Row<'_>) -> rusqlite::Result<Event> {
    Ok(Event {
        id: r.get(0)?,
        title: r.get(1)?,
        description: r.get(2)?,
        start_time: r.get(3)?,
        end_time: r.get(4)?,
        is_all_day: r.get(5)?,
        location: r.get(6)?,
        priority: r.get(7)?,
        category_id: r.get(8)?,
        recurring_rule_id: r.get(9)?,
        original_start_time: None,
        original_local_date: None,
        local_start_time: None,
        local_end_time: None,
    })
}
fn rule(conn: &Connection, id: i64) -> Result<Rule> {
    let settings: Option<String> = conn
        .query_row(
            "SELECT settings_json FROM calendar_rule_settings WHERE rule_id=?",
            [id],
            |r| r.get(0),
        )
        .optional()
        .map_err(err)?;
    if let Some(settings) = settings {
        return serde_json::from_str(&settings).map_err(err);
    }
    Err(
        "This legacy series needs an explicit timezone and clock-change policy before expansion"
            .into(),
    )
}

fn weekdays(rule: &Rule) -> Result<Vec<u32>> {
    let days: Vec<u32> = match &rule.days_of_week {
        Some(s) => serde_json::from_str(s).map_err(err)?,
        None => vec![],
    };
    if days.iter().any(|d| *d > 6) {
        return Err("Weekdays must be between 0 and 6".into());
    }
    Ok(days)
}
fn date(value: &str) -> Result<NaiveDate> {
    if let Ok(t) = timestamp(value) {
        Ok(t.date_naive())
    } else {
        NaiveDate::parse_from_str(value, "%Y-%m-%d").map_err(err)
    }
}
fn write_rule(conn: &Connection, rule: &Rule) -> Result<i64> {
    if !["DAILY", "WEEKLY", "MONTHLY", "ANNUALLY"].contains(&rule.frequency.as_str())
        || rule.interval < 1
        || rule.end_occurrences == Some(0)
    {
        return Err("Invalid recurrence rule".into());
    }
    weekdays(rule)?;
    rule.timezone
        .as_deref()
        .ok_or("Choose a named timezone")?
        .parse::<chrono_tz::Tz>()
        .map_err(err)?;
    if !matches!(rule.gap_policy.as_deref(), Some("skip" | "shift_forward"))
        || !matches!(rule.fold_policy.as_deref(), Some("first" | "second"))
        || !matches!(
            rule.duration_mode.as_deref(),
            Some("elapsed" | "wall_clock")
        )
        || rule.day_of_month.is_some_and(|d| !(1..=31).contains(&d))
        || rule.month_of_year.is_some_and(|m| !(1..=12).contains(&m))
    {
        return Err(
            "Choose clock-change and duration behavior; recurrence dates must be valid".into(),
        );
    }
    if let Some(end) = &rule.end_date {
        date(end)?;
    }
    let values = params![
        rule.frequency,
        rule.interval,
        rule.days_of_week,
        rule.day_of_month,
        rule.month_of_year,
        rule.end_date,
        rule.end_occurrences,
        rule.id
    ];
    if let Some(id) = rule.id {
        if conn.execute("UPDATE recurring_rules SET frequency=?1,interval=?2,days_of_week=?3,day_of_month=?4,month_of_year=?5,end_date=?6,end_occurrences=?7 WHERE id=?8",values).map_err(err)?==0 { return Err("Recurrence rule no longer exists".into()); }
        persist_rule(conn, id, rule)?;
        Ok(id)
    } else {
        conn.execute("INSERT INTO recurring_rules(frequency,interval,days_of_week,day_of_month,month_of_year,end_date,end_occurrences,id) VALUES(?1,?2,?3,?4,?5,?6,?7,?8)",values).map_err(err)?;
        let id = conn.last_insert_rowid();
        persist_rule(conn, id, rule)?;
        Ok(id)
    }
}
fn persist_rule(conn: &Connection, id: i64, rule: &Rule) -> Result<()> {
    let mut owned = rule.clone();
    owned.id = Some(id);
    conn.execute("INSERT INTO calendar_rule_settings(rule_id,settings_json) VALUES(?1,?2) ON CONFLICT(rule_id) DO UPDATE SET settings_json=excluded.settings_json", params![id,serde_json::to_string(&owned).map_err(err)?]).map_err(err)?;
    Ok(())
}
impl Database {
    /// A supplied rule is copied for this event: editing one series cannot mutate a shared task rule.
    pub fn series_save_event(&mut self, event: &Event, recurrence: Option<&Rule>) -> Result<i64> {
        let mut converted = event.clone();
        if let Some(rule) = recurrence {
            let zone: chrono_tz::Tz = rule
                .timezone
                .as_deref()
                .ok_or("Choose a named timezone")?
                .parse()
                .map_err(err)?;
            for (local, target) in [
                (&event.local_start_time, &mut converted.start_time),
                (&event.local_end_time, &mut converted.end_time),
            ] {
                if let Some(local) = local {
                    let parsed = NaiveDateTime::parse_from_str(local, "%Y-%m-%dT%H:%M")
                        .or_else(|_| NaiveDateTime::parse_from_str(local, "%Y-%m-%dT%H:%M:%S"))
                        .map_err(err)?;
                    *target = resolve_local(zone, parsed, rule)?.ok_or("The first event falls in a skipped clock-change gap; choose another start/end")?.to_rfc3339();
                }
            }
        }
        let event = &converted;
        if event.title.trim().is_empty()
            || timestamp(&event.end_time)? < timestamp(&event.start_time)?
        {
            return Err("An event needs a title and ordered dates".into());
        }
        let tx = self.conn.transaction().map_err(err)?;
        let previous_rule: Option<i64> = if let Some(id) = event.id {
            tx.query_row(
                "SELECT recurring_rule_id FROM events WHERE id=?",
                [id],
                |row| row.get::<_, Option<i64>>(0),
            )
            .optional()
            .map_err(err)?
            .flatten()
        } else {
            None
        };
        let mut rule_id = event.recurring_rule_id;
        if let Some(r) = recurrence {
            let mut owned = r.clone();
            owned.id = None;
            rule_id = Some(write_rule(&tx, &owned)?);
        }
        let values = params![
            event.title.trim(),
            event.description,
            event.start_time,
            event.end_time,
            event.is_all_day,
            event.location,
            event.priority.unwrap_or(3),
            event.category_id,
            rule_id,
            event.id
        ];
        let id = if let Some(id) = event.id {
            if tx.execute("UPDATE events SET title=?1,description=?2,start_time=?3,end_time=?4,is_all_day=?5,location=?6,priority=?7,category_id=?8,recurring_rule_id=?9,updated_at=datetime('now') WHERE id=?10",values).map_err(err)?==0 { return Err("Event no longer exists".into()); }
            id
        } else {
            tx.execute("INSERT INTO events(title,description,start_time,end_time,is_all_day,location,priority,category_id,recurring_rule_id,id) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)",values).map_err(err)?;
            tx.last_insert_rowid()
        };
        if let Some(old) = previous_rule.filter(|old| Some(*old) != rule_id) {
            tx.execute("DELETE FROM recurring_rules WHERE id=?1 AND NOT EXISTS(SELECT 1 FROM events WHERE recurring_rule_id=?1) AND NOT EXISTS(SELECT 1 FROM tasks WHERE recurring_rule_id=?1)", [old]).map_err(err)?;
        }
        tx.commit().map_err(err)?;
        Ok(id)
    }
    /// One read snapshot contains both the masters and their expanded exceptions.
    pub fn series_occurrences(&self, start: &str, end: &str) -> Result<Vec<Event>> {
        let tx = self.conn.unchecked_transaction().map_err(err)?;
        let mut occurrences = Vec::new();
        for event in self.series_candidates(start, end)? {
            if event.recurring_rule_id.is_some() {
                occurrences.extend(self.series_expand(
                    event.id.ok_or("Stored event has no ID")?,
                    start,
                    end,
                )?);
            } else {
                occurrences.push(event);
            }
        }
        occurrences.sort_by_key(|event| (timestamp(&event.start_time).ok(), event.id));
        tx.commit().map_err(err)?;
        Ok(occurrences)
    }

    pub fn series_candidates(&self, start: &str, end: &str) -> Result<Vec<Event>> {
        if timestamp(start)? >= timestamp(end)? {
            return Err("Invalid calendar range".into());
        }
        // Include recurrence masters even when their original occurrence is outside the window.
        let mut stmt = self.conn.prepare(&calendar_query()).map_err(err)?;
        let rows = stmt
            .query_map(params![start, end], event_row)
            .map_err(err)?;
        rows.collect::<rusqlite::Result<Vec<_>>>().map_err(err)
    }
    pub fn series_delete_event(&mut self, id: i64) -> Result<()> {
        let tx = self.conn.transaction().map_err(err)?;
        let old: Option<i64> = tx
            .query_row(
                "SELECT recurring_rule_id FROM events WHERE id=?",
                [id],
                |row| row.get::<_, Option<i64>>(0),
            )
            .optional()
            .map_err(err)?
            .flatten();
        tx.execute("DELETE FROM events WHERE id=?", [id])
            .map_err(err)?;
        if let Some(rule_id) = old {
            tx.execute("DELETE FROM recurring_rules WHERE id=?1 AND NOT EXISTS(SELECT 1 FROM events WHERE recurring_rule_id=?1) AND NOT EXISTS(SELECT 1 FROM tasks WHERE recurring_rule_id=?1)", [rule_id]).map_err(err)?;
        }
        tx.commit().map_err(err)
    }
    pub fn series_rule(&self, id: i64) -> Result<Rule> {
        rule(&self.conn, id)
    }
    pub fn series_save_rule(&self, r: &Rule) -> Result<i64> {
        let tx = self.conn.unchecked_transaction().map_err(err)?;
        let id = write_rule(&tx, r)?;
        tx.commit().map_err(err)?;
        Ok(id)
    }
    pub fn series_exceptions(&self, event_id: i64) -> Result<Vec<Exception>> {
        let mut stmt=self.conn.prepare("SELECT id,event_id,original_date,is_cancelled,modified_title,modified_description,modified_start_time,modified_end_time,modified_location FROM event_exceptions WHERE event_id=? ORDER BY id").map_err(err)?;
        let rows = stmt
            .query_map([event_id], |r| {
                Ok(Exception {
                    id: r.get(0)?,
                    event_id: r.get(1)?,
                    original_date: r.get(2)?,
                    is_cancelled: r.get(3)?,
                    modified_title: r.get(4)?,
                    modified_description: r.get(5)?,
                    modified_start_time: r.get(6)?,
                    modified_end_time: r.get(7)?,
                    modified_location: r.get(8)?,
                })
            })
            .map_err(err)?;
        rows.collect::<rusqlite::Result<Vec<_>>>().map_err(err)
    }
    pub fn series_save_exception(&mut self, e: &Exception) -> Result<i64> {
        let original = date(&e.original_date)?.to_string();
        if let Some(s) = &e.modified_start_time {
            timestamp(s)?;
        }
        if let Some(s) = &e.modified_end_time {
            timestamp(s)?;
        }
        if let (Some(start), Some(end)) = (&e.modified_start_time, &e.modified_end_time) {
            if timestamp(end)? < timestamp(start)? {
                return Err("Exception dates must be ordered".into());
            }
        }
        let tx = self.conn.transaction().map_err(err)?;
        if let Some(id) = e.id {
            if tx
                .execute(
                    "DELETE FROM event_exceptions WHERE id=? AND event_id=?",
                    params![id, e.event_id],
                )
                .map_err(err)?
                == 0
            {
                return Err("Exception no longer exists".into());
            }
        }
        tx.execute(
            "DELETE FROM event_exceptions WHERE event_id=? AND date(original_date)=?",
            params![e.event_id, original],
        )
        .map_err(err)?;
        tx.execute("INSERT INTO event_exceptions(id,event_id,original_date,is_cancelled,modified_title,modified_description,modified_start_time,modified_end_time,modified_location) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9)",params![e.id,e.event_id,original,e.is_cancelled,e.modified_title,e.modified_description,e.modified_start_time,e.modified_end_time,e.modified_location]).map_err(err)?;
        let id = tx.last_insert_rowid();
        tx.commit().map_err(err)?;
        Ok(id)
    }
    pub fn series_delete_exception(&self, id: i64) -> Result<()> {
        self.conn
            .execute("DELETE FROM event_exceptions WHERE id=?", [id])
            .map_err(err)?;
        Ok(())
    }
    pub fn series_expand(&self, id: i64, start: &str, end: &str) -> Result<Vec<Event>> {
        let lower = timestamp(start)?;
        let upper = timestamp(end)?;
        if lower >= upper {
            return Err("Invalid calendar range".into());
        }
        let master = self
            .conn
            .query_row(
                &format!("SELECT {FIELDS} FROM events WHERE id=?"),
                [id],
                event_row,
            )
            .map_err(err)?;
        let r = rule(
            &self.conn,
            master.recurring_rule_id.ok_or("Event is not recurring")?,
        )?;
        if r.interval < 1 {
            return Err("Invalid recurrence interval".into());
        }
        let days = weekdays(&r)?;
        let zone: chrono_tz::Tz = r
            .timezone
            .as_deref()
            .ok_or("Series timezone is missing")?
            .parse()
            .map_err(err)?;
        let first = timestamp(&master.start_time)?.with_timezone(&zone);
        let original_end = timestamp(&master.end_time)?.with_timezone(&zone);
        let duration = original_end.signed_duration_since(first);
        let local_duration = original_end.naive_local() - first.naive_local();
        let last = r.end_date.as_deref().map(date).transpose()?;
        let exceptions = self.series_exceptions(id)?;
        // Scan through the latest original exception as it may have moved into this range.
        let mut until = upper.with_timezone(&zone).date_naive();
        for e in &exceptions {
            until = until.max(date(&e.original_date)?);
        }
        let span = (until - first.date_naive()).num_days();
        if span > 366_000 {
            return Err("Recurrence expansion exceeds the supported 1000-year window".into());
        }
        let mut result = vec![];
        let mut count = 0;
        for offset in 0..=span.max(-1) {
            let local_date = first
                .date_naive()
                .checked_add_signed(Duration::days(offset))
                .ok_or("Recurrence date overflow")?;
            let local = local_date.and_time(first.time());
            // Match recurrence by local calendar date before resolving DST.
            let at = local;
            if last.is_some_and(|end| at.date() > end) {
                break;
            }
            let months = (at.year() - first.year()) * 12 + at.month() as i32 - first.month() as i32;
            let matches = match r.frequency.as_str() {
                "DAILY" => offset % i64::from(r.interval) == 0,
                "WEEKLY" => {
                    (offset + i64::from(first.weekday().num_days_from_monday())) / 7
                        % i64::from(r.interval)
                        == 0
                        && if days.is_empty() {
                            at.weekday() == first.weekday()
                        } else {
                            days.contains(&at.weekday().num_days_from_sunday())
                        }
                }
                "MONTHLY" => {
                    months % r.interval == 0
                        && at.day()
                            == r.day_of_month
                                .unwrap_or(first.day())
                                .min(last_day(at.year(), at.month())?)
                }
                "ANNUALLY" => {
                    (at.year() - first.year()) % r.interval == 0
                        && at.month() == r.month_of_year.unwrap_or(first.month())
                        && at.day() == r.day_of_month.unwrap_or(first.day())
                }
                _ => return Err("Unsupported recurrence frequency".into()),
            };
            if !matches {
                continue;
            }
            let Some(resolved) = resolve_local(zone, local, &r)? else {
                continue;
            };
            let resolved_end =
                if master.is_all_day || r.duration_mode.as_deref() == Some("wall_clock") {
                    let Some(end) = resolve_local(
                        zone,
                        local
                            .checked_add_signed(local_duration)
                            .ok_or("End date overflow")?,
                        &r,
                    )?
                    else {
                        continue;
                    };
                    end
                } else {
                    resolved
                        .checked_add_signed(duration)
                        .ok_or("End date overflow")?
                };
            if resolved_end < resolved {
                return Err("Clock-change policy makes event end precede start".into());
            }
            count += 1;
            if r.end_occurrences.is_some_and(|limit| count > limit) {
                break;
            }
            let mut occurrence = master.clone();
            occurrence.original_start_time = Some(resolved.to_rfc3339());
            // A shifted gap may cross a date boundary; exception identity remains
            // the originally scheduled civil day, not the resolved instant's day.
            occurrence.original_local_date = Some(local_date.to_string());
            occurrence.start_time = resolved.to_rfc3339();
            occurrence.end_time = resolved_end.to_rfc3339();
            if let Some(e) = exceptions
                .iter()
                .rev()
                .find(|e| date(&e.original_date).ok() == Some(at.date()))
            {
                if e.is_cancelled {
                    continue;
                }
                if let Some(v) = &e.modified_title {
                    occurrence.title = v.clone();
                }
                if e.modified_description.is_some() {
                    occurrence.description = e.modified_description.clone();
                }
                if e.modified_location.is_some() {
                    occurrence.location = e.modified_location.clone();
                }
                if let Some(v) = &e.modified_start_time {
                    occurrence.start_time = v.clone();
                }
                if let Some(v) = &e.modified_end_time {
                    occurrence.end_time = v.clone();
                }
            }
            let occurrence_start = timestamp(&occurrence.start_time)?;
            let occurrence_end = timestamp(&occurrence.end_time)?;
            if occurrence_start < upper
                && (occurrence_end > lower
                    || (occurrence_start == occurrence_end && occurrence_start >= lower))
            {
                result.push(occurrence);
            }
        }
        result.sort_by_key(|e| timestamp(&e.start_time).ok());
        Ok(result)
    }
}

pub(crate) fn migrate(conn: &mut Connection) -> crate::Result<()> {
    let sql = include_str!("../../migrations/005_named_calendar_series.sql");
    let expected = crate::hash(sql);
    let existing: Option<String> = conn
        .query_row(
            "SELECT checksum FROM schema_migrations WHERE version=5",
            [],
            |r| r.get(0),
        )
        .optional()?;
    if let Some(checksum) = existing {
        if checksum != expected {
            return Err(crate::fail(
                "UNSUPPORTED_SCHEMA",
                "Calendar migration checksum mismatch",
            ));
        }
        return Ok(());
    }
    let tx = conn.transaction()?;
    tx.execute_batch(sql)?;
    tx.execute("INSERT INTO schema_migrations(version,name,checksum,mode) VALUES(5,'named_calendar_series',?1,'apply')", [expected])?;
    tx.commit()?;
    Ok(())
}
fn last_day(year: i32, month: u32) -> Result<u32> {
    let (y, m) = if month == 12 {
        (year + 1, 1)
    } else {
        (year, month + 1)
    };
    Ok(NaiveDate::from_ymd_opt(y, m, 1)
        .ok_or("Date overflow")?
        .pred_opt()
        .ok_or("Date overflow")?
        .day())
}
fn resolve_local(
    zone: chrono_tz::Tz,
    local: NaiveDateTime,
    rule: &Rule,
) -> Result<Option<DateTime<chrono_tz::Tz>>> {
    match zone.from_local_datetime(&local) {
        LocalResult::Single(at) => Ok(Some(at)),
        LocalResult::Ambiguous(a, b) => match rule.fold_policy.as_deref() {
            Some("first") => Ok(Some(a.min(b))),
            Some("second") => Ok(Some(a.max(b))),
            _ => Err("Choose behavior for repeated local times".into()),
        },
        LocalResult::None if rule.gap_policy.as_deref() == Some("skip") => Ok(None),
        LocalResult::None if rule.gap_policy.as_deref() == Some("shift_forward") => {
            // Determine the actual offset jump (also handles half-hour and date-line gaps).
            for minutes in 1..=2880 {
                let delta = Duration::minutes(minutes);
                let before = local.checked_sub_signed(delta).ok_or("Date overflow")?;
                let after = local.checked_add_signed(delta).ok_or("Date overflow")?;
                if let (Some(a), Some(b)) = (
                    zone.from_local_datetime(&before).earliest(),
                    zone.from_local_datetime(&after).latest(),
                ) {
                    let seconds =
                        b.offset().fix().local_minus_utc() - a.offset().fix().local_minus_utc();
                    if seconds <= 0 {
                        return Err("Could not resolve timezone gap".into());
                    }
                    let shifted = local
                        .checked_add_signed(Duration::seconds(i64::from(seconds)))
                        .ok_or("Date overflow")?;
                    return match zone.from_local_datetime(&shifted) {
                        LocalResult::Single(at) => Ok(Some(at)),
                        LocalResult::Ambiguous(a, b) => {
                            Ok(Some(if rule.fold_policy.as_deref() == Some("second") {
                                a.max(b)
                            } else {
                                a.min(b)
                            }))
                        }
                        _ => Err("Could not resolve timezone gap".into()),
                    };
                }
            }
            Err("Timezone gap exceeds supported two-day boundary".into())
        }
        _ => Err("Choose behavior for nonexistent local times".into()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn event() -> Event {
        serde_json::from_value(serde_json::json!({"title":"Series","start_time":"2024-01-01T09:00:00Z","end_time":"2024-01-01T10:00:00Z"})).unwrap()
    }
    fn daily() -> Rule {
        serde_json::from_value(serde_json::json!({"frequency":"DAILY","interval":1,"timezone":"UTC","gap_policy":"skip","fold_policy":"first","duration_mode":"elapsed"})).unwrap()
    }
    fn store() -> (tempfile::TempDir, Database) {
        let dir = tempfile::tempdir().unwrap();
        let s = Database::open(dir.path().join("library.db")).unwrap();
        (dir, s)
    }
    #[test]
    fn atomic_create_update_and_restart() {
        let (dir, mut s) = store();
        let mut e = event();
        e.category_id = Some(9999);
        assert!(s.series_save_event(&e, Some(&daily())).is_err());
        assert_eq!(
            s.conn
                .query_row("SELECT count(*) FROM recurring_rules", [], |r| r
                    .get::<_, i64>(0))
                .unwrap(),
            0
        );
        e.category_id = None;
        let id = s.series_save_event(&e, Some(&daily())).unwrap();
        e.id = Some(id);
        e.title = "Changed".into();
        e.category_id = Some(9999);
        assert!(s.series_save_event(&e, Some(&daily())).is_err());
        assert_eq!(
            s.conn
                .query_row("SELECT title FROM events WHERE id=?", [id], |r| r
                    .get::<_, String>(0))
                .unwrap(),
            "Series"
        );
        assert_eq!(
            s.conn
                .query_row("SELECT count(*) FROM recurring_rules", [], |r| r
                    .get::<_, i64>(0))
                .unwrap(),
            1
        );
        drop(s);
        let s = Database::open(dir.path().join("library.db")).unwrap();
        let seeds = s
            .series_candidates("2026-01-01T00:00:00Z", "2026-01-03T00:00:00Z")
            .unwrap();
        assert_eq!(seeds.len(), 1);
        let occurrences = s
            .series_expand(id, "2026-01-01T00:00:00Z", "2026-01-03T00:00:00Z")
            .unwrap();
        assert_eq!(occurrences.len(), 2);
        assert!(occurrences[0].start_time.starts_with("2026-01-01"));
    }
    #[test]
    fn recurrence_limits_weekdays_and_calendar_edges() {
        let (_dir, mut s) = store();
        let mut r = daily();
        r.frequency = "WEEKLY".into();
        r.interval = 2;
        r.days_of_week = Some("[1,3]".into());
        r.end_occurrences = Some(3);
        let id = s.series_save_event(&event(), Some(&r)).unwrap();
        let rows = s
            .series_expand(id, "2024-01-01T00:00:00Z", "2024-02-01T00:00:00Z")
            .unwrap();
        assert_eq!(
            rows.iter()
                .map(|e| e.start_time[..10].to_string())
                .collect::<Vec<_>>(),
            vec!["2024-01-01", "2024-01-03", "2024-01-15"]
        );
        let mut e = event();
        e.start_time = "2024-01-31T09:00:00Z".into();
        e.end_time = "2024-01-31T10:00:00Z".into();
        let mut r = daily();
        r.frequency = "MONTHLY".into();
        r.end_date = Some("2024-03-31".into());
        let id = s.series_save_event(&e, Some(&r)).unwrap();
        let rows = s
            .series_expand(id, "2024-01-01T00:00:00Z", "2024-05-01T00:00:00Z")
            .unwrap();
        assert_eq!(rows.len(), 3);
        assert!(rows[1].start_time.starts_with("2024-02-29"));
        assert!(rows[2].start_time.starts_with("2024-03-31"));
        r.frequency = "ANNUALLY".into();
        r.end_date = None;
        e.start_time = "2024-02-29T09:00:00Z".into();
        e.end_time = "2024-02-29T10:00:00Z".into();
        let id = s.series_save_event(&e, Some(&r)).unwrap();
        assert_eq!(
            s.series_expand(id, "2025-01-01T00:00:00Z", "2029-01-01T00:00:00Z")
                .unwrap()
                .len(),
            1
        );
    }
    #[test]
    fn exceptions_cancel_move_and_replace_without_duplicates() {
        let (_dir, mut s) = store();
        let id = s.series_save_event(&event(), Some(&daily())).unwrap();
        let mut ex: Exception = serde_json::from_value(
            serde_json::json!({"event_id":id,"original_date":"2024-01-01","is_cancelled":true}),
        )
        .unwrap();
        s.series_save_exception(&ex).unwrap();
        assert!(s
            .series_expand(id, "2024-01-01T00:00:00Z", "2024-01-02T00:00:00Z")
            .unwrap()
            .is_empty());
        ex.is_cancelled = false;
        ex.modified_title = Some("Moved".into());
        ex.modified_start_time = Some("2023-12-20T09:00:00Z".into());
        ex.modified_end_time = Some("2023-12-20T10:00:00Z".into());
        s.series_save_exception(&ex).unwrap();
        assert_eq!(s.series_exceptions(id).unwrap().len(), 1);
        let rows = s
            .series_expand(id, "2023-12-20T00:00:00Z", "2023-12-21T00:00:00Z")
            .unwrap();
        assert_eq!(rows[0].title, "Moved");
        assert!(rows[0]
            .original_start_time
            .as_ref()
            .unwrap()
            .starts_with("2024-01-01"));
        s.series_delete_event(id).unwrap();
        assert!(s.series_exceptions(id).unwrap().is_empty());
        assert_eq!(
            s.conn
                .query_row("SELECT count(*) FROM recurring_rules", [], |r| r
                    .get::<_, i64>(0))
                .unwrap(),
            0
        );
    }
    #[test]
    fn editing_or_deleting_a_series_preserves_other_users_of_its_rule() {
        let (_dir, mut s) = store();
        let first = s.series_save_event(&event(), Some(&daily())).unwrap();
        let mut shared = s
            .series_candidates("2024-01-01T00:00:00Z", "2024-01-02T00:00:00Z")
            .unwrap()
            .remove(0);
        let original_rule = shared.recurring_rule_id.unwrap();
        shared.id = None;
        let second = s.series_save_event(&shared, None).unwrap();
        shared.id = Some(first);
        let mut weekly = daily();
        weekly.frequency = "WEEKLY".into();
        s.series_save_event(&shared, Some(&weekly)).unwrap();
        assert_eq!(s.series_rule(original_rule).unwrap().frequency, "DAILY");
        assert_eq!(
            s.series_expand(second, "2024-01-01T00:00:00Z", "2024-01-03T00:00:00Z")
                .unwrap()
                .len(),
            2
        );
        s.series_delete_event(first).unwrap();
        assert!(s.series_rule(original_rule).is_ok());
        assert_eq!(
            s.conn
                .query_row("SELECT count(*) FROM recurring_rules", [], |r| r
                    .get::<_, i64>(0))
                .unwrap(),
            1
        );
    }

    #[test]
    fn rejects_invalid_rules_and_ranges() {
        let (_dir, mut s) = store();
        let mut r = daily();
        r.interval = 0;
        assert!(s.series_save_event(&event(), Some(&r)).is_err());
        r.interval = 1;
        r.days_of_week = Some("[9]".into());
        assert!(s.series_save_event(&event(), Some(&r)).is_err());
        assert!(s
            .series_candidates("invalid", "2024-01-01T00:00:00Z")
            .is_err());
        let mut e = event();
        e.title = " ".into();
        assert!(s.series_save_event(&e, None).is_err());
    }
    #[test]
    fn calendar_range_candidates_use_indexes_and_do_not_duplicate_masters() {
        let (_dir, mut store) = store();
        let master = store.series_save_event(&event(), Some(&daily())).unwrap();
        let tx = store.conn.transaction().unwrap();
        for index in 0..5000 {
            tx.execute("INSERT INTO events(title,start_time,end_time) VALUES(?1,'2030-01-01T09:00:00Z','2030-01-01T10:00:00Z')", [format!("Future {index}")]).unwrap();
        }
        tx.commit().unwrap();
        store.conn.execute_batch("ANALYZE").unwrap();
        let mut statement = store
            .conn
            .prepare(&format!("EXPLAIN QUERY PLAN {}", calendar_query()))
            .unwrap();
        let plan = statement
            .query_map(
                params!["2024-01-01T00:00:00Z", "2024-01-02T00:00:00Z"],
                |row| row.get::<_, String>(3),
            )
            .unwrap()
            .collect::<rusqlite::Result<Vec<_>>>()
            .unwrap()
            .join("\n");
        assert!(plan.contains("idx_events_recurring_master"), "{plan}");
        assert!(plan.contains("idx_events_regular_start"), "{plan}");
        let rows = store
            .series_occurrences("2024-01-01T00:00:00Z", "2024-01-02T00:00:00Z")
            .unwrap();
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].id, Some(master));
    }
}
