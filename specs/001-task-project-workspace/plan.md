# Implementation plan: Task/project workspace

Date: 2026-11-10. This instantiated plan records the delivered approach, not a claim
that a Spec Kit command ran or that a new feature branch was created.
Specification: [spec.md](spec.md). Working branch: `master`.

## Summary

Use a GUI-independent Rust core with embedded SQLite migrations, explicit membership
contracts and one React workspace snapshot. Deliver project/status board modes,
transactional movement/lifecycle operations and repeatable native verification.

## Technical context

- Languages: Rust 2021 edition and TypeScript/React.
- Dependencies: locked Cargo/npm dependencies; Tauri 1, rusqlite 0.30, React 18, Vite 5.
- Storage: local SQLite; separate membership state and preserved legacy task records.
- Tests: core integration tests, Jest/user interactions, bundle/performance gates and native probes.
- Target: Linux desktop, with pinned Debian Docker verification environment.
- Type: desktop app with a portable domain library; no production server or plugin hub.
- Scope: shared tasks, multiple projects and independent membership status; a 1,000-task
  regression fixture verifies dense-list behavior, not unlimited board scalability.
- Constraints: local data integrity, atomic writes, honest acceptance and no human effort-time targets.

## Constitution check

The architecture follows [.specify principles](../../.specify/memory/constitution.md):
explicit context, recoverable persistence, one snapshot and evidence-based completion.
No exception is requested. Global revision serialization is a documented simplification.

## Concrete layout

```text
calendar-todo-app/core/src/             domain, migrations, calendar/search persistence
calendar-todo-app/core/tests/           executable migration/workflow checks
calendar-todo-app/migrations/           embedded baseline and project schema
calendar-todo-app/src-tauri/src/        registered command wrappers and native probes
calendar-todo-app/ui/src/components/tasks/ TaskWorkspace and interaction tests
calendar-todo-app/ui/src/services/      explicit invoke adapter and timing
calendar-todo-app/docker/               reproducible native verification
```

[Research](research.md), [data model](data-model.md), [contracts](contracts/README.md),
[quick start](quickstart.md) and [tasks](tasks.md) provide the remaining template outputs.
The [TK-00 design](../../docs/design/tk00_board_context_design.md) owns the detailed
migration protocol; the [acceptance record](../../docs/planning/task_kanban_acceptance.md)
records implementation choices and limits. Do not duplicate historical test claims.
