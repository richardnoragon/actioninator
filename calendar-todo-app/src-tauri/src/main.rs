#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use calendar_todo_core::calendar_series::{Event as CalendarEvent, Exception, Rule};
use calendar_todo_core::content_commands::{Category, ImportSummary, Note, NoteLink};
use calendar_todo_core::feed_commands::HolidayFeed;
use calendar_todo_core::{
    activity_commands::TimeEntry, participant_commands::Participant, reminder_store::Reminder,
};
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
    locked(&state)?
        .series_occurrences(&start, &end)
        .and_then(|events| serde_json::to_value(events).map_err(|e| e.to_string()))
        .map_err(|message| Error {
            code: "CALENDAR".into(),
            message,
        })
}
#[tauri::command]
fn create_event(event: Value, state: tauri::State<'_, Store>) -> Result<i64, Error> {
    let event: CalendarEvent = serde_json::from_value(event).map_err(|e| Error {
        code: "VALIDATION".into(),
        message: e.to_string(),
    })?;
    locked(&state)?
        .series_save_event(&event, None)
        .map_err(|message| Error {
            code: "CALENDAR".into(),
            message,
        })
}
#[tauri::command]
fn update_event(event: Value, state: tauri::State<'_, Store>) -> Result<(), Error> {
    let event: CalendarEvent = serde_json::from_value(event).map_err(|e| Error {
        code: "VALIDATION".into(),
        message: e.to_string(),
    })?;
    locked(&state)?
        .series_save_event(&event, None)
        .map(|_| ())
        .map_err(|message| Error {
            code: "CALENDAR".into(),
            message,
        })
}
#[tauri::command]
fn delete_event(id: i64, state: tauri::State<'_, Store>) -> Result<(), Error> {
    locked(&state)?
        .series_delete_event(id)
        .map_err(|message| Error {
            code: "CALENDAR".into(),
            message,
        })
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
    let results = locked(&state)?
        .search_extended(
            &query,
            calendar_todo_core::search_store::SearchFilter {
                kind: Some("EVENT".into()),
                start: start_date,
                end: end_date,
                category: category_id,
                ..Default::default()
            },
        )
        .map_err(|message| Error {
            code: "SEARCH".into(),
            message,
        })?;
    serde_json::to_value(results).map_err(|e| Error {
        code: "SEARCH".into(),
        message: e.to_string(),
    })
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
            .take(200)
            .collect::<Vec<_>>()))
    } else {
        Ok(serde_json::json!(found
            .as_array()
            .unwrap()
            .iter()
            .take(200)
            .collect::<Vec<_>>()))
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

#[tauri::command]
fn save_calendar_event(
    event: CalendarEvent,
    rule: Option<Rule>,
    state: tauri::State<'_, Store>,
) -> Result<i64, String> {
    locked(&state)
        .map_err(|e| e.message)?
        .series_save_event(&event, rule.as_ref())
}
#[tauri::command]
fn get_recurring_rule(id: i64, state: tauri::State<'_, Store>) -> Result<Rule, String> {
    locked(&state).map_err(|e| e.message)?.series_rule(id)
}
#[tauri::command]
fn create_recurring_rule(rule: Rule, state: tauri::State<'_, Store>) -> Result<i64, String> {
    locked(&state)
        .map_err(|e| e.message)?
        .series_save_rule(&Rule { id: None, ..rule })
}
#[tauri::command]
fn update_recurring_rule(rule: Rule, state: tauri::State<'_, Store>) -> Result<i64, String> {
    locked(&state)
        .map_err(|e| e.message)?
        .series_save_rule(&rule)
}
#[tauri::command]
fn expand_recurring_events(
    event_id: i64,
    start_date: String,
    end_date: String,
    state: tauri::State<'_, Store>,
) -> Result<Vec<CalendarEvent>, String> {
    locked(&state)
        .map_err(|e| e.message)?
        .series_expand(event_id, &start_date, &end_date)
}
#[tauri::command]
fn create_event_exception(
    exception: Exception,
    state: tauri::State<'_, Store>,
) -> Result<i64, String> {
    locked(&state)
        .map_err(|e| e.message)?
        .series_save_exception(&Exception {
            id: None,
            ..exception
        })
}
#[tauri::command]
fn update_event_exception(
    exception: Exception,
    state: tauri::State<'_, Store>,
) -> Result<i64, String> {
    locked(&state)
        .map_err(|e| e.message)?
        .series_save_exception(&exception)
}
#[tauri::command]
fn get_event_exceptions(
    event_id: i64,
    state: tauri::State<'_, Store>,
) -> Result<Vec<Exception>, String> {
    locked(&state)
        .map_err(|e| e.message)?
        .series_exceptions(event_id)
}
#[tauri::command]
fn delete_event_exception(id: i64, state: tauri::State<'_, Store>) -> Result<(), String> {
    locked(&state)
        .map_err(|e| e.message)?
        .series_delete_exception(id)
}

#[tauri::command]
fn get_notes(state: tauri::State<'_, Store>) -> Result<Vec<Note>, String> {
    calendar_todo_core::content_commands::get_notes(&state.0)
}
#[tauri::command]
fn create_note(note: Note, state: tauri::State<'_, Store>) -> Result<i64, String> {
    calendar_todo_core::content_commands::create_note(note, &state.0)
}
#[tauri::command]
fn update_note(note: Note, state: tauri::State<'_, Store>) -> Result<(), String> {
    calendar_todo_core::content_commands::update_note(note, &state.0)
}
#[tauri::command]
fn delete_note(id: i64, state: tauri::State<'_, Store>) -> Result<(), String> {
    calendar_todo_core::content_commands::delete_note(id, &state.0)
}
#[tauri::command]
fn link_note(link: NoteLink, state: tauri::State<'_, Store>) -> Result<(), String> {
    calendar_todo_core::content_commands::link_note(link, &state.0)
}
#[tauri::command]
fn unlink_note(link: NoteLink, state: tauri::State<'_, Store>) -> Result<(), String> {
    calendar_todo_core::content_commands::unlink_note(link, &state.0)
}
#[tauri::command]
fn get_notes_for_entity(
    entity_type: String,
    entity_id: i64,
    state: tauri::State<'_, Store>,
) -> Result<Vec<Note>, String> {
    calendar_todo_core::content_commands::get_notes_for_entity(entity_type, entity_id, &state.0)
}
#[tauri::command]
fn create_category(category: Category, state: tauri::State<'_, Store>) -> Result<i64, String> {
    calendar_todo_core::content_commands::create_category(category, &state.0)
}
#[tauri::command]
fn update_category(category: Category, state: tauri::State<'_, Store>) -> Result<(), String> {
    calendar_todo_core::content_commands::update_category(category, &state.0)
}
#[tauri::command]
fn delete_category(id: i64, state: tauri::State<'_, Store>) -> Result<(), String> {
    calendar_todo_core::content_commands::delete_category(id, &state.0)
}
#[tauri::command]
fn export_categories(state: tauri::State<'_, Store>) -> Result<String, String> {
    calendar_todo_core::content_commands::export_categories(&state.0)
}
#[tauri::command]
fn import_categories(json_data: String, state: tauri::State<'_, Store>) -> Result<(), String> {
    calendar_todo_core::content_commands::import_categories(json_data, &state.0)
}
#[tauri::command]
fn export_content(state: tauri::State<'_, Store>) -> Result<String, String> {
    calendar_todo_core::content_commands::export_content(&state.0)
}
#[tauri::command]
fn import_content(
    json_data: String,
    state: tauri::State<'_, Store>,
) -> Result<ImportSummary, String> {
    calendar_todo_core::content_commands::import_content(json_data, &state.0)
}

#[tauri::command]
fn create_reminder(reminder: Reminder, state: tauri::State<'_, Store>) -> Result<i64, String> {
    calendar_todo_core::reminder_commands::create_reminder(reminder, &state.0)
}
#[tauri::command(rename_all = "snake_case")]
fn get_reminder(
    item_type: String,
    item_id: i64,
    state: tauri::State<'_, Store>,
) -> Result<Option<Reminder>, String> {
    calendar_todo_core::reminder_commands::get_reminder(item_type, item_id, &state.0)
}
#[tauri::command]
fn update_reminder(reminder: Reminder, state: tauri::State<'_, Store>) -> Result<(), String> {
    calendar_todo_core::reminder_commands::update_reminder(reminder, &state.0)
}
#[tauri::command(rename_all = "snake_case")]
fn delete_reminder(
    item_type: String,
    item_id: i64,
    state: tauri::State<'_, Store>,
) -> Result<(), String> {
    calendar_todo_core::reminder_commands::delete_reminder(item_type, item_id, &state.0)
}
#[tauri::command]
fn dismiss_reminder(
    id: i64,
    trigger_time: String,
    state: tauri::State<'_, Store>,
) -> Result<(), String> {
    calendar_todo_core::reminder_commands::dismiss_reminder(id, trigger_time, &state.0)
}
#[tauri::command]
fn get_pending_reminders(state: tauri::State<'_, Store>) -> Result<Vec<Reminder>, String> {
    calendar_todo_core::reminder_commands::get_pending_reminders(&state.0)
}
#[tauri::command]
fn claim_due_reminders(
    now_utc: Option<String>,
    state: tauri::State<'_, Store>,
) -> Result<Vec<Reminder>, String> {
    calendar_todo_core::reminder_commands::claim_due_reminders(now_utc, &state.0)
}
#[tauri::command]
fn rehydrate_pending_reminders(state: tauri::State<'_, Store>) -> Result<Vec<Reminder>, String> {
    calendar_todo_core::reminder_commands::rehydrate_pending_reminders(&state.0)
}
#[tauri::command]
fn start_timer(entry: TimeEntry, state: tauri::State<'_, Store>) -> Result<i64, String> {
    calendar_todo_core::activity_commands::start_timer(entry, &state.0)
}
#[tauri::command]
fn stop_timer(id: i64, end_time: String, state: tauri::State<'_, Store>) -> Result<(), String> {
    calendar_todo_core::activity_commands::stop_timer(id, end_time, &state.0)
}
#[tauri::command]
fn get_active_timer(state: tauri::State<'_, Store>) -> Result<Option<TimeEntry>, String> {
    calendar_todo_core::activity_commands::get_active_timer(&state.0)
}
#[tauri::command(rename_all = "snake_case")]
fn get_time_entries(
    item_type: Option<String>,
    item_id: Option<i64>,
    start_date: Option<String>,
    end_date: Option<String>,
    state: tauri::State<'_, Store>,
) -> Result<Vec<TimeEntry>, String> {
    calendar_todo_core::activity_commands::get_time_entries(
        item_type, item_id, start_date, end_date, &state.0,
    )
}
#[tauri::command]
fn get_participants(state: tauri::State<'_, Store>) -> Result<Vec<Participant>, String> {
    calendar_todo_core::participant_commands::get_participants(&state.0)
}
#[tauri::command]
fn get_event_participants(
    event_id: i64,
    state: tauri::State<'_, Store>,
) -> Result<Vec<Participant>, String> {
    calendar_todo_core::participant_commands::get_event_participants(event_id, &state.0)
}
#[tauri::command]
fn create_participant(
    participant: Participant,
    state: tauri::State<'_, Store>,
) -> Result<i64, String> {
    calendar_todo_core::participant_commands::create_participant(participant, &state.0)
}
#[tauri::command]
fn update_participant(
    participant: Participant,
    state: tauri::State<'_, Store>,
) -> Result<(), String> {
    calendar_todo_core::participant_commands::update_participant(participant, &state.0)
}
#[tauri::command]
fn delete_participant(id: i64, state: tauri::State<'_, Store>) -> Result<(), String> {
    calendar_todo_core::participant_commands::delete_participant(id, &state.0)
}
#[tauri::command]
fn add_participant_to_event(
    event_id: i64,
    participant_id: i64,
    state: tauri::State<'_, Store>,
) -> Result<(), String> {
    calendar_todo_core::participant_commands::add_participant_to_event(
        event_id,
        participant_id,
        &state.0,
    )
}
#[tauri::command]
fn remove_participant_from_event(
    event_id: i64,
    participant_id: i64,
    state: tauri::State<'_, Store>,
) -> Result<(), String> {
    calendar_todo_core::participant_commands::remove_participant_from_event(
        event_id,
        participant_id,
        &state.0,
    )
}
#[tauri::command]
fn export_participants_csv(state: tauri::State<'_, Store>) -> Result<String, String> {
    calendar_todo_core::participant_commands::export_participants_csv(&state.0)
}
#[tauri::command]
fn import_participants_csv(csv_data: String, state: tauri::State<'_, Store>) -> Result<(), String> {
    calendar_todo_core::participant_commands::import_participants_csv(csv_data, &state.0)
}
#[tauri::command]
fn rebuild_search_index(state: tauri::State<'_, Store>) -> Result<(), String> {
    locked(&state).map_err(|e| e.message)?.rebuild_search()
}

#[tauri::command]
fn get_holiday_feeds(state: tauri::State<'_, Store>) -> Result<Vec<HolidayFeed>, String> {
    calendar_todo_core::feed_commands::get_holiday_feeds(&state.0)
}
#[tauri::command]
fn create_holiday_feed(feed: HolidayFeed, state: tauri::State<'_, Store>) -> Result<i64, String> {
    calendar_todo_core::feed_commands::create_holiday_feed(feed, &state.0)
}
#[tauri::command]
fn update_holiday_feed(feed: HolidayFeed, state: tauri::State<'_, Store>) -> Result<(), String> {
    calendar_todo_core::feed_commands::update_holiday_feed(feed, &state.0)
}
#[tauri::command]
fn delete_holiday_feed(id: i64, state: tauri::State<'_, Store>) -> Result<(), String> {
    calendar_todo_core::feed_commands::delete_holiday_feed(id, &state.0)
}
#[tauri::command]
async fn sync_holiday_feed(id: i64, state: tauri::State<'_, Store>) -> Result<(), String> {
    calendar_todo_core::feed_commands::sync_holiday_feed(id, &state.0).await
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
        .plugin(tauri_plugin_shell::init())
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
            let mut db = Database::open(path).map_err(|e| format!("{}: {}", e.code, e.message))?;
            if std::env::var("ACTIONINATOR_SAMPLE_DATA").as_deref() == Ok("1") {
                db.seed_sample_data()
                    .map_err(|e| format!("{}: {}", e.code, e.message))?;
            }
            app.manage(Store(Mutex::new(db)));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            save_calendar_event,
            get_recurring_rule,
            create_recurring_rule,
            update_recurring_rule,
            expand_recurring_events,
            create_event_exception,
            update_event_exception,
            get_event_exceptions,
            delete_event_exception,
            get_notes,
            create_note,
            update_note,
            delete_note,
            link_note,
            unlink_note,
            get_notes_for_entity,
            create_category,
            update_category,
            delete_category,
            export_categories,
            import_categories,
            export_content,
            import_content,
            create_reminder,
            get_reminder,
            update_reminder,
            delete_reminder,
            dismiss_reminder,
            get_pending_reminders,
            claim_due_reminders,
            rehydrate_pending_reminders,
            start_timer,
            stop_timer,
            get_active_timer,
            get_time_entries,
            get_participants,
            get_event_participants,
            create_participant,
            update_participant,
            delete_participant,
            add_participant_to_event,
            remove_participant_from_event,
            export_participants_csv,
            import_participants_csv,
            rebuild_search_index,
            get_holiday_feeds,
            create_holiday_feed,
            update_holiday_feed,
            delete_holiday_feed,
            sync_holiday_feed,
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
