# Database schema reference

Updated: 2026-11-10. SQL and the portable runner are authoritative. The application
uses a local SQLite file with foreign keys enabled; this is not a server schema.

## Preserved baseline

[Migration 001](../../calendar-todo-app/migrations/001_initial_schema.sql) defines the
complete original columns, defaults, checks, foreign keys and timestamps:

| Tables | Purpose and principal relationships |
| --- | --- |
| categories | Shared classification for events and tasks; separate from projects. |
| participants, event_participants | Contacts and event/contact membership. |
| recurring_rules | Recurrence definitions referenced by events/tasks. |
| events, event_exceptions | Event intervals and per-occurrence changes. |
| tasks | Stable task identity/shared details plus preserved legacy standalone fields. |
| kanban_columns | Preserved historical board definitions; names do not infer projects or statuses. |
| notes, event_notes, task_notes | Shared note content and links to events/tasks. |
| reminders, reminder_delivery_log | Reminder definitions and persisted delivery claims. |
| time_tracking | Historical event/task/category/manual tracking records. |
| holiday_feeds | Historical subscribed calendar feed metadata. |
| settings | Local key/value application preferences. |

Source-table presence alone does not certify a registered desktop feature. The
[command reference](command_reference.md) describes current runtime availability.

## Current project and context schema

[Migration 004](../../calendar-todo-app/migrations/004_project_board_contexts.sql)
adds projects, task_boards, status_columns, board_status_defaults, task_contexts,
task_revisions and board_mutation_receipts. One project owns one board; one internal
standalone board preserves tasks outside projects. `(task_id, board_id)` is unique.

Composite column/board/status foreign keys prevent cross-project mappings. Status
and project order are separate nonnegative values, normalized in transactions.
Exactly three defaults and a standalone context per task are service-level invariants.
Project deletion relocates memberships before restricted foreign-key targets are
removed; task deletion cascades contexts. Full ownership and transition rules are in
[TK-00](tk00_board_context_design.md).

## Runner-owned metadata and indexes

The [portable runner](../../calendar-todo-app/core/src/lib.rs) owns schema_migrations
(version/checksum/mode), board_migration_map (legacy column/status to current column),
and migration_reports (backup path/checksum, row counts and preserved anomalies).
Migration 002's duplicate seeds are explicitly superseded during adoption.
[Migration 003](../../calendar-todo-app/migrations/003_query_optimization_indexes.sql)
adds baseline query indexes. Migration 004 adds context ordering indexes.

An optional task_search_index FTS5 table and task triggers index shared task text.
The search path falls back to literal LIKE when FTS5 is unavailable. Existing historical
search structures are preserved; no project-specific status is inferred into task text.

Supported legacy adoption creates no projects automatically, preserves baseline rows,
records completion-time anomalies and verifies integrity before commit. A new startup
must not replay seeds. Unknown schemas/checksum mismatches are rejected. Backups and
restore limits are described in [USER_GUIDE](../../USER_GUIDE.md).
