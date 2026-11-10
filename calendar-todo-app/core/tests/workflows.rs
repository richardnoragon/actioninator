use calendar_todo_core::{Database, Request};
use serde_json::{json, Value};
fn send(db: &mut Database, a: Value) -> Value {
    let s = db.snapshot().unwrap();
    db.mutate(Request {
        operation_id: format!("op-{}", s["revision"]),
        expected_revision: s["revision"].as_i64().unwrap(),
        action: a,
    })
    .unwrap()
}
fn board(s: &Value, project: i64) -> i64 {
    s["boards"]
        .as_array()
        .unwrap()
        .iter()
        .find(|b| b["project_id"] == project)
        .unwrap()["id"]
        .as_i64()
        .unwrap()
}
fn col(s: &Value, b: i64, status: &str) -> i64 {
    s["defaults"]
        .as_array()
        .unwrap()
        .iter()
        .find(|d| d["board_id"] == b && d["status"] == status)
        .unwrap()["column_id"]
        .as_i64()
        .unwrap()
}
fn ctx(s: &Value, t: i64, b: i64) -> &Value {
    s["contexts"]
        .as_array()
        .unwrap()
        .iter()
        .find(|c| c["task_id"] == t && c["board_id"] == b)
        .unwrap()
}
#[test]
fn independent_status_and_additive_membership_survive_restart() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("tasks.db");
    let mut db = Database::open(&path).unwrap();
    let s = send(&mut db, json!({"type":"create_project","name":"A"}));
    let a = board(&s, 1);
    let s = send(&mut db, json!({"type":"create_project","name":"B"}));
    let b = board(&s, 2);
    let s = send(
        &mut db,
        json!({"type":"create_task","title":"Shared","board_id":a}),
    );
    let standalone = s["boards"][0]["id"].as_i64().unwrap();
    send(
        &mut db,
        json!({"type":"status","task_id":1,"board_id":a,"status":"COMPLETED"}),
    );
    let s = send(
        &mut db,
        json!({"type":"add_membership","task_id":1,"source_board_id":a,"board_id":b,"choice":"existing","column_id":col(&s,b,"PENDING")}),
    );
    assert_eq!(ctx(&s, 1, a)["status"], "COMPLETED");
    assert_eq!(ctx(&s, 1, b)["status"], "PENDING");
    assert_eq!(ctx(&s, 1, standalone)["status"], "PENDING");
    let done = ctx(&s, 1, a)["completed_at"].clone();
    let s = send(
        &mut db,
        json!({"type":"add_membership","task_id":1,"source_board_id":a,"board_id":b,"choice":"new","name":"Ignore","status":"COMPLETED"}),
    );
    assert_eq!(s["columns"].as_array().unwrap().len(), 9);
    assert_eq!(ctx(&s, 1, b)["status"], "PENDING");
    drop(db);
    let db = Database::open(&path).unwrap();
    let s = db.snapshot().unwrap();
    assert_eq!(ctx(&s, 1, a)["completed_at"], done);
    assert_eq!(ctx(&s, 1, b)["status"], "PENDING");
}
#[test]
fn retry_conflicts_and_rollback() {
    let mut db = Database::open(":memory:").unwrap();
    let req = || Request {
        operation_id: "same".into(),
        expected_revision: 0,
        action: json!({"type":"create_project","name":"A"}),
    };
    let first = db.mutate(req()).unwrap();
    assert_eq!(db.mutate(req()).unwrap(), first);
    assert_eq!(
        db.snapshot().unwrap()["boards"].as_array().unwrap().len(),
        2
    );
    let e = db
        .mutate(Request {
            operation_id: "stale".into(),
            expected_revision: 0,
            action: json!({"type":"create_project","name":"B"}),
        })
        .unwrap_err();
    assert_eq!(e.code, "CONFLICT");
    let s = db.snapshot().unwrap();
    let e=db.mutate(Request{operation_id:"invalid".into(),expected_revision:1,action:json!({"type":"add_membership","task_id":99,"source_board_id":1,"board_id":2,"choice":"new","name":"X","status":"PENDING"})}).unwrap_err();
    assert_eq!(e.code, "NOT_FOUND");
    assert_eq!(db.snapshot().unwrap(), s);
}
#[test]
fn deletion_preserves_destination_and_no_task_loss() {
    let mut db = Database::open(":memory:").unwrap();
    let s = send(&mut db, json!({"type":"create_project","name":"A"}));
    let a = board(&s, 1);
    let s = send(&mut db, json!({"type":"create_project","name":"B"}));
    let b = board(&s, 2);
    send(
        &mut db,
        json!({"type":"create_task","title":"One","board_id":a}),
    );
    send(
        &mut db,
        json!({"type":"create_task","title":"Two","board_id":a}),
    );
    send(
        &mut db,
        json!({"type":"status","task_id":1,"board_id":a,"status":"COMPLETED"}),
    );
    send(
        &mut db,
        json!({"type":"add_membership","task_id":1,"source_board_id":a,"board_id":b,"choice":"existing","column_id":col(&s,b,"PENDING")}),
    );
    let s = send(
        &mut db,
        json!({"type":"delete_project","board_id":a,"destination_board_id":b}),
    );
    assert_eq!(ctx(&s, 1, b)["status"], "PENDING");
    assert_eq!(s["tasks"].as_array().unwrap().len(), 2);
    assert_eq!(s["contexts"].as_array().unwrap().len(), 4);
    assert!(s["boards"].as_array().unwrap().iter().all(|x| x["id"] != a));
}
#[test]
fn legacy_adoption_preserves_data_and_creates_backup() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("old.db");
    let c = rusqlite::Connection::open(&path).unwrap();
    c.execute_batch(include_str!("../../migrations/001_initial_schema.sql"))
        .unwrap();
    c.execute("INSERT INTO tasks(title,status,kanban_column_id,kanban_order) VALUES('Legacy','COMPLETED',1,7)",[]).unwrap();
    drop(c);
    let db = Database::open(&path).unwrap();
    assert_eq!(
        db.connection()
            .query_row("SELECT kanban_order FROM tasks", [], |r| r.get::<_, i64>(0))
            .unwrap(),
        7
    );
    let s = db.snapshot().unwrap();
    assert_eq!(s["boards"].as_array().unwrap().len(), 1);
    assert_eq!(s["contexts"][0]["status"], "COMPLETED");
    assert_eq!(s["contexts"][0]["completed_at"], Value::Null);
    let report: Value = serde_json::from_str(s["migration_report"].as_str().unwrap()).unwrap();
    assert!(std::path::Path::new(report["backup"]["path"].as_str().unwrap()).exists());
    drop(db);
    Database::open(&path).unwrap();
    assert_eq!(
        std::fs::read_dir(dir.path())
            .unwrap()
            .filter(|x| x
                .as_ref()
                .unwrap()
                .file_name()
                .to_string_lossy()
                .contains("pre-projects"))
            .count(),
        1
    );
}
#[test]
fn movement_normalizes_peers_and_protects_defaults() {
    let mut db = Database::open(":memory:").unwrap();
    let s = send(&mut db, json!({"type":"create_project","name":"A"}));
    let b = board(&s, 1);
    for name in ["a", "b", "c"] {
        send(
            &mut db,
            json!({"type":"create_task","title":name,"board_id":b}),
        );
    }
    let s = send(
        &mut db,
        json!({"type":"move_status","task_id":3,"board_id":b,"column_id":col(&s,b,"PENDING"),"position":0}),
    );
    assert_eq!(ctx(&s, 3, b)["status_order"], 0);
    assert_eq!(ctx(&s, 1, b)["status_order"], 1);
    assert_eq!(ctx(&s, 2, b)["status_order"], 2);
    let e=db.mutate(Request{operation_id:"bad-delete".into(),expected_revision:s["revision"].as_i64().unwrap(),action:json!({"type":"delete_column","board_id":b,"column_id":col(&s,b,"PENDING"),"destination_column_id":col(&s,b,"COMPLETED")})}).unwrap_err();
    assert_eq!(e.code, "VALIDATION");
    assert_eq!(db.snapshot().unwrap(), s);
}
#[test]
fn custom_membership_failure_rolls_back_column() {
    let mut db = Database::open(":memory:").unwrap();
    let s = send(&mut db, json!({"type":"create_task","title":"x"}));
    let before = s.clone();
    let e=db.mutate(Request{operation_id:"bad".into(),expected_revision:s["revision"].as_i64().unwrap(),action:json!({"type":"add_membership","task_id":1,"source_board_id":1,"board_id":999,"choice":"new","name":"Review","status":"PENDING"})}).unwrap_err();
    assert_eq!(e.code, "PERSISTENCE");
    assert_eq!(db.snapshot().unwrap(), before);
}

