# Task/Kanban implementation and acceptance record

Date: 2026-11-10. Scope: TK-00–05 implementation and TK-06 automated acceptance.
Independent tester sign-off remains open. See the [user guide](../user/task_projects.md)
for the delivered task/project workflows. No release or remote publication was performed.

## Delivered behavior

- Real Rust/SQLite task persistence replaces the packaged task mocks. The portable
  `calendar-todo-app/core` crate is shared with the Tauri binary and has no GUI dependency.
- Embedded migrations run once with checksums, a version ledger, transactional legacy
  adoption, a verified SQLite backup and checksum, preserved legacy fields, and a report
  in `migration_reports`. Invalid/partial schemas are rejected without replacing data.
- Status and project board modes share task identities. Each project membership has
  independent status, completion timestamp, column placement and ordering. Project moves
  add membership and retain the source; status moves affect only that project.
- A project list selects one or several project boards. Custom columns map to To Do,
  In Progress, or Done, with a default destination per status. Cards show project scope.
- Adding membership confirms copy source, select an existing column, or create a mapped
  column. Existing memberships are preserved; cancel writes nothing.
- Projects display manual status and calculated completion independently. Project
  deletion requires a destination when nonempty and preserves existing destination state.
  Default status columns require a valid replacement before deletion.
- Task edits, completion, removal, and deletion use one workspace state. List/calendar
  show each task once with separate project status badges. The list bounds rendered rows;
  the task calendar provides month navigation and date-specific creation.
- A late refresh cannot overwrite a newer saved snapshot.
- Loading/retry feedback, retained form values, pending controls, keyboard movement,
  dialog focus trapping/recovery and live announcements support failure recovery.
- Task FTS search has trigger synchronization and a literal LIKE fallback. Existing
  calendar CRUD/read and search entry points are registered against the real connection.
  Broad legacy recurrence/reminder feature integration is not certified by these checks.

## Recorded automated evidence

| Check | Recorded result | Scope |
| --- | --- | --- |
| `cargo test --manifest-path core/Cargo.toml --locked` | 14 passed | Independent statuses, additive membership, restart, backups, rollback, ordering/defaults, project deletion, completion times/progress, search, calendar overlap and dense snapshot |
| `cargo clippy --manifest-path core/Cargo.toml --all-targets -- -D warnings` | Passed | Portable core and its tests |
| Selected Jest suites | 36 passed | New TaskWorkspace (8), legacy TaskListView (27), Search debounce (1) |
| `npm --prefix ui run bundle:check` | Passed | TypeScript and production Vite build, existing bundle budgets |
| `npm run perf:regression` | 5/5 passed | Search debounce, current workspace/dense list, context query plan, shared task search, 1,000-task snapshot |
| Linux Docker desktop build | Passed | Native GTK/WebKit/Tauri compilation with embedded production UI |
| Actual binary restart probe | Passed | Two processes from a different working directory read identical persisted snapshots |
| Headless native WebView probe | Passed | Embedded UI successfully invoked `get_task_workspace` through real Tauri IPC |
| Native UI write probe | Passed | Embedded UI creates projects/task, adds a mapped membership, completes only one project, then verifies persisted independent states |
| Schema design probe | Passed | SQLite key/FK restrictions, additive data preservation, rollback and cascades |

The Docker build runs `docker/verify.sh`, which repeats the core/UI/build/budget/
performance checks plus the actual binary and headless WebView probes. The final native workflow run used verification base image
`sha256:f317d37b3140b1444e34de02fab4aeb5f63bf40515ea16103da7ec3583763f08`
with current UI, Tauri wrapper and verification sources mounted read-only. The script
rebuilt assets and the native executable before testing. Rebuilding the image from
this source incorporates those same files; no remote image was published.

Host checks used Node 22.22.1 and SQLite 3.46.1 for the Python design probe. Container
checks use Debian 12, Node 18.20.4 and Rust 1.99.1. The Docker base is pinned by digest
in the Dockerfile. Cargo and npm lockfiles are included. Performance durations remain
machine-specific diagnostics, not estimates of developer/tester effort.

## Implementation choices versus the original design

- One global workspace revision serializes writes for this local application. This
  deliberately trades independent-board write concurrency for simpler conflict recovery.
  Shared/task revision rows remain available for finer-grained handling later.
- Successful-operation receipts store a request fingerprint and small acknowledgement.
  Identical retries return the current workspace without reapplying writes; they do not
  store a full historical copy of every task after each mutation.
- Project selection is persisted in local UI storage, rather than the SQLite settings
  table. Unassigned remains visible and does not create a synthetic Personal project.
- Default columns are project-scoped. Multi-project status mode renders separate labeled
  boards, retaining independent custom column meanings and status destinations.
- Native headless verification disables the WebKit sandbox inside the disposable Docker
  test container. Normal desktop launches do not set this environment override.
- The native UI workflow probe is compiled only in debug builds and activated by
  `ACTIONINATOR_NATIVE_PROBE`. The verifier uses a disposable `XDG_DATA_HOME`; the
  probe creates synthetic projects/tasks and verifies them after the WebView exits.
- Old service/test files remain for features outside this delivery; the old malformed
  in-memory schema is not used by the new task core. Its tests use the production migrations.

## Developer/tester handoff

From `calendar-todo-app`:

```sh
docker build -f docker/Dockerfile -t actioninator-task-verification .
docker run --rm actioninator-task-verification bash docker/verify.sh
```

For local core/UI iteration:

```sh
cargo test --manifest-path core/Cargo.toml --locked
cd ui
npm ci
npm test -- --runInBand --coverage=false --runTestsByPath src/components/tasks/TaskWorkspace.test.tsx src/components/tasks/TaskListView.test.tsx src/components/search/Search.perf.test.tsx
npm run bundle:check
```

For a native desktop review with the required Tauri 1 GTK/WebKit 4.0 development
libraries installed, build the UI, then run:

```sh
cargo run --manifest-path src-tauri/Cargo.toml --features custom-protocol
```

Use a disposable data home (`XDG_DATA_HOME`) for tester scenarios. The existing default
user data location is preserved; no user database was opened during this implementation.
Migration backups sit next to the migrated file. To recover, close the application,
retain the current file, and restore the verified backup with its matching prior app
version. A restore loses post-backup edits; no automatic destructive down-migration exists.

## Remaining independent acceptance

Record tester identity, Linux distribution, desktop/display environment, assistive
technology, image ID, fixture and exact results. These are not established by headless
startup, jsdom interactions or automated accessibility rules:

- [ ] Keyboard-only native create/edit, project addition, status movement/reordering,
  cancellation, conflict/retry and destructive-dialog focus recovery at 800×600.
- [ ] Native screen reader announcements and usability in both board modes, project
  picker, membership dialog, task list and calendar.
- [ ] Pointer drag placement and horizontal scrolling with long tasks/many columns.
- [ ] End-to-end packaged workflow: task Done in A/To Do in B, project manual status,
  progress changes, copy/select/create membership, restart, column/project deletion,
  conflicting destination membership, and final membership removal to Unassigned.
- [ ] Test an installation package on a clean supported Linux workstation, including
  launch, upgrade of a disposable legacy database, data preservation and uninstall.

No full legacy application test-suite or release certification is claimed. CI now runs
container verification for the task/project delivery on pull requests and master pushes.
