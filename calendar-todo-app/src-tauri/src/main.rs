#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use calendar_todo_core::{Database, Error, Request};
use serde_json::Value;
use std::sync::Mutex;
struct Store(Mutex<Database>);
fn locked<'a>(
    state: &'a tauri::State<'_, Store>,
) -> Result<std::sync::MutexGuard<'a, Database>, Error> {
    state.0.lock().map_err(|_| Error {
        code: "PERSISTENCE".into(),
        message: "Database lock poisoned; restart the application".into(),
    })
}
#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct TraceContext {
    trace_id: Option<String>,
}
fn log_timing(
    command: &str,
    started: std::time::Instant,
    success: bool,
    trace: Option<TraceContext>,
) {
    let level = std::env::var("RCTD_OBSERVABILITY_LEVEL").unwrap_or_else(|_| "info".into());
    if matches!(level.to_ascii_lowercase().as_str(), "error" | "warn") {
        return;
    }
    eprintln!(
        "{}",
        serde_json::json!({"event":"tauri_command_timing","command":command,"success":success,"duration_ms":started.elapsed().as_secs_f64()*1000.0,"trace_id":trace.and_then(|t|t.trace_id)})
    );
}
#[tauri::command]
fn get_task_workspace(
    trace_context: Option<TraceContext>,
    state: tauri::State<'_, Store>,
) -> Result<Value, Error> {
    let started = std::time::Instant::now();
    let result = locked(&state)?.snapshot();
    log_timing("get_task_workspace", started, result.is_ok(), trace_context);
    result
}
#[tauri::command]
fn mutate_task_workspace(
    request: Request,
    trace_context: Option<TraceContext>,
    state: tauri::State<'_, Store>,
) -> Result<Value, Error> {
    let started = std::time::Instant::now();
    let result = locked(&state)?.mutate(request);
    log_timing(
        "mutate_task_workspace",
        started,
        result.is_ok(),
        trace_context,
    );
    result
}
#[tauri::command]
fn get_categories(state: tauri::State<'_, Store>) -> Result<Value, Error> {
    locked(&state)?.categories()
}
#[tauri::command]
fn get_events_in_range(
    start: String,
    end: String,
    state: tauri::State<'_, Store>,
) -> Result<Value, Error> {
    locked(&state)?.calendar_events(&start, &end)
}
#[tauri::command]
fn create_event(event: Value, state: tauri::State<'_, Store>) -> Result<i64, Error> {
    locked(&state)?.save_event(&event)
}
#[tauri::command]
fn update_event(event: Value, state: tauri::State<'_, Store>) -> Result<(), Error> {
    locked(&state)?.save_event(&event).map(|_| ())
}
#[tauri::command]
fn delete_event(id: i64, state: tauri::State<'_, Store>) -> Result<(), Error> {
    locked(&state)?.delete_event(id)
}
#[tauri::command]
fn search_all(query: String, state: tauri::State<'_, Store>) -> Result<Value, Error> {
    locked(&state)?.search_entities(&query, None)
}
#[tauri::command]
fn search_notes(query: String, state: tauri::State<'_, Store>) -> Result<Value, Error> {
    locked(&state)?.search_entities(&query, Some("NOTE"))
}
#[tauri::command]
fn search_events(
    query: String,
    start_date: Option<String>,
    end_date: Option<String>,
    category_id: Option<i64>,
    state: tauri::State<'_, Store>,
) -> Result<Value, Error> {
    let found = locked(&state)?.search_entities(&query, Some("EVENT"))?;
    Ok(filter_search(
        found,
        start_date,
        end_date,
        category_id,
        None,
    ))
}
#[tauri::command]
fn search_tasks(
    query: String,
    due_date_start: Option<String>,
    due_date_end: Option<String>,
    category_id: Option<i64>,
    status: Option<String>,
    priority: Option<i64>,
    state: tauri::State<'_, Store>,
) -> Result<Value, Error> {
    let db = locked(&state)?;
    let found = filter_search(
        db.search_entities(&query, Some("TASK"))?,
        due_date_start,
        due_date_end,
        category_id,
        priority,
    );
    if let Some(status) = status {
        let snapshot = db.snapshot()?;
        Ok(serde_json::json!(found
            .as_array()
            .unwrap()
            .iter()
            .filter(|v| snapshot["contexts"]
                .as_array()
                .unwrap()
                .iter()
                .any(|c| c["task_id"] == v["id"] && c["status"] == status))
            .collect::<Vec<_>>()))
    } else {
        Ok(found)
    }
}
fn filter_search(
    found: Value,
    start: Option<String>,
    end: Option<String>,
    category: Option<i64>,
    priority: Option<i64>,
) -> Value {
    serde_json::json!(found
        .as_array()
        .unwrap()
        .iter()
        .filter(|v| {
            let date = v["date"].as_str().unwrap_or("").get(..10).unwrap_or("");
            start.as_ref().is_none_or(|s| date >= s.as_str())
                && end.as_ref().is_none_or(|s| date <= s.as_str())
                && category.is_none_or(|id| v["category_id"] == id)
                && priority.is_none_or(|p| v["priority"] == p)
        })
        .collect::<Vec<_>>())
}
fn smoke(path: &str) -> Result<(), Error> {
    let mut db = Database::open(path)?;
    let s = db.snapshot()?;
    if s["tasks"].as_array().unwrap().is_empty() {
        db.mutate(Request{operation_id:"binary-smoke-create".into(),expected_revision:s["revision"].as_i64().unwrap(),action:serde_json::json!({"type":"create_task","title":"Persistent binary smoke task"})})?;
    }
    println!("{}", db.snapshot()?);
    Ok(())
}
fn main() {
    let args: Vec<String> = std::env::args().collect();
    if args.get(1).map(String::as_str) == Some("--database-smoke") {
        if let Some(path) = args.get(2) {
            if let Err(e) = smoke(path) {
                eprintln!("{}: {}", e.code, e.message);
                std::process::exit(1);
            }
            return;
        }
        eprintln!("--database-smoke requires an isolated database path");
        std::process::exit(2);
    }
    tauri::Builder::default()
        .on_page_load(|window, _| {
            #[cfg(debug_assertions)]
            if std::env::var_os("ACTIONINATOR_NATIVE_PROBE").is_some() {
                if let Err(error) = window.eval(include_str!("../../docker/native_workflow.js")) {
                    eprintln!("Native acceptance probe injection failed: {error}");
                }
            }
            let _ = window;
        })
        .setup(|app| {
            use tauri::Manager;
            // Keep the existing application data location for upgrade compatibility.
            let path = directories::ProjectDirs::from("dev", "calendar", "todo")
                .ok_or("Could not determine application data directory")?
                .data_dir()
                .join("calendar_todo.db");
            let db = Database::open(path).map_err(|e| format!("{}: {}", e.code, e.message))?;
            app.manage(Store(Mutex::new(db)));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_task_workspace,
            mutate_task_workspace,
            get_categories,
            get_events_in_range,
            create_event,
            update_event,
            delete_event,
            search_all,
            search_notes,
            search_events,
            search_tasks
        ])
        .run(tauri::generate_context!())
        .expect("Failed to start calendar application");
}
