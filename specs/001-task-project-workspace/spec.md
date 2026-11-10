# Feature specification: Task/project workspace

Created: 2026-11-10. Status: implemented, with independent native acceptance open.
Working branch at documentation reconciliation: `master`; this document creates no branch.
Input: the project owner's clarified task/Kanban decisions in the current delivery.

## User scenarios and testing

### US1 — Track independent status across projects (P1)

A user shares a task between projects while keeping progress independent. This is the
core value and can be tested with one task, two projects and a process restart.

1. Given a task belongs to A and B, when it is completed in A, then B's status and
   completion timestamp remain unchanged.
2. Given several mapped columns for a status, when a checkbox changes that status,
   then the matching current column or configured default is used in that project.
3. Given a manual project label, when tasks complete, then the percentage changes but
   the manual label remains unchanged.

### US2 — Add and reorganize membership without losing work (P1)

A user adds a task to another project, explicitly chooses initial status and safely
reorganizes/deletes columns. This can be tested independently of calendar features.

1. Given a task in A, when dragged to B, then A remains and copy/select/create is confirmed.
2. Given an existing B membership, when added again, then B's status/time/placement is preserved.
3. Given conflicting source/destination states, when deleting a project into the
   destination, then existing destination state wins and tasks are not deleted.
4. Given a final mapped status column, when deletion is attempted without a valid
   replacement default, then the whole operation is rejected.

### US3 — Recover and navigate consistently (P1)

A user edits, retries and switches views without stale data. This can be tested with
one task and injected load/write failures.

1. Given a failed save, when the dialog remains open, then input is retained and an
   identical retry cannot duplicate a committed write.
2. Given a delayed earlier read, when a newer save completes first, then the read
   cannot overwrite the saved snapshot.
3. Given no project memberships, when viewing tasks, then the task is visible in Unassigned.
4. Given the app restarts from a different working directory, then embedded migrations
   do not replay initial seeds and saved work remains.

## Requirements

- FR-001: Shared details and task identity remain unique across projects.
- FR-002: Membership status, completion timestamp and ordering are independent per project.
- FR-003: Status mode uses project-selected labeled boards; project mode groups memberships.
- FR-004: Custom columns map to PENDING, IN_PROGRESS or COMPLETED with one default per status.
- FR-005: Additive project dragging offers copy/select/create confirmation; cancel writes nothing.
- FR-006: Project deletion relocates nonempty memberships and preserves existing destination state.
- FR-007: All affected orders and membership/column writes commit atomically or roll back.
- FR-008: Preserve standalone state, shared categories/notes and legacy data during migration.
- FR-009: Provide visible loading/error/retry, keyboard movement and usable dialog focus.
- FR-010: Keep list/calendar identities coherent and dense-list rendering bounded.

## Entities

Task, Project, TaskBoard, StatusColumn, StatusDefault, TaskContext, migration ledger,
backup/report and mutation receipt. See [data model](data-model.md).

## Edge cases

Unknown legacy schemas, null completion times, mismatched legacy labels/statuses,
null/equal old order, duplicate membership, missing destinations, last membership removal,
last default column, empty projects, response loss and stale snapshots require explicit handling.

## Measurable outcomes

- SC-001: Native UI creates two projects and a task and persists differing project statuses.
- SC-002: Two process launches produce the same persisted snapshot without duplicate seeds.
- SC-003: A 1,000-task list renders a bounded window and can reveal later rows.
- SC-004: All current automated acceptance scenarios pass; separate tester records native
  keyboard/screen-reader/package acceptance before release sign-off.

## Assumptions

Local single-user desktop work; no cloud or collaboration service. Project selection
supports multiple projects as a documented implementation interpretation. Linux/Docker
is the working environment. Human effort is not measured by elapsed-time estimates.
