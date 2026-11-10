# TK-00: task schema, migration, and board contexts

Date: 2026-11-10. Deliverable: implementation design, with an executable additive
[schema proposal](tk00_schema.sql). The SQL file is the design reference; production migration 004 is now implemented
in the portable application core. See the [implementation/acceptance record](../planning/task_kanban_acceptance.md)
for delivered behavior, verification, implementation choices and remaining acceptance.
No existing user database was opened during implementation. Product decisions follow the
[sprint backlog](../planning/task_kanban_sprint_backlog.md).

## Product contract

The board has Status and Projects modes. A task is a shared identity with title,
description, due date, priority, category, recurrence, notes, reminders, and tracking.
It can belong to several projects. Each membership has its own status, completion
time, status column, and ordering. Completing it in A does not complete it in B.

Status mode offers a project list. Design interpretation: users can select one or
several projects; selected projects render separate, labeled status boards. Each has
custom columns mapped to To Do (`PENDING`), In Progress (`IN_PROGRESS`), or Done
(`COMPLETED`) and one default column per underlying status. Identically named columns
in different projects have different IDs. Filters and mode changes never write tasks.
An empty project selection shows a prompt, not a fabricated combined status.

Projects mode renders one column per selected project, plus Unassigned. A shared task
appears once in every project to which it belongs. Cards show project identity and
that membership's status. Project headers show an editable manual status label and
calculated progress: completed memberships / total memberships, with counts for each
status. Zero tasks displays “No tasks” and 0%; percentages are rounded for display
only. A shared task counts once in each project using its independent status there.
Manual project status is never overwritten by calculated progress.

Dragging A → B adds membership in B while retaining A and every other membership.
The user confirms one of: copy source status into B's default column; select an
existing B column; create a named B column mapped to one of the three statuses.
Cancel leaves no new column or membership. Copy is a snapshot, not synchronization.
A task already in B is not reset or duplicated. Keyboard actions use the same flow.

A checkbox or status form edits only the card's project membership. Setting status
retains the current column if it already matches, otherwise selects that project's
default. Explicit column selection uses that column. Entering Done sets completion
time; leaving Done clears it; moving between Done columns preserves it. Checkbox
reopening uses To Do. Shared-field edits update every appearance.

Supporting design defaults (not separately requested product features): manual
project status is a nonblank text label initially “Not started”; column mappings are
immutable after creation in this delivery; new memberships initialized Done receive
confirmation time, not the source completion time. Project selection is a local UI
preference persisted in `settings`, never part of task membership. No WIP, cloud,
collaboration, or task-wide completion rollup is introduced.

## Current implementation prerequisites

These are source findings, not claims from a fresh application test run:

- `calendar-todo-app/src-tauri/src/main.rs` defines mock tasks and registers only
  `get_tasks` and `get_tasks_in_column`. Real database/services are under the sibling
  `calendar-todo-app/src` directory, outside the current binary module tree. There is
  no `calendar-todo-app/Cargo.toml` or library entry point at that location.
- `src/db/mod.rs::initialize` reads migration 001 relative to the process working
  directory on every open. Migration 001 uses unconditional CREATE statements.
  `run_migrations` simply calls initialize again; there is no version ledger.
- `get_test_schema` differs from production (`position` versus `column_order`, `TODO`
  versus `PENDING`, and differing recurrence fields), and embeds a CREATE TABLE in
  the middle of the tasks definition. It cannot establish production schema parity.
- Migration 002 inserts additional default columns without deduplication; migration
  003 indexes are also applied from Rust. Do not blindly replay these files on upgrade.
- Existing `Task` DTO and generic update replace shared and status/column fields
  together. UI order invokes `update_task_order`, while service code exposes
  `reorder_task`; command registration does not currently connect these paths.

Implementation must first establish one compilable core database/service crate and
wire it into the Tauri binary. Prefer a `calendar-todo-core` library at the application
root for database/domain operations; Tauri command wrappers remain in `src-tauri`.
Move Tauri State handling out of core services as they are ported. Do not claim that
schema tests alone establish packaged persistence. Production and tests must execute
identical embedded migration SQL; compile migrations into the binary rather than
relying on the launch directory. Recheck existing service/test compilation during this
wiring work and record defects, without broad unrelated rewrites.