#[test]
fn migration_failure_leaves_legacy_data_and_no_partial_ledger() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("partial.db");
    let c = rusqlite::Connection::open(&path).unwrap();
    c.execute_batch(include_str!("../../migrations/001_initial_schema.sql"))
        .unwrap();
    c.execute(
        "INSERT INTO tasks(title,status) VALUES('Keep','PENDING')",
        [],
    )
    .unwrap();
    // A conflicting partial extension must never be silently dropped or overwritten.
    c.execute("CREATE TABLE projects(custom TEXT)", []).unwrap();
    drop(c);
    assert!(Database::open(&path).is_err());
    let c = rusqlite::Connection::open(&path).unwrap();
    assert_eq!(
        c.query_row("SELECT title FROM tasks", [], |r| r.get::<_, String>(0))
            .unwrap(),
        "Keep"
    );
    assert_eq!(
        c.query_row(
            "SELECT count(*) FROM sqlite_master WHERE name='schema_migrations'",
            [],
            |r| r.get::<_, i64>(0)
        )
        .unwrap(),
        0
    );
}
#[test]
fn future_and_changed_schema_are_rejected() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("future.db");
    let db = Database::open(&path).unwrap();
    db.connection()
        .execute(
            "UPDATE schema_migrations SET checksum='edited' WHERE version=4",
            [],
        )
        .unwrap();
    drop(db);
    assert_eq!(
        Database::open(&path).err().unwrap().code,
        "UNSUPPORTED_SCHEMA"
    );
}
#[test]
fn query_plans_use_context_indexes() {
    let db = Database::open(":memory:").unwrap();
    let plan:String=db.connection().query_row("EXPLAIN QUERY PLAN SELECT task_id FROM task_contexts WHERE board_id=1 AND column_id=1 ORDER BY status_order,task_id",[],|r|r.get(3)).unwrap();
    assert!(plan.contains("task_contexts_status_order"), "{plan}");
}
#[test]
fn performance_snapshot_thousand_tasks() {
    let db = Database::open(":memory:").unwrap();
    let c = db.connection();
    c.execute_batch("BEGIN; WITH RECURSIVE n(x) AS (VALUES(1) UNION ALL SELECT x+1 FROM n WHERE x<1000) INSERT INTO tasks(id,title,status) SELECT x,'Task '||x,'PENDING' FROM n; INSERT INTO task_contexts(task_id,board_id,column_id,status,status_order,project_order) SELECT id,1,1,'PENDING',id-1,id-1 FROM tasks; COMMIT;").unwrap();
    let started = std::time::Instant::now();
    let s = db.snapshot().unwrap();
    assert_eq!(s["tasks"].as_array().unwrap().len(), 1000);
    assert!(started.elapsed() < std::time::Duration::from_secs(2));
}

