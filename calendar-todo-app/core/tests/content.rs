use calendar_todo_core::{content_commands::*, Database, Request};
use serde_json::json;
use std::sync::Mutex;
fn note(title: &str, content: &str) -> Note {
    serde_json::from_value(json!({"title":title,"content":content})).unwrap()
}
#[test]
fn notes_link_to_shared_task_without_modifying_project_status_and_survive_restart() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("notes.db");
    let mut db = Database::open(&path).unwrap();
    let snapshot = db.snapshot().unwrap();
    db.mutate(Request {
        operation_id: "notes-task".into(),
        expected_revision: snapshot["revision"].as_i64().unwrap(),
        action: json!({"type":"create_task","title":"Shared task"}),
    })
    .unwrap();
    let before = db.snapshot().unwrap();
    let task_id = before["tasks"][0]["id"].as_i64().unwrap();
    let db = Mutex::new(db);
    let id = create_note(note("Meeting", "# Decisions"), &db).unwrap();
    let link = || {
        serde_json::from_value(json!({"note_id":id,"entity_type":"task","entity_id":task_id}))
            .unwrap()
    };
    link_note(link(), &db).unwrap();
    assert_eq!(
        get_notes_for_entity("task".into(), task_id, &db)
            .unwrap()
            .len(),
        1
    );
    assert_eq!(db.lock().unwrap().snapshot().unwrap(), before);
    drop(db);
    let db = Mutex::new(Database::open(path).unwrap());
    assert_eq!(
        get_notes_for_entity("task".into(), task_id, &db).unwrap()[0].content,
        "# Decisions"
    );
    unlink_note(link(), &db).unwrap();
    assert!(get_notes_for_entity("task".into(), task_id, &db)
        .unwrap()
        .is_empty());
    assert_eq!(get_notes(&db).unwrap().len(), 1);
    delete_note(id, &db).unwrap();
    assert!(get_notes(&db).unwrap().is_empty());
}
#[test]
fn content_import_is_additive_idempotent_and_validated_before_writing() {
    let db = Mutex::new(Database::open(":memory:").unwrap());
    create_note(note("Existing", "Keep me"), &db).unwrap();
    let bundle=json!({"version":1,"notes":[{"title":"Imported","content":"New"}],"categories":[{"name":"Work","color":"#112233","symbol":"circle"}]}).to_string();
    import_content(bundle.clone(), &db).unwrap();
    import_content(bundle, &db).unwrap();
    assert_eq!(get_notes(&db).unwrap().len(), 2);
    let exported = export_content(&db).unwrap();
    let exported: serde_json::Value = serde_json::from_str(&exported).unwrap();
    assert_eq!(exported["categories"].as_array().unwrap().len(), 1);
    let invalid=json!({"version":1,"notes":[{"title":"Should not write","content":"X"},{"title":" ","content":"invalid"}],"categories":[]}).to_string();
    assert!(import_content(invalid, &db).is_err());
    assert_eq!(get_notes(&db).unwrap().len(), 2);
    assert!(create_note(note(" ", "invalid"), &db).is_err());
}
