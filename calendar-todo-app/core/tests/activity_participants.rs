use calendar_todo_core::{activity_commands::*, participant_commands::*, Database, Request};
use serde_json::json;
use std::sync::Mutex;
#[test]
fn timer_claim_is_idempotent_and_does_not_change_task_project_state() {
    let mut db = Database::open(":memory:").unwrap();
    let s = db.snapshot().unwrap();
    db.mutate(Request {
        operation_id: "timer-task".into(),
        expected_revision: s["revision"].as_i64().unwrap(),
        action: json!({"type":"create_task","title":"Tracked task"}),
    })
    .unwrap();
    let before = db.snapshot().unwrap();
    let task = before["tasks"][0]["id"].as_i64().unwrap();
    let db = Mutex::new(db);
    let entry = || {
        serde_json::from_value(json!({"item_type":"TASK","item_id":task,"start_time":"2026-11-13T09:00:00Z","timer_type":"MANUAL"})).unwrap()
    };
    let id = start_timer(entry(), &db).unwrap();
    assert_eq!(start_timer(entry(), &db).unwrap(), id);
    assert!(start_timer(
        serde_json::from_value(
            json!({"item_type":"MANUAL","start_time":"2026-11-13T09:01:00Z","timer_type":"MANUAL"})
        )
        .unwrap(),
        &db
    )
    .is_err());
    stop_timer(id, "2026-11-13T09:30:00Z".into(), &db).unwrap();
    assert!(get_active_timer(&db).unwrap().is_none());
    let entries = get_time_entries(Some("TASK".into()), Some(task), None, None, &db).unwrap();
    assert_eq!(entries.len(), 1);
    assert_eq!(entries[0].duration_seconds, Some(1800));
    assert_eq!(db.lock().unwrap().snapshot().unwrap(), before);
}
#[test]
fn participant_csv_import_is_repeatable_and_event_links_are_relational() {
    let db = Mutex::new(Database::open(":memory:").unwrap());
    let csv = "name,email,avatar_location\nAlice,alice@example.test,\n".to_string();
    import_participants_csv(csv.clone(), &db).unwrap();
    import_participants_csv(csv, &db).unwrap();
    let participants = get_participants(&db).unwrap();
    assert_eq!(participants.len(), 1);
    let person = participants[0].id.unwrap();
    let event=serde_json::from_value(json!({"title":"Meeting","start_time":"2026-11-13T09:00:00Z","end_time":"2026-11-13T10:00:00Z"})).unwrap();
    let id = db.lock().unwrap().series_save_event(&event, None).unwrap();
    add_participant_to_event(id, person, &db).unwrap();
    add_participant_to_event(id, person, &db).unwrap();
    assert_eq!(get_event_participants(id, &db).unwrap().len(), 1);
    assert!(import_participants_csv(
        "name,email,avatar_location\nValid,ok@example.test,\n,invalid@example.test,\n".into(),
        &db
    )
    .is_err());
    assert_eq!(get_participants(&db).unwrap().len(), 1);
    remove_participant_from_event(id, person, &db).unwrap();
    assert!(get_event_participants(id, &db).unwrap().is_empty());
    assert!(export_participants_csv(&db)
        .unwrap()
        .contains("alice@example.test"));
}
#[test]
fn note_title_search_updates_and_rolls_back_with_source_rows() {
    let mut db = Database::open(":memory:").unwrap();
    db.connection()
        .execute(
            "INSERT INTO notes(title,content) VALUES('Unique title','Body')",
            [],
        )
        .unwrap();
    assert_eq!(
        db.search_entities("Unique", Some("NOTE"))
            .unwrap()
            .as_array()
            .unwrap()
            .len(),
        1
    );
    db.connection()
        .execute_batch("BEGIN; UPDATE notes SET title='Transient'; ROLLBACK;")
        .unwrap();
    assert!(db
        .search_entities("Transient", Some("NOTE"))
        .unwrap()
        .as_array()
        .unwrap()
        .is_empty());
    assert_eq!(
        db.search_entities("Unique", Some("NOTE")).unwrap()[0]["title"],
        "Unique title"
    );
    // Task search remains the existing shared-task search, not the imported global-status index.
    let snapshot = db.snapshot().unwrap();
    db.mutate(Request {
        operation_id: "search-task".into(),
        expected_revision: snapshot["revision"].as_i64().unwrap(),
        action: json!({"type":"create_task","title":"Unique task"}),
    })
    .unwrap();
    assert_eq!(
        db.search_entities("Unique", Some("TASK"))
            .unwrap()
            .as_array()
            .unwrap()
            .len(),
        1
    );
}

#[test]
fn combined_search_results_are_bounded_without_changing_shared_task_search() {
    let db = Database::open(":memory:").unwrap();
    db.connection().execute_batch("WITH RECURSIVE n(x) AS (VALUES(1) UNION ALL SELECT x+1 FROM n WHERE x<300) INSERT INTO tasks(title) SELECT 'Bounded '||x FROM n;").unwrap();
    assert_eq!(
        db.search_entities("Bounded", None)
            .unwrap()
            .as_array()
            .unwrap()
            .len(),
        200
    );
    assert_eq!(db.search("Bounded").unwrap().as_array().unwrap().len(), 300);
}