## Schema and ownership

| Entity | Ownership and invariants |
| --- | --- |
| `tasks` | Existing shared record and stable task ID. Retain legacy status/column fields for preservation during transition; new project writes never update them. |
| `projects` | Name, manual status label, timestamps, revision. Separate from categories. Duplicate names allowed; UI disambiguates by identity. |
| `task_boards` | One board per project and exactly one internal standalone board (`project_id IS NULL`). The latter is not a synthetic user project. |
| `status_columns` | Belong to one board, mapped to one fixed status; ordered within their board. Mapping does not depend on name. |
| `board_status_defaults` | Exactly one valid default for each of three statuses per board at commit. Composite foreign key prevents mismatched status or cross-board defaults. |
| `task_contexts` | Unique `(task_id, board_id)`. Project-board row is membership; standalone-board row preserves independent standalone state. Composite foreign key enforces matching column/board/status. |
| `task_revisions` | Revision for shared-field optimistic concurrency; no project status is stored here. |
| `board_mutation_receipts` | Committed operation IDs and fingerprints/results prevent repeated creation after uncertain responses. |

Each task always retains a standalone context even when it has projects. Unassigned
shows only tasks with no project-board contexts; its cards edit standalone state.
Removing the last membership reveals that retained standalone state, never an inferred
rollup. Adding an Unassigned task offers copy/select/create using standalone status as
source. Membership removal does not delete the task. “Delete task everywhere” must be
an explicit separate confirmation and preserves existing task deletion semantics for
notes/reminders/tracking pending their existing lifecycle checks.

Two order fields are deliberate: `status_order` within `(board_id, column_id)` and
`project_order` within a project's task column. Status moves affect only the first;
project reordering affects only the second. Positions are contiguous from zero, with
task ID as a deterministic read tie-breaker. Do not enforce unique positions in SQL
because shifting positions inside a transaction temporarily collides; validate and
normalize affected sequences before commit.

SQL enforces keys, nonnegative positions, canonical status values, same-board column
references, and nonblank names. Services enforce exactly three defaults, exactly one
standalone context per task, complete contiguous sequences, valid lifecycle changes,
and status/completion transitions at transaction commit. Completion timestamps are
nullable even for completed legacy tasks: missing historical time must not be invented.
Migration reports anomalies; subsequent user transitions enforce the new rules.

No unique name constraint is needed: use stable IDs throughout. Task/project cascade
rules are intentionally different: deleting a task cascades its contexts; deleting
projects or columns is restricted until the explicit relocation operation runs.
Task search/FTS still indexes the shared task once; project filters join contexts.
Project status search and project-specific reminders/tracking are outside this scope.

## Migration and recovery protocol

Proposed next migration is `004_project_board_contexts`, applied by a new runner;
the design SQL is not copied into `migrations` until the implementation is ready.

1. Before writes, inspect `sqlite_master`, table columns, indexes, foreign keys,
   and existing migration metadata. Empty files follow fresh-install bootstrap;
   recognize the production 001 schema and known optional performance/reminder/FTS
   extensions structurally, not by file date or column names alone. Unsupported or
   partially formed schemas stop with a diagnostic and leave user data untouched.
   Test-only `TODO`/`CANCELLED` variants are not silently treated as production.
2. For an existing file, create a consistent backup through SQLite's backup API or
   an equivalent supported connection-level snapshot, including committed WAL data.
   Record path and checksum and verify it opens before migration. Never raw-copy a
   live `.db` while ignoring its WAL. An unwritable backup destination blocks upgrade.
3. Introduce `schema_migrations(version, name, checksum, applied_at)`. Adopt a verified
   legacy baseline transactionally; do not rerun historical 001/002 seed statements.
   Keep old SQL files unchanged. Fresh installs bootstrap the production schema once,
   skip redundant 002 seeding explicitly in the manifest, then apply required additive
   performance/reminder changes and 004. Ledger entries must distinguish adopted,
   applied, and intentionally superseded steps via manifest metadata. A matching
   recorded version/checksum skips it; checksum mismatch stops before writes.
4. With foreign keys enabled before the transaction, use `BEGIN IMMEDIATE`. Create
   the additive tables, standalone board and three default columns. Create no projects
   and no project memberships automatically. User intent cannot be inferred from old
   Kanban column names or categories.
