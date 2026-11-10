# Task/Kanban UX sprint backlog

Prepared: 2026-11-10. Status: TK-00–05 implementation delivered; automated checks recorded; independent acceptance open.
Local planning IDs below are not GitHub issue numbers. This document creates no remote issues.

## Delivery status

Implementation and automated verification are recorded in the
[acceptance report](task_kanban_acceptance.md). TK-00–05 code is present. TK-06 has
automated evidence; independent native desktop/accessibility/package acceptance remains
open. The estimates-free developer/tester workflow is unchanged. The requirements below
remain the acceptance contract, not a claim that every manual check has passed.

## Goal and proposed scope

Make everyday task changes reliable across Kanban, list, and calendar views, with
persistent ordering, visible tasks, and recoverable errors. Prioritize correctness
before adding board customization.

## Confirmed decisions and working model

- Priority: reliable ordering, task visibility, error recovery, and keyboard access.
- The board can switch between tracking task status and tracking projects.
- In status mode, moving a task updates its status using To Do (`PENDING`), In Progress
  (`IN_PROGRESS`), or Done (`COMPLETED`) semantics. Display names must not drive logic.
- Checkbox/form status changes move that project membership into a matching status
  column, retaining a matching current column or using the configured default.
- Tasks may belong to multiple projects; project mode displays each membership using
  the same task identity rather than duplicating task records.
- Project-mode moves preserve status; status-mode moves preserve project memberships.
- Status mode allows multiple custom columns per status, with a default destination
  for each of To Do, In Progress, and Done.
- Each membership has an independent task status and completion timestamp. A task
  can be Done in one project and To Do in another.
- Each project shows a manually assigned project status alongside its calculated
  completion percentage. Manual status is independent of task completion and is not
  automatically overwritten when that percentage changes.
- When adding a task to another project, let the user copy its source status, select
  an existing destination column, or create a custom column mapped to To Do,
  In Progress, or Done. The underlying three status values remain fixed.
- Dragging from Project A to Project B adds membership in B and retains A and all
  other memberships. Existing memberships and their statuses remain unchanged.
- Deleting a nonempty column requires moving its tasks to another column first.
- Staffing: one developer and one separate tester, both using Linux computers and
  Docker containers. Work is sequenced by dependencies and acceptance, with no time
  estimates, fixed duration, or velocity target.
- Linux is the working and acceptance environment for this backlog. Container checks
  cover reproducible builds and automated tests; native Linux desktop checks cover
  Tauri/WebView interaction, keyboard focus, screen readers, and package behavior.
  This does not establish a new Windows/macOS release commitment.

## Resolved behavior and implementation defaults

- Status mode provides a project list from which the user chooses the projects to
  show. Planning interpretation: support one or more selected projects. Each card
  identifies its project and task; the same task may appear in different status
  columns for different projects. Changing the filter never writes task data.
- A card's checkbox/form edits only its own project's status, never every membership.
  Shared task fields still update all appearances. Status columns are configured per
  project, with one default for each of the three underlying statuses. When showing
  several projects, group their status boards with project labels so custom columns,
  defaults, and membership scope remain unambiguous.
- Membership addition offers copy source, select an existing destination column, or
  create a mapped destination column. Copy uses the destination default for the source
  status; selection uses that column's mapping. Cancel changes nothing. Existing
  memberships are never reinitialized by a repeated add or drag.
- Project deletion into an existing destination membership preserves the destination's
  status, timestamp, and placement. Otherwise transfer source status/timestamp using
  the destination's default column. Other memberships remain unchanged.
- Project progress is completed memberships / total memberships in that project.
  A shared task counts once in each project, using that project's task status. Empty
  projects show “No tasks” and 0%. Manual project status is displayed separately and
  never overwritten by the calculated percentage.

Supporting implementation defaults, kept distinct from explicit user choices:

- Manual project status is an editable text label, initially “Not started”. It does
  not change membership status. Reject blank labels and retain input on save failure.
