-- Named-zone settings are separate from legacy/shared recurrence rules.
CREATE TABLE calendar_rule_settings (
 rule_id INTEGER PRIMARY KEY REFERENCES recurring_rules(id) ON DELETE CASCADE,
 settings_json TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_events_recurring_master ON events(recurring_rule_id) WHERE recurring_rule_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_events_regular_start ON events(julianday(start_time)) WHERE recurring_rule_id IS NULL;
