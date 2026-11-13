# Architecture

Updated: 2026-11-13. This describes the integrated desktop/task/calendar/library implementation.

## Application boundary

```mermaid
flowchart LR
  App[React application shell] --> UI[Task workspace state]
  UI --> Adapter[Typed Tauri invoke adapter]
  Adapter --> Commands[Rust command wrappers and mutex]
  Commands --> Core[Portable task/project core]
  Core --> DB[(Local SQLite database)]
  Core --> Backup[Verified migration backup]
```

The React shell lazy-loads Tasks, Calendar, Search and Library. `TaskWorkspace` owns one
workspace snapshot; view switching does not create separate task copies. The adapter
sends explicit domain actions rather than ambiguous full-task status updates.
Tauri owns the process-local database mutex. `calendar-todo-app/core` contains domain
operations, embedded migrations and persistence without a GUI dependency.

## Data relationships

`tasks` owns shared details. `projects` owns a manual status label. Each project has
one board; another internal standalone board preserves tasks outside projects.
`task_contexts(task_id, board_id)` is the unique membership with its own mapped status,
completion timestamp, status-column placement and separate project/status orders.
`board_status_defaults` provides a valid destination for each of three base statuses.
Composite foreign keys prevent cross-project column/status references.

Projects are distinct from categories. No synthetic project is inferred from a
legacy column name. A task's completion in one project never changes another project.
Project progress is calculated from that project's membership statuses, not its
manual label. See the [detailed design](docs/design/tk00_board_context_design.md) and
[production schema](calendar-todo-app/migrations/004_project_board_contexts.sql).

## Shared services, adapters and events

UI operations use `workspaceService`, with timing/trace propagation through
`observability`. Command wrappers expose workspace load/mutation and calendar/search
entry points. A committed mutation returns a fresh snapshot and increments the global
workspace revision. Conflicts trigger refresh; late reads cannot overwrite newer saves.
There is no distributed event bus. Structured command timing and React state updates
provide local observability and communication.

Transactions combine membership, optional column creation, reordering and deletion.
Receipts prevent duplicate writes after uncertain responses. Migration checksums,
legacy adoption, backup verification and integrity checks protect upgrades.

## Modules and extensibility

`calendar-todo-app/src` contains historical service implementations; the packaged
binary does not automatically load every module there. Integrating a legacy feature
requires a core contract, registered command, UI adapter and executable acceptance test.
There is no production plugin API, cloud service, account system or multi-user hub.
Future plugins or synchronization must preserve explicit project context, stable IDs,
revision/conflict handling and transaction boundaries; do not infer support from templates.

Implementation choices and test limits are recorded in the
[acceptance report](docs/planning/task_kanban_acceptance.md).

## Calendar and Library integration

`core::Database` remains the sole connection owner. No source `TaskStore` or competing
kanban backend is instantiated. Added domain modules operate on that same connection;
Tauri commands share its existing mutex. Notes and timers attach to shared task IDs,
while project status and completion remain in `task_contexts`.

Migrations 1–4 retain their original checksums. Additive migrations 5–9 record series
policies, note titles/indexes, reminder inbox triggers, the content search index and feed
ownership. Every migration has a checked ledger checksum. Named-zone recurrence uses
Chrono/Chrono-TZ and local calendar dates rather than fixed 24-hour stepping. Gap/fold
and duration choices are stored per series; missing monthly dates use month-end. Event/rule
writes and occurrence changes are transactional. Calendar reads expand occurrences and
exceptions under one read snapshot.

The original shared-task search remains authoritative for tasks and project-aware filters.
The added content index supports notes/events; task rows in that index do not define project
completion. UI search bounds apply after task filters. The overall Library completion
summary is deliberately absent pending a product decision.

See the [integration decisions](docs/planning/calendar-integration-decisions.json) and
[source review](docs/planning/remaining-feature-integration-review.json).
