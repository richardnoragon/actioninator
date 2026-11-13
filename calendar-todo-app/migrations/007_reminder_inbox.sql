CREATE TABLE IF NOT EXISTS reminder_delivery_log (id INTEGER PRIMARY KEY AUTOINCREMENT,reminder_id INTEGER NOT NULL REFERENCES reminders(id) ON DELETE CASCADE,delivery_key TEXT NOT NULL UNIQUE,claimed_at TEXT NOT NULL DEFAULT (datetime('now')));
      CREATE INDEX IF NOT EXISTS idx_reminders_due_active ON reminders(julianday(trigger_time),id) WHERE is_dismissed=0;
      CREATE TRIGGER IF NOT EXISTS native_reminder_task_delete AFTER DELETE ON tasks BEGIN DELETE FROM reminders WHERE item_type='TASK' AND item_id=OLD.id; END;
      CREATE TRIGGER IF NOT EXISTS native_reminder_event_delete AFTER DELETE ON events BEGIN DELETE FROM reminders WHERE item_type='EVENT' AND item_id=OLD.id; END;
