ALTER TABLE holiday_feeds ADD COLUMN sync_token INTEGER NOT NULL DEFAULT 0;
CREATE TABLE holiday_feed_events(feed_id INTEGER NOT NULL REFERENCES holiday_feeds(id) ON DELETE CASCADE,event_uid TEXT NOT NULL,event_id INTEGER NOT NULL UNIQUE REFERENCES events(id) ON DELETE CASCADE,PRIMARY KEY(feed_id,event_uid));
CREATE TRIGGER native_feed_delete BEFORE DELETE ON holiday_feeds BEGIN DELETE FROM events WHERE id IN (SELECT event_id FROM holiday_feed_events WHERE feed_id=OLD.id); END;
