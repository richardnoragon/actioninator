# Actioninator desktop application

This directory contains the current Rust/Tauri/SQLite and React application. Begin
with the [repository overview](../README.md), [user guide](../USER_GUIDE.md) and
[developer setup](../docs/process/dev_environment_setup.md).

## Production structure

- `core`: portable task/project/calendar/Library persistence, embedded migrations and domain transactions.
- `src-tauri`: real registered command wrappers, desktop startup and debug-only native probe.
- `ui`: shared workspace, status/project boards, calendar, Library and local user assistance.
- `migrations`: preserved baseline, project/context schema and additive integration migrations.
- `docker`: pinned Linux verification environment and real native UI workflow probes.
- `src`: historical services/tests that are not automatically compiled into the portable core.

## Verify

From this directory:

```sh
docker build -f docker/Dockerfile -t actioninator-task-verification .
docker run --rm actioninator-task-verification bash docker/verify.sh
```

For portable checks use `cargo test --manifest-path core/Cargo.toml --locked`.
For the UI use `cd ui`, `npm ci` and `npm run bundle:check`. See
[TESTING](../TESTING.md) for selected suites, help checks and evidence limits.

## Current command and timing contract

Task/project views use `get_task_workspace` and `mutate_task_workspace`; old mock reads
and ambiguous legacy full-task writes do not define current project status behavior.
Workspace commands emit `tauri_command_timing` with command, success, duration and UI
trace ID. UI timing emits `RCTD_UI_FETCH_START`/`RCTD_UI_FETCH_TIMING`; task content is
not included. `RCTD_OBSERVABILITY_LEVEL=warn` or `error` suppresses timing; `info` and
`debug` include it. Existing UI timing/trace global overrides remain supported.

## Scope, help and license

The current delivery includes independent project statuses, safe membership/lifecycle,
coherent views and the [local help framework](../help_outline.md). Root documentation
and the [acceptance record](../docs/planning/task_kanban_acceptance.md) distinguish
verified workflows from historical modules and open native/package acceptance.
Project code is [GPL-3.0-only](../LICENSE.md); third-party licenses remain unchanged.
