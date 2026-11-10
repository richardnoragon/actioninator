# Roadmap Summary

## Current Project Status

- Task/project implementation TK-00–05 is present: real persistent runtime, versioned
  migration, independent per-project status, status/project boards, recovery controls,
  accessible movement, list/calendar integration, and quick creation.
- Recorded automated checks: 14 portable-core tests, 36 selected UI tests, production
  build/bundle budgets, and all five performance scenarios pass.
- The Linux desktop binary compiles in Docker. Actual-binary restart and embedded
  WebView-to-Rust reads and real UI project/task/status writes pass; independent native accessibility/package
  acceptance remains open in the [acceptance record](planning/task_kanban_acceptance.md).
- Earlier Windows MSI/NSIS generation and date/time suite reports are historical
  evidence; this delivery does not renew Windows installer or full legacy-suite certification.

## Supplied project templates and local assistance

All 15 supplied templates have project-specific documents, with populated feature
planning and a project constitution. GPL-3.0-only and the owner-provided reporting
contact are reflected in policies/metadata. The runtime includes local onboarding,
search/context help, real-control tours, guided forms, sample, palette and troubleshooting.
See the [template audit](process/template_document_audit.md) for coverage and fresh evidence.

## Historical build/test implementation overview

- Refactored `App.tsx` to use default component imports, simplified view rendering, and removed nested ternaries flagged by linting.
- Created `tsconfig.datetime.json` plus updated `jest.datetime.config.js` to consume the dedicated config through modern `transform` options.
- Reorganised UI tests into `integration/suites` and `integration/support`, exporting typed globals (`getIntegrationTestGlobal`) while fixing the mock invoke handler to preserve falsy responses.
- Added `ui/tests/README.md` documenting the enterprise-aligned layout and execution workflow for front-end suites.
- Ensured Tauri build pipeline re-invokes UI build pre-step and verified resulting Windows installers.

## Strategic Development Priorities

### Roadmap Group A (Sprint Performance 1, Weeks 1-2)

1. Build bundle-size governance in CI: [Issue #3](https://github.com/richardnoragon/RCTD/issues/3)
2. Implement route-level code splitting and manual chunks: [Issue #4](https://github.com/richardnoragon/RCTD/issues/4)
3. Add lazy-loading boundaries for major feature modules: [Issue #5](https://github.com/richardnoragon/RCTD/issues/5)
4. Profile and optimize backend SQLite hot queries: [Issue #6](https://github.com/richardnoragon/RCTD/issues/6)
5. Add structured timing observability for Tauri + UI fetches: [Issue #2](https://github.com/richardnoragon/RCTD/issues/2)

### Roadmap Group B (Sprint Performance 2, Weeks 3-4)

1. Measure and optimize cold-start path for Tauri + UI bootstrap: [Issue #7](https://github.com/richardnoragon/RCTD/issues/7)
2. Virtualize dense list/calendar views for large datasets: [Issue #8](https://github.com/richardnoragon/RCTD/issues/8)
3. Add SQLite FTS-backed search indexing path: [Issue #9](https://github.com/richardnoragon/RCTD/issues/9)
4. Add performance regression integration suite and reporting artifacts: [Issue #10](https://github.com/richardnoragon/RCTD/issues/10)

### Implementation Notes

- All created issues include suggested labels and milestone tags inside issue bodies for consistent triage.
- Group A is ordered to establish guardrails and immediate wins before deeper optimization work.
- Group B depends on Group A instrumentation and baseline measurements.
- Issue #3 implementation is now in place via `.github/workflows/bundle-budget-gate.yml` and the UI bundle checker script/config.
- Issue #4 implementation is now in place via route-level lazy loading in `ui/src/App.tsx` and manual chunking in `ui/vite.config.ts`.
- Issue #5 implementation is now in place via lazy boundary hardening and non-blocking shell rendering in `ui/src/App.tsx`.
- Issue #6 implementation is now in place via backend query rewrites in `src/services/event_service.rs`, `src/services/task_service.rs`, `src/services/search_service.rs`, index rollout in `migrations/003_query_optimization_indexes.sql` and `src/db/mod.rs`, and query-plan tests in `src/tests/query_optimization_tests.rs`.
- Issue #1 implementation is now in place via UTC-based reminder claim helpers, persisted delivery logging, and restart/idempotency regression tests in `src/services/reminder_service.rs`, `migrations/001_initial_schema.sql`, and `src/tests/reminder_tests.rs`.
- Issue #7 implementation is now in place via idle-phase task bootstrap deferral, startup timing instrumentation, and a startup budget check in `ui/src/App.tsx`, `ui/src/services/startupMetrics.ts`, `ui/scripts/check-startup-budget.mjs`, and `ui/startup-budget.json`.
- Issue #8 implementation is now in place via windowed task-list virtualization in `ui/src/components/tasks/TaskListView.tsx` and dense-list regression coverage in `ui/src/components/tasks/TaskListView.test.tsx`.
- Issue #9 implementation is now in place via an FTS5-backed `search_index` table with trigger-based synchronization in `src/db/mod.rs`, FTS-first search helpers with a `LIKE` fallback in `src/services/search_service.rs`, and a regression test in `src/tests/search_tests.rs`.
- Issue #10 implementation is now in place via the performance regression runner in `scripts/integration/performance/run_regression_suite.js`, the suite report in `tests/integration/reports/performance_regression_suite.md`, and the root `npm run perf:regression` entry point.
- Milestone links:
- Sprint 1 milestone: [Milestone 1](https://github.com/richardnoragon/RCTD/milestone/1)
- Sprint 2 milestone: [Milestone 2](https://github.com/richardnoragon/RCTD/milestone/2)

### Next Theme Queue

- After the performance track above, the next roadmap theme selected is Task/Kanban UX improvements.
- The [concrete sprint backlog](planning/task_kanban_sprint_backlog.md) proposes consistent task state, atomic ordering, visible unassigned tasks, safe column deletion, and accessible error recovery. Reliability is the confirmed priority, with switchable status/project board modes, synchronized manual status changes, and required task relocation before nonempty-column deletion. One developer and a separate tester work on Linux with Docker, without time estimates; multiple project memberships and custom status columns with defaults are confirmed. Independent per-project task status, project-level progress, and additive project dragging are confirmed. User-selected membership status (copy/select/create) and manual project status alongside calculated completion are confirmed. Project-list selection, project-scoped status edits, destination-state preservation on deletion, and mapped custom status creation are confirmed. The [TK-00 design](design/tk00_board_context_design.md) is recorded with schema constraint checks. TK-00–05 implementation is now present with automated [acceptance evidence](planning/task_kanban_acceptance.md). Independent native accessibility and package acceptance remain open.
- The [implementation checklist](process/project_checklist.md) was reconciled on 2026-11-10 to distinguish implemented work and historical build reports from outstanding release validation.