5. For every legacy column, preserve its row unchanged. Build standalone presentation
   columns for each distinct `(legacy column ID, task status)` combination used by its
   tasks, retaining the original label; add a status suffix in the UI where necessary
   to distinguish variants. Empty legacy columns receive three mapped variants so
   their label is not discarded or assigned a guessed meaning. New default columns
   are independent. Persist a migration map from `(legacy column ID, status)` to new
   column ID in migration-owned metadata. No name-driven status inference is allowed.
6. Copy every task into exactly one standalone context with unchanged canonical status
   and completion timestamp. Retain `tasks` and `kanban_columns` verbatim, including
   old IDs/orders; map valid legacy references using the table above. Null references
   use the status default. Unknown/orphan references are reported and block adoption
   unless an explicit repair preserves the original reference in the report. Normalize
   new positions using old order with nulls last and task ID ties; old values remain.
7. Preserve timestamp anomalies verbatim and list them in a migration report. Unknown
   status values block migration rather than being relabeled. Do not change unrelated
   events, recurrence rules, reminders, delivery logs, notes, tracking, or categories.
   Ensure required known extensions exist without rebuilding legacy tables or reseeding.
8. Verify task counts/IDs and legacy field snapshots, context count = task count,
   project membership count = 0, mapping coverage, three valid defaults, ordering,
   `foreign_key_check`, and `integrity_check`. Record version, report and checksum in
   the same transaction; commit only after all checks pass. A failed step rolls back
   schema/data/ledger changes together. Save the human-readable report after commit
   with an explicit retry path if report export fails.
9. Close and reopen through the actual packaged entry point. Restart must not reapply
   schema or duplicate seeds. Interrupted pre-commit attempts are retried from the
   unchanged baseline; an already committed version is skipped. Run-time code must
   refuse writes when the database is newer than its supported version.

Recovery after a failed transaction uses rollback and the same old application
version. Recovery after a successful migration uses the verified pre-upgrade backup
and matching application version, with explicit notice that post-upgrade edits would
be lost. No destructive down-migration or automatic backup restoration occurs.
Retained legacy fields are preservation data, not a live downgrade channel. During
cutover old mutation commands reject ambiguous full-task writes; do not dual-write
project statuses into `tasks.status`. All reads/writes must move together in one release.

## Domain operations and consistency

Backend operations accept stable IDs, explicit context, `operationId`, and expected
revision(s). One transaction validates existence, checks expected board/shared task
revision, applies the change, normalizes affected order, increments revisions, and
stores the receipt/result. Retry of an identical operation returns the saved result;
reuse with a different payload fails. Check receipt before stale revision checks so
retries after a successful response loss still work. SQLite busy conflicts offer a
retry; stale revisions require refresh and user retry. Do not blindly replay choices
against a changed destination. Retain receipts for the local delivery; no unbounded
payload or sensitive task content is needed in fingerprints.

| Operation | Transaction boundary and result |
| --- | --- |
| Create project | Project + board + three mapped columns/defaults; return actual inserted IDs. |
| Patch shared task | Only shared fields, expected task revision. Context caches refresh all appearances. |
| Create task | Shared task, standalone context, and optional selected project membership atomically. |
| Set membership status / move status card | Explicit task and board, target status/column/order; update only that context and affected status sequences. |
| Add membership | Validate source/destination boards, confirmed copy/select/create choice; create optional column plus membership atomically. Existing membership is a preserved no-op. |
| Reorder project card | Only `project_order` of destination board rows, no status writes. |
| Remove membership | Delete one context, normalize its board orders; retain task/standalone state. |
| Delete nonempty status column | Require destination, relocate contexts/apply mapped status, replace default if needed, then delete column. Never leave a status without a default. |
| Delete project | Require destination for nonempty projects. Existing destination memberships retain status/time/placement; absent memberships inherit source status/time via destination default and append order. Remove source contexts/defaults/columns/board/project only after transfers succeed. |
| Delete task everywhere | Explicit confirmation, task revision and affected board revisions; remove contexts and refresh each affected project's progress. |

