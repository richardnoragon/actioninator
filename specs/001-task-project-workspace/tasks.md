# Tasks: Task/project workspace

Input: [spec](spec.md), [plan](plan.md), [data model](data-model.md) and [contracts](contracts/README.md).
Checkboxes here track implementation/evidence, not another person's acceptance.

## Foundation

- [x] T001 Establish portable domain crate in `calendar-todo-app/core` and Tauri wiring.
- [x] T002 Implement embedded versioned migration, backup and legacy adoption in `core/src/lib.rs`.
- [x] T003 Add production project schema in `migrations/004_project_board_contexts.sql`.

## US1 — Independent status

- [x] T004 Add membership/default/column contracts and transactions in `core/src/lib.rs`.
- [x] T005 Present separate status/project boards in `ui/src/components/tasks/TaskWorkspace.tsx`.
- [x] T006 Check conflicting project statuses, progress and completion timestamps in `core/tests/workflows.rs`.

## US2 — Safe organization

- [x] T007 Add copy/select/create membership and transactional deletion with destination preservation.
- [x] T008 Add confirmation, defaults and keyboard movement controls to `TaskWorkspace.tsx`.
- [x] T009 Verify native project/task creation and independent statuses in `docker/native_workflow.js`.

## US3 — Recovery and consistency

- [x] T010 Unify list/monthly calendar snapshots, bounded list rows and retained form/error state.
- [x] T011 Add operation receipts, conflict handling and monotonic snapshot acceptance.
- [x] T012 Verify retry, cancellation, refresh race, restart and rollback in current core/UI suites.
- [x] T013 Integrate automated checks into `docker/verify.sh` and the workflow gate.

## Independent acceptance

- [ ] T014 Separate tester records native keyboard/screen-reader/pointer acceptance.
- [ ] T015 Select and validate current Linux installation packages on a clean workstation.
- [ ] T016 Owner reviews the exact release candidate and authorizes any publication.

Detailed evidence and remaining manual scenarios: [acceptance record](../../docs/planning/task_kanban_acceptance.md).
