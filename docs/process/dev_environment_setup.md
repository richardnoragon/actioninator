# Development environment setup

Updated: 2026-11-10. These instructions target the current portable task/project core
and Linux desktop. Historical `cargo test` commands at the application root are obsolete.

## Reproducible Docker route

From the repository root:

```sh
cd calendar-todo-app
docker build -f docker/Dockerfile -t actioninator-task-verification .
docker run --rm actioninator-task-verification bash docker/verify.sh
```

The pinned Dockerfile installs GTK/WebKit 4.0 and build dependencies, uses Cargo/npm
locks and verifies a disposable native application. No personal database is opened.

## Local core and frontend

Install Rust/Cargo, Node/npm and the native GTK 3/WebKitGTK 4.0 development libraries
required by this Tauri 1 application when building the desktop binary. The Dockerfile
records the concrete Debian package set; other distributions need equivalent packages.

From the repository root:

```sh
cd calendar-todo-app
cargo test --manifest-path core/Cargo.toml --locked
cd ui
npm ci
npm test -- --runInBand --coverage=false --runTestsByPath src/components/tasks/TaskWorkspace.test.tsx
npm run bundle:check
```

For an interactive desktop, build the UI first, then run from `calendar-todo-app`:

```sh
cargo run --manifest-path src-tauri/Cargo.toml --features custom-protocol
```

For disposable native testing set `XDG_DATA_HOME` to a tester-owned temporary directory
before launch. The default data location is preserved for ordinary application use.
Vite alone (`npm run dev` in `ui`) is a browser development server and has no persistence
backend. A current installation package is still a separate release deliverable.

## Instrumentation and regression

Workspace commands emit correlated `tauri_command_timing`; the UI uses the existing
fetch timing helper. `RCTD_OBSERVABILITY_LEVEL=warn` or `error` suppresses workspace timing;
`info` or `debug` includes it. UI timing/trace overrides remain in `observability.ts`.
No task content is logged by these timing events.

Run `npm run perf:regression` from `calendar-todo-app` for current scenarios and reports.
Use `core/tests/workflows.rs` for production migration/query-plan/search checks; old
sibling `src/tests` modules are not automatically part of the new core crate. The
startup-budget script's sample does not constitute a fresh hardware startup measurement.

See [TESTING](../../TESTING.md), [architecture](../../ARCHITECTURE.md) and the
[acceptance record](../planning/task_kanban_acceptance.md) for exact scope and handoff.