- Unassigned is a project-mode grouping for tasks with no projects. Preserve legacy
  task status/timestamps for these tasks; do not introduce a synthetic Personal project.
  Its task cards can edit that retained status, clearly identified as Unassigned.
- Adding an Unassigned task to a project offers the same copy/select/create flow.
  Removing its final membership makes it visible in Unassigned and retains its legacy
  standalone status. No automatic task-wide status rollup is inferred from projects.
- A newly added membership initialized as Done gets its own completion timestamp at
  confirmation; existing completion history in source projects is unchanged.
- Migration must preserve legacy statuses, timestamps, categories, and custom columns
  without silently turning old column names into projects or completion states. The
  implementation design must specify preservation/mapping and migration rollback tests.

No further product clarification blocks implementation design. Defaults above can be
reviewed without changing the confirmed multi-project and independent-status model.

## TK-00 design artifact

The [schema, migration, and board-context design](../design/tk00_board_context_design.md)
records the concrete data model, migration/recovery protocol, command boundaries,
UI contexts, and developer/tester handoff. Its companion SQL is a validated additive
proposal. The production implementation now uses migration 004 in the application core.
Design and implementation are recorded; independent acceptance remains open.

## Source findings

- `ui/src/components/tasks/KanbanBoard.tsx`: drag end writes only the moved task's
  `kanban_order`; peers are not reindexed. Only tasks matching existing columns render.
  Column-load/add/delete failures are logged to the console.
- `src/services/task_service.rs`: `reorder_task` also updates only one row and infers
  status from the column name. Reconcile this command with the UI move path.
- `src/services/kanban_service.rs`: column creation returns `execute`'s affected-row
  count as its ID; it should return the inserted row ID. Column deletion is a direct delete.
- `migrations/001_initial_schema.sql`: column references use `ON DELETE SET NULL`.
  The board has no visible destination for those unassigned tasks.
- `ui/src/components/tasks/TaskListView.tsx`: tasks are fetched into view-local state,
  while update/delete callbacks refresh App state. Mounted list data can remain stale.
- `ui/src/App.tsx`: mutation failures are caught and logged, so callers can receive
  a resolved promise even when saving failed.
- `ui/src/components/tasks/TaskCard.tsx`: completion writes through a service and then
  the parent update callback. Consolidate this into one authoritative mutation path.

## Ordered implementation backlog

| ID | Priority | Deliverable | Depends on |
| --- | --- | --- | --- |
| TK-00 | P0 | Status/project board modes and data model | None; document schema/migration design first |
| TK-01 | P0 | Consistent task state and mutation results | TK-00 for mode-specific acceptance |
| TK-02 | P0 | Atomic, persistent movement and ordering in both modes | TK-00, TK-01 |
| TK-03 | P0 | Visible unassigned tasks and safe project/column lifecycle | TK-00–02 |
| TK-04 | P1 | Accessible task movement and recoverable feedback | TK-01–03 |
| TK-05 | P1 | Quick task creation in a board column | TK-01, TK-03 |
| TK-06 | P1 | Workflow acceptance and regression evidence | Selected stories |

Core scope: TK-00–04 and TK-06. Dual board modes expand the earlier scope. TK-05 is an optional follow-on after core acceptance.
The developer implements each story with focused automated checks. The tester prepares
scenarios in parallel, independently verifies each handoff, and records defects and
retest evidence. TK-06 validates the integrated workflow; completion is based on
acceptance evidence, not elapsed time.

### TK-00 — Status/project board modes and data model

Acceptance criteria:

- An accessible mode selector switches between status and project grouping of the same
  tasks; each mode displays its meaning clearly. Switching modes does not mutate tasks.
- Model projects and task/project memberships as a many-to-many relationship with
  unique membership pairs; duplicate membership creation is idempotent. Tasks with
  no projects remain visible in an explicit Unassigned grouping.
- Store each membership's status, completion timestamp, status-column placement,
  and ordering independently. Shared title/description/due date remain on the task.
- Provide a manually editable project status alongside calculated completion percentage
  and membership-level task statuses. Store manual project status independently; changes
  to task completion must not overwrite it. Test empty and shared-task projects.
