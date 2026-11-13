use calendar_todo_core::{
    calendar_series::{Event, Rule},
    Database,
};
use serde_json::json;
fn event(start: &str, end: &str) -> Event {
    serde_json::from_value(json!({"title":"Timezone series","start_time":start,"end_time":end}))
        .unwrap()
}
fn rule() -> Rule {
    serde_json::from_value(json!({"frequency":"DAILY","interval":1,"end_occurrences":3,"timezone":"Europe/Berlin","gap_policy":"skip","fold_policy":"first","duration_mode":"elapsed"})).unwrap()
}
fn db() -> Database {
    Database::open(":memory:").unwrap()
}
#[test]
fn keeps_nine_am_across_both_clock_changes() {
    for (start, end, range_end, last_offset) in [
        (
            "2026-03-28T09:00:00+01:00",
            "2026-03-28T10:00:00+01:00",
            "2026-04-01T00:00:00Z",
            "+02:00",
        ),
        (
            "2026-10-24T09:00:00+02:00",
            "2026-10-24T10:00:00+02:00",
            "2026-10-28T00:00:00Z",
            "+01:00",
        ),
    ] {
        let mut db = db();
        let id = db
            .series_save_event(&event(start, end), Some(&rule()))
            .unwrap();
        let rows = db.series_expand(id, start, range_end).unwrap();
        assert_eq!(rows.len(), 3);
        assert!(rows.iter().all(|e| e.start_time.contains("T09:00:00")));
        assert!(rows[2].start_time.ends_with(last_offset));
    }
}
#[test]
fn skips_or_shifts_nonexistent_time_according_to_saved_policy() {
    for (policy, date, time) in [
        ("skip", "2026-03-30", "02:30:00"),
        ("shift_forward", "2026-03-29", "03:30:00"),
    ] {
        let mut db = db();
        let mut r = rule();
        r.gap_policy = Some(policy.into());
        let id = db
            .series_save_event(
                &event("2026-03-28T02:30:00+01:00", "2026-03-28T03:30:00+01:00"),
                Some(&r),
            )
            .unwrap();
        let rows = db
            .series_expand(id, "2026-03-28T00:00:00Z", "2026-04-02T00:00:00Z")
            .unwrap();
        assert_eq!(rows.len(), 3);
        assert!(rows[1].start_time.starts_with(&format!("{date}T{time}")));
    }
}
#[test]
fn repeated_times_use_the_chosen_first_or_second_instant() {
    for (policy, offset) in [("first", "+02:00"), ("second", "+01:00")] {
        let mut db = db();
        let mut r = rule();
        r.fold_policy = Some(policy.into());
        let id = db
            .series_save_event(
                &event("2026-10-24T02:30:00+02:00", "2026-10-24T03:30:00+02:00"),
                Some(&r),
            )
            .unwrap();
        let rows = db
            .series_expand(id, "2026-10-24T00:00:00Z", "2026-10-28T00:00:00Z")
            .unwrap();
        assert!(rows[1].start_time.ends_with(offset));
        assert!(rows[1].start_time.contains("T02:30:00"));
    }
}
#[test]
fn creator_selects_elapsed_or_wall_clock_duration() {
    for (mode, hour) in [("elapsed", "04:30:00"), ("wall_clock", "03:30:00")] {
        let mut db = db();
        let mut r = rule();
        r.duration_mode = Some(mode.into());
        let id = db
            .series_save_event(
                &event("2026-03-28T01:30:00+01:00", "2026-03-28T03:30:00+01:00"),
                Some(&r),
            )
            .unwrap();
        let rows = db
            .series_expand(id, "2026-03-28T00:00:00Z", "2026-04-02T00:00:00Z")
            .unwrap();
        assert!(rows[1].end_time.contains(hour));
    }
}
#[test]
fn monthly_31st_uses_february_last_day_without_drifting_march() {
    let mut db = db();
    let mut r = rule();
    r.frequency = "MONTHLY".into();
    let id = db
        .series_save_event(
            &event("2025-01-31T09:00:00+01:00", "2025-01-31T10:00:00+01:00"),
            Some(&r),
        )
        .unwrap();
    let rows = db
        .series_expand(id, "2025-01-01T00:00:00Z", "2025-04-01T00:00:00Z")
        .unwrap();
    assert_eq!(
        rows.iter().map(|e| &e.start_time[..10]).collect::<Vec<_>>(),
        vec!["2025-01-31", "2025-02-28", "2025-03-31"]
    );
}
#[test]
fn named_zone_local_inputs_are_resolved_by_backend_not_computer_zone() {
    let mut db = db();
    let mut e = event("2026-06-01T09:00:00Z", "2026-06-01T10:00:00Z");
    e.local_start_time = Some("2026-06-01T09:00".into());
    e.local_end_time = Some("2026-06-01T10:00".into());
    let id = db.series_save_event(&e, Some(&rule())).unwrap();
    let rows = db
        .series_expand(id, "2026-06-01T00:00:00Z", "2026-06-02T00:00:00Z")
        .unwrap();
    assert_eq!(rows[0].start_time, "2026-06-01T09:00:00+02:00");
}
#[test]
fn policies_survive_restart_and_unknown_zones_or_missing_choices_write_nothing() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("zones.db");
    let mut db = Database::open(&path).unwrap();
    let e = event("2026-03-28T09:00:00+01:00", "2026-03-28T10:00:00+01:00");
    let mut invalid = rule();
    invalid.timezone = Some("Not/AZone".into());
    assert!(db.series_save_event(&e, Some(&invalid)).is_err());
    invalid = rule();
    invalid.fold_policy = None;
    assert!(db.series_save_event(&e, Some(&invalid)).is_err());
    assert!(db
        .series_candidates("2026-01-01T00:00:00Z", "2027-01-01T00:00:00Z")
        .unwrap()
        .is_empty());
    let id = db.series_save_event(&e, Some(&rule())).unwrap();
    drop(db);
    let db = Database::open(path).unwrap();
    let rule_id = db
        .series_candidates("2026-01-01T00:00:00Z", "2027-01-01T00:00:00Z")
        .unwrap()[0]
        .recurring_rule_id
        .unwrap();
    let saved = db.series_rule(rule_id).unwrap();
    assert_eq!(saved.timezone.as_deref(), Some("Europe/Berlin"));
    assert_eq!(saved.duration_mode.as_deref(), Some("elapsed"));
    assert_eq!(
        db.series_expand(id, "2026-03-28T00:00:00Z", "2026-04-02T00:00:00Z")
            .unwrap()
            .len(),
        3
    );
}
#[test]
fn migration_checksum_is_checked_on_reopen() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("check.db");
    let db = Database::open(&path).unwrap();
    db.connection()
        .execute(
            "UPDATE schema_migrations SET checksum='edited' WHERE version=5",
            [],
        )
        .unwrap();
    drop(db);
    assert!(Database::open(path).is_err());
}