#[test]
fn search_regression_shared_task_once_and_literal_query() {
    let mut db = Database::open(":memory:").unwrap();
    send(&mut db, json!({"type":"create_task","title":"100% done"}));
    send(&mut db, json!({"type":"create_task","title":"Another"}));
    assert_eq!(db.search("%").unwrap().as_array().unwrap().len(), 1);
    assert_eq!(db.search("done").unwrap()[0]["title"], "100% done");
    assert_eq!(
        db.search("' OR 1=1 --").unwrap().as_array().unwrap().len(),
        0
    );
}

#[test]
fn custom_columns_defaults_and_completion_time_are_stable() {
    let mut db = Database::open(":memory:").unwrap();
    let s = send(&mut db, json!({"type":"create_project","name":"A"}));
    let b = board(&s, 1);
    send(
        &mut db,
        json!({"type":"create_task","title":"Task","board_id":b}),
    );
    let s = send(
        &mut db,
        json!({"type":"status","task_id":1,"board_id":b,"status":"COMPLETED"}),
    );
    let time = ctx(&s, 1, b)["completed_at"].clone();
    let s = send(
        &mut db,
        json!({"type":"create_column","board_id":b,"name":"Accepted","status":"COMPLETED"}),
    );
    let newcol = s["columns"].as_array().unwrap().last().unwrap()["id"]
        .as_i64()
        .unwrap();
    let s = send(
        &mut db,
        json!({"type":"move_status","board_id":b,"task_id":1,"column_id":newcol}),
    );
    assert_eq!(ctx(&s, 1, b)["completed_at"], time);
    let s = send(
        &mut db,
        json!({"type":"delete_column","board_id":b,"column_id":col(&s,b,"COMPLETED"),"destination_column_id":newcol,"replacement_default_id":newcol}),
    );
    assert_eq!(col(&s, b, "COMPLETED"), newcol);
    let s = send(
        &mut db,
        json!({"type":"status","task_id":1,"board_id":b,"status":"PENDING"}),
    );
    assert!(ctx(&s, 1, b)["completed_at"].is_null());
}
#[test]
fn project_progress_and_last_membership_removal_preserve_standalone() {
    let mut db = Database::open(":memory:").unwrap();
    let s = send(&mut db, json!({"type":"create_project","name":"A"}));
    let b = board(&s, 1);
    send(
        &mut db,
        json!({"type":"create_task","title":"x","board_id":b}),
    );
    send(
        &mut db,
        json!({"type":"project_status","project_id":1,"status":"Waiting for review"}),
    );
    let s = send(
        &mut db,
        json!({"type":"status","task_id":1,"board_id":b,"status":"COMPLETED"}),
    );
    let project = s["boards"]
        .as_array()
        .unwrap()
        .iter()
        .find(|x| x["id"] == b)
        .unwrap();
    assert_eq!(project["done"], 1);
    assert_eq!(project["manual_status"], "Waiting for review");
    let s = send(
        &mut db,
        json!({"type":"remove_membership","task_id":1,"board_id":b}),
    );
    assert_eq!(s["tasks"].as_array().unwrap().len(), 1);
    assert_eq!(s["contexts"].as_array().unwrap().len(), 1);
    assert_eq!(s["contexts"][0]["status"], "PENDING");
}
#[test]
fn calendar_overlap_and_shared_search_use_persistent_records() {
    let db = Database::open(":memory:").unwrap();
    let id=db.save_event(&json!({"title":"Planning","start_time":"2026-11-10T10:00:00Z","end_time":"2026-11-10T11:00:00Z"})).unwrap();
    assert_eq!(
        db.calendar_events("2026-11-10T10:30:00Z", "2026-11-10T10:45:00Z")
            .unwrap()
            .as_array()
            .unwrap()
            .len(),
        1
    );
    assert_eq!(db.search_entities("planning", None).unwrap()[0]["id"], id);
    db.delete_event(id).unwrap();
    assert!(db
        .search_entities("planning", None)
        .unwrap()
        .as_array()
        .unwrap()
        .is_empty());
}
