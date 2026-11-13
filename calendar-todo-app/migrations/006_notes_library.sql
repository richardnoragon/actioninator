ALTER TABLE notes ADD COLUMN title TEXT NOT NULL DEFAULT '';
UPDATE notes SET title=substr(content,1,80);
CREATE INDEX IF NOT EXISTS idx_time_tracking_active ON time_tracking(id DESC) WHERE end_time IS NULL;
CREATE INDEX IF NOT EXISTS idx_time_tracking_start ON time_tracking(julianday(start_time) DESC,id DESC);
CREATE INDEX IF NOT EXISTS idx_notes_title ON notes(title);
CREATE INDEX IF NOT EXISTS idx_categories_name ON categories(name);
CREATE INDEX IF NOT EXISTS idx_notes_updated ON notes(updated_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS idx_task_notes_note ON task_notes(note_id);
CREATE INDEX IF NOT EXISTS idx_event_notes_note ON event_notes(note_id);