#[test]
fn shifted_date_line_gap_preserves_distinct_civil_occurrence_identity() {
    let mut db = db();
    let mut r = rule();
    r.timezone = Some("Pacific/Apia".into());
    r.gap_policy = Some("shift_forward".into());
    let id = db
        .series_save_event(
            &event("2011-12-29T09:00:00-10:00", "2011-12-29T10:00:00-10:00"),
            Some(&r),
        )
        .unwrap();
    let rows = db
        .series_expand(id, "2011-12-29T00:00:00Z", "2012-01-02T00:00:00Z")
        .unwrap();
    assert_eq!(rows.len(), 3);
    assert_eq!(rows[1].original_local_date.as_deref(), Some("2011-12-30"));
    assert!(rows[1].start_time.starts_with("2011-12-31"));
    assert_eq!(rows[2].original_local_date.as_deref(), Some("2011-12-31"));
    let exception = serde_json::from_value(
        json!({"event_id":id,"original_date":rows[1].original_local_date,"is_cancelled":true}),
    )
    .unwrap();
    db.series_save_exception(&exception).unwrap();
    let rows = db
        .series_expand(id, "2011-12-29T00:00:00Z", "2012-01-02T00:00:00Z")
        .unwrap();
    assert_eq!(rows.len(), 2);
    assert_eq!(rows[1].original_local_date.as_deref(), Some("2011-12-31"));
}
