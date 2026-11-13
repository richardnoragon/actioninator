type CalendarState<'a> = &'a std::sync::Mutex<crate::Database>;
use crate::reminder_store::Reminder;
pub fn create_reminder(reminder: Reminder, db: CalendarState<'_>) -> Result<i64, String> {
    db.lock()
        .map_err(|e| e.to_string())?
        .save_reminder(&reminder, true)
}
pub fn get_reminder(
    item_type: String,
    item_id: i64,
    db: CalendarState<'_>,
) -> Result<Option<Reminder>, String> {
    db.lock()
        .map_err(|e| e.to_string())?
        .get_reminder(&item_type, item_id)
}
pub fn update_reminder(reminder: Reminder, db: CalendarState<'_>) -> Result<(), String> {
    db.lock()
        .map_err(|e| e.to_string())?
        .save_reminder(&reminder, false)
        .map(|_| ())
}
pub fn delete_reminder(
    item_type: String,
    item_id: i64,
    db: CalendarState<'_>,
) -> Result<(), String> {
    db.lock()
        .map_err(|e| e.to_string())?
        .delete_reminder(&item_type, item_id)
}
pub fn dismiss_reminder(
    id: i64,
    trigger_time: String,
    db: CalendarState<'_>,
) -> Result<(), String> {
    db.lock()
        .map_err(|e| e.to_string())?
        .dismiss_reminder(id, &trigger_time)
}
pub fn get_pending_reminders(db: CalendarState<'_>) -> Result<Vec<Reminder>, String> {
    db.lock().map_err(|e| e.to_string())?.pending_reminders()
}
pub fn claim_due_reminders(
    now_utc: Option<String>,
    db: CalendarState<'_>,
) -> Result<Vec<Reminder>, String> {
    db.lock()
        .map_err(|e| e.to_string())?
        .claim_reminders(&now_utc.unwrap_or_else(|| chrono::Utc::now().to_rfc3339()))
}
pub fn rehydrate_pending_reminders(db: CalendarState<'_>) -> Result<Vec<Reminder>, String> {
    db.lock().map_err(|e| e.to_string())?.pending_reminders()
}