Deleting a project differs deliberately from additive dragging: it removes the source
membership while retaining others. Confirmation shows conflict count and destination
preservation rule. Source-only completion transfers preserve historical time; adding
new membership interactively uses the new-membership timestamp rule. Protect the
standalone board from deletion. Column mapping changes are deferred; rename does not
change status semantics. Manual status and shared fields use separate patch DTOs.

Responses return affected task/context snapshots, project progress, and revisions.
Errors are structured: `VALIDATION`, `NOT_FOUND`, `CONFLICT`, `BUSY`, `PERSISTENCE`,
`UNSUPPORTED_SCHEMA`; no caught failure resolves as success. Refresh failure after a
committed mutation is a separate UI state, not an invitation to duplicate the write.
Tauri wrappers register these operations against the real core, replacing mock reads.

## Frontend context and contracts

Use separate shared-task and membership DTOs; stop accepting an ambiguous `Task`
object that mixes global and project state. A status card key is `(taskId, boardId)`;
a Projects card has the same membership key. Unassigned uses its standalone board ID.
A board snapshot includes columns/defaults/revision, cards, project manual status and
computed progress. Initial selection can be all current projects; Unassigned is a
separate visible option. Persist selection by IDs and prune deleted IDs on load.

The single application data store owns task identities, contexts and boards. List
and calendar views show one task with project badges/statuses; an action asks which
project context if invoked outside a labeled membership. Editing shared due date is
one operation; completing a badge edits only its project. Filter results and visible
counts use membership identity where relevant and unique task identity in combined
list/calendar views. No composite status checkbox pretends conflicting memberships
have a single completion state.

Keep the shell interactive while loading. Distinguish loading/empty/error; preserve
forms, selected status, filters and scroll across failures. A pending operation disables
conflicting controls. Project-add dialog presents copy/select/create, labels source
and destination, returns focus on cancel, and announces success/failure. Project/status
scope must be present in accessible names and error messages. Keyboard move/reorder
calls the same domain commands as dragging.

## Implementation slices and acceptance handoff

| Slice | Developer output | Independent tester evidence |
| --- | --- | --- |
| TK00-A | Wire core crate and real Tauri database; identical embedded fresh/test schema | Actual binary writes a disposable task, restarts, reads it; no mock task substitution |
| TK00-B | Migration runner, backups, adoption manifest, reports | Fresh, legacy 001, optional 002 duplicates, reminder/FTS variants, second start, wrong working directory |
| TK00-C | Additive schema and backfill | Legacy field preservation, default FKs, no invented projects, anomalies, rollback at each migration phase |
| TK00-D | Explicit shared/context DTOs and atomic domain contracts | Done in A/To Do in B; receipt retry, stale revision, copy/select/create/cancel and existing membership no-op |
| TK00-E | Mode/project selector and store integration foundation | Multiple selected projects, independent cards, Unassigned, shared edits and project progress |

TK-00 design is complete when this document and schema proposal agree with the
clarified requirements. TK-00 implementation is now present; independent acceptance of slices A–E remains open;
full movement UI, deletion flows, accessibility and integrated regression acceptance
continue under TK-01–04/TK-06. Do not mark the delivery story done for a design alone.

Verification fixtures must include null/missing completion times, mismatched old
column labels/statuses, equal/null old order, custom/duplicate/empty column names,
shared tasks with conflicting project statuses, and destination-membership collisions.
Record commands, Linux distribution, image digest, SQLite/runtime versions, and results.
Use Docker for repeatable schema/core tests and native Linux for WebView interaction,
focus, screen reader checks and package restart. No elapsed-time target defines done.

## Design verification recorded

Run from repository root:

```sh
python3 docs/design/verify_tk00_schema.py
```

Result on 2026-11-10: PASS with SQLite 3.46.1. The probe loads the existing production
001 SQL in memory, preserves its task row while adding proposed tables, and checks
independent membership state, duplicate prevention, cross-board/status FK rejection,
default protection, negative-order rejection, transactional DDL/data rollback, task
cascade, foreign-key integrity, and database integrity. The runner-owned migration
ledger/report/mapping tables are specified by the migration protocol; they are not
included in the domain schema probe. Exactly-three-default and contiguous-order rules
are service invariants and require implementation tests.

This does not exercise a production upgrader, file backups, Rust compilation, actual
command registration, WebView, or native Linux packaging. Those are open acceptance
requirements in the slices above. Documentation link and whitespace checks also pass.