- Implement project-list selection and project-labeled status boards as described above.
  Card edits affect only that project membership; Unassigned edits use retained standalone
  status. Show manual project labels and calculated progress independently.
- Provide membership add/remove controls; project dragging adds a destination membership
  without removing the source. Duplicate membership creation preserves existing state.
- Persist status, project membership, and ordering at the appropriate scope so moving
  a task in one mode does not unexpectedly reorder or reassign it in the other mode.
- Manual status edits/checkbox completion immediately update the applicable status-mode
  placement; project-mode placement remains based on project memberships.
- Persist a valid default column per status; retain
  the current column when it already matches, otherwise use that default. Missing
  destinations must have an explicit recoverable outcome rather than hide a task.
- Migration preserves tasks, statuses, categories, and completion timestamps; legacy
  columns require an explicit mapping strategy, with no destructive name-based inference.
- Automated checks cover mode switching without writes, project/status independence,
  migration, duplicate-membership prevention, and default status placement.

### TK-01 — Consistent task state and mutation results

Acceptance criteria:

- Create, edit, complete/reopen, and delete update the currently mounted task view
  and remain consistent after switching Kanban/list/calendar and reloading.
- One authoritative mutation path handles completion for the explicit context;
  timestamps agree with that membership's status after completion/reopening, including
  form edits. Completing a task in A does not complete it in B or alter standalone status.
- A failed save/delete produces visible feedback and preserves the user's input;
  the caller can distinguish failure from success.
- In-flight controls prevent duplicate submissions. Refresh failures after a
  successful write are distinguished from write failures so retry cannot duplicate creation.
- Tests reproduce mounted-list staleness, mutation rejection, and completion/reopen behavior.

### TK-02 — Atomic, persistent task movement and ordering

Acceptance criteria:

- Moves within and between columns persist the exact displayed sequence after reload,
  with contiguous ordering in affected columns and deterministic tie handling.
- Source/destination validity is checked; updating a nonexistent task fails clearly.
- All affected task positions update in one database transaction; injected failure
  leaves the previous ordering intact.
- UI and backend use the same movement operation; pending moves prevent conflicting
  writes and failures restore or retain the last confirmed state.
- In status mode, cross-column moves apply the destination's status mapping in the same transaction
  as ordering. Entering Done sets `completed_at`; leaving Done clears it. Reordering
  within Done or between Done-mapped columns preserves the original completion
  timestamp in that context. Other project memberships are unaffected.
- Persist mapping independently of column names; include migration tests for existing
  default/custom columns under the documented migration strategy. Manual status changes
  update status-mode placement and use the same authoritative rules.
- Project-mode dragging adds destination membership and preserves all existing
  membership statuses, timestamps, and source ordering; initialize the new membership
  using the user-selected initialization choice. Status-mode moves preserve all memberships.
- Dropping into an existing membership does not reset its status or completion time.
  Persist project-column ordering per membership; failure rolls back the new membership
  and its order together.
- Adding a new membership opens a status choice: copy source, select an existing
  destination status, or create a new one using the confirmed status model. Do not
  silently commit on drop before the choice is confirmed. Cancel leaves no new
  membership; creating a status and membership succeeds or fails atomically.
- With multiple memberships, a task appears in each relevant project column using
  stable task/membership keys. Updating shared task fields updates all appearances;
  membership status changes update only the matching project appearance and progress.
- Tests cover first/middle/last positions, empty destinations, no-op moves, rollback,
  and restart persistence.

### TK-03 — Visible unassigned tasks and safe column lifecycle

Acceptance criteria:

- Tasks without projects appear in Unassigned. Missing legacy status-column references
  use a valid default or a visible recovery state; no task silently disappears.
- Column creation returns the actual persisted row ID; whitespace-only names are
  rejected, and errors preserve entered names.
