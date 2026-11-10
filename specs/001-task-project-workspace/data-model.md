# Task/project data model

The [architecture overview](../../ARCHITECTURE.md) explains ownership. The
[production migration](../../calendar-todo-app/migrations/004_project_board_contexts.sql)
is the executable schema; [TK-00](../../docs/design/tk00_board_context_design.md) explains
migration/adoption, foreign keys, ordering, backup/recovery and invariants.

Task owns shared title/details/due date/priority. Project owns its manual label. One
board belongs to each project; an internal standalone board preserves unassigned state.
Unique task/board contexts represent memberships with independent status, completion,
column, status order and project order. Defaults reference a matching board/status column.

Exactly three valid defaults and complete contiguous sequences are transaction-level
service invariants. SQL enforces identity, foreign keys, mapping and nonnegative orders.
Nullable historical completion times are preserved, not invented. Legacy rows remain
for preservation, not live dual-write synchronization. Deleting a membership does not
delete the shared task; deleting a task everywhere is explicitly confirmed.
