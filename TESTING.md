# Testing

Use disposable data for all destructive, migration and native probe scenarios.
Automated results and the separate tester's native acceptance are different evidence.

## Reproducible Linux verification

From the repository root:

```sh
cd calendar-todo-app
docker build -f docker/Dockerfile -t actioninator-task-verification .
docker run --rm actioninator-task-verification bash docker/verify.sh
```

For a verification-only build without importing a runnable image into the local
Docker store, use `docker build --output type=cacheonly -f docker/Dockerfile .` from
`calendar-todo-app`. The CI gate uses that path; all RUN acceptance checks still execute.

The script checks the portable core, selected UI suites, production build/bundle
budgets, performance scenarios, the real binary across restart and the embedded
WebView's real task/project writes plus recurrence, note/search/import, participant, timer, reminder and local-feed IPC checks. Native probes use temporary databases. The debug-
only `ACTIONINATOR_NATIVE_PROBE` flag creates synthetic data; the verifier isolates it
under a disposable data home. The normal application does not enable that flag.

## Focused iteration

From `calendar-todo-app`:

```sh
cargo test --manifest-path core/Cargo.toml --locked
cargo clippy --manifest-path core/Cargo.toml --all-targets -- -D warnings
cd ui
npm ci
npm test -- --runInBand --coverage=false --runTestsByPath src/help/Assistance.test.tsx src/components/tasks/TaskWorkspace.test.tsx src/components/tasks/TaskListView.test.tsx src/components/search/Search.perf.test.tsx
npm run bundle:check
```

Run `npm run perf:regression` from `calendar-todo-app` for the five current performance
scenarios. It must return nonzero if a scenario fails or exceeds its configured
machine-execution budget. Those budgets do not measure human work time.

Production migration SQL is embedded into the portable core and used by tests.
A bare `cargo test` in `calendar-todo-app` is invalid: there is no root Cargo manifest.
Historical suites under `src/tests` are not automatically compiled into the new core.
Do not claim they passed merely because the portable suite passed.

## Acceptance strategy

Test shared task identity with different project statuses, additive membership,
copy/select/create/cancel, default destinations, order persistence, source/destination
collisions, last-membership removal and manual/project percentage independence.
Include load/write failures, retry identity, refresh races, legacy custom columns,
null completion timestamps, rollback, backup integrity and repeat startup.

Native human acceptance includes keyboard-only movement, dialog focus, screen-reader
announcements, pointer drag placement, dense/long content, clean installation, upgrade
and uninstall on the selected Linux workstation. Record tester identity and environment.
Follow [the handoff](docs/planning/task_kanban_acceptance.md) and [release process](RELEASE_PROCESS.md).

## Documentation checks

Check local links, template coverage and placeholder leakage with the repository
validator: `python3 scripts/docs/check_documents.py` from repository root. Reusable source templates intentionally
retain generic examples; active project documents must contain real project content.
Do not mark missing license/contact decisions or manual acceptance as complete.

## Integrated feature verification

Run the complete UI suite with `npm test -- --runInBand --coverage=false` from
`calendar-todo-app/ui`. Core coverage includes named-zone DST boundaries and per-series
policies, month-end fallback, rollback/restart, note links/imports, timer idempotence,
participant CSV and search indexing, alongside the original task/project workflow suite.

The native probe reaches its final marker only after the added real IPC checks pass.
`docker/feed-fixture.cjs` serves supported and unsupported ICS samples on loopback inside
the disposable test container; verification does not download personal calendar feeds.
Source copies and personal databases are not used as test fixtures.

Development packaging scripts are syntax/help checked separately. A packaged runtime image
or installer acceptance is not inferred from the native development verification.

The [integration validation record](docs/validation/integration-2026-11-13.json) records
the completed application source fingerprint, passing checks, preserved source snapshot
and remaining release limits.

## Shareable sample-data testing build

Run `bash calendar-todo-app/scripts/prealpha/package.sh` from the repository root.
The current version is `0.1.0-dev.2`. This builds and verifies the current source,
exports a runtime image to `runtime-image.tar.gz`, and includes the desktop launcher,
matching source archive, SHA256 checksums, manifest, and verification log under `releases/`.
Send the complete generated folder (or archive it) to the tester; generated images do not
belong in Git. The launcher requires a Linux x86_64 X11/XWayland desktop and Docker.

The Docker gate runs the interface-preference tests, all portable-core tests including
atomic/idempotent sample seeding, and a real native startup against an empty sample profile.
The normal native IPC workflow gate runs separately with its own disposable profile.