- The nonempty-column deletion flow shows the affected count and destination status.
  Require another valid destination in the same mode and atomically move tasks before
  deletion, appending them in deterministic order. Status-mode moves apply destination
  status; project deletion transfers source status unless destination membership exists. Confirmation makes
  resulting changes clear; no valid destination means deletion is blocked.
- Deleting a default status column requires selecting another default for that status;
  the final column for a status cannot be deleted without a valid replacement.
- Project-column removal must distinguish membership relocation from deleting a project.
  Relocate affected memberships atomically as an explicit deletion operation, distinct
  from additive dragging. If the destination membership exists, keep one membership
  and preserve the destination status, timestamp, and placement; show this rule in confirmation.
  Otherwise transfer the source status/timestamp. Preserve all other memberships.
  Do not delete tasks as a side effect of deleting a project.
- Cancel makes no changes; a failed deletion/move loses no tasks. Empty project
  deletion works, including the final empty project with a useful empty state.
  Final status columns remain protected by the per-status default requirement.
- Tests cover multiple column creations, unassigned tasks, deletion rollback,
  invalid destinations, and the no-other-column case.

### TK-04 — Accessible movement and recoverable feedback

Acceptance criteria:

- A keyboard user can move a task to another column and change its position without
  relying on pointer dragging; actions have task-specific accessible names.
- Focus remains usable after moving/deleting tasks and after dialogs close.
- Movement/save results and errors are announced; loading, empty, and failed column
  loads are distinct, with a working retry action.
- Pending controls and failure messages are understandable without color alone.
- Record keyboard-only and screen reader acceptance on the selected target platform,
  alongside automated interaction tests. Verify at the app's default 800×600 size.

### TK-05 — Quick task creation in a column (optional follow-on)

Acceptance criteria:

- Each column offers a title-first creation action with Enter to save and Escape to
  cancel. Status mode identifies the project and mapped column; project mode identifies
  the destination project and offers status selection. Other fields retain existing defaults.
- A created task appends to that column and remains there after reload.
- Blank titles are rejected; failed saves retain the title and allow retry;
  pending submissions cannot create duplicates.
- Keyboard focus returns predictably after save/cancel and relevant tests cover failure.

### TK-06 — Integrated acceptance evidence

Acceptance criteria:

- Record create → move → reorder → edit → complete → reopen → delete across all task
  views and both board modes, including reload persistence, unassigned visibility,
  manual status synchronization, multiple project memberships, visible project status,
  default-column reassignment, manual project-status persistence, user-selected
  membership initialization/cancellation, and allowed column/project deletion.
- Verify a task Done in A and To Do in B survives edits/restarts unchanged; adding
  membership does not overwrite either state. Verify project progress independently
  and verify deletion preserves destination status when source and destination differ.
- Verify multi-project selection with a shared task in different status columns,
  source-status copying into destination defaults, new mapped-column creation, and
  cancellation. Check empty-project progress and manual project-status independence.
- The tester independently exercises write/load failure recovery and keyboard movement
  in the native Linux desktop app, including mapped status and completion timestamps.
- Record Linux distribution, desktop/display environment, container image and commands,
  and tool versions. Use a disposable database fixture; verify persistence after restart.
- Docker checks and native desktop acceptance have separate recorded outcomes; a
  passing headless/container suite does not substitute for desktop acceptance.
- Run focused frontend/backend suites, frontend production build, bundle budget gate,
  and existing performance regression suite; attach commands, environment, and results.
- Confirm dense-list virtualization remains bounded and long task cards/edit forms
  remain usable. Log discovered failures with reproduction steps before declaring done.
- Update checklist and roadmap with delivered scope and links to validation evidence.

## Sequencing and deferred work

Start with TK-00 schema/migration design and board contexts; then TK-01, TK-02, TK-03, TK-04, and integrated acceptance.
Take TK-05 after the core scope passes and the project owner selects it.

Deferred candidates: column rename/reorder, saved board filters, bulk task actions,
WIP limits, advanced mapping automation, visual redesign, and dense-board virtualization.
Release documentation, package acceptance, and memory profiling remain tracked in the
project checklist and are not implicitly completed by this sprint.
