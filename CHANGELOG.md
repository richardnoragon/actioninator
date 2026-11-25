# Changelog

Changes are recorded by delivery. An Unreleased entry is not a published release.

## Unreleased — current development

### Added

- Fictional first-launch sample library and a shareable 0.1.0-dev.2 Docker testing package with an isolated profile and native sample-startup verification.

- Tools → Interface preferences with Light/Dark/System themes, consistent dialog/menu typography, saved task-table columns and sorting, desktop window geometry, and validated settings import/export. English remains the supported interface language.

- Integrated named-zone recurrence with explicit per-series gap/fold/duration choices and month-end fallback.
- Calendar navigation, visible-range loading, retained drafts and stale-response/duplicate-write protection.
- Library notes/categories/content transfer, shared task/event links, reminders, timers and participants.
- Indexed note/event search retaining project-aware task status filtering.
- Limited holiday-feed sync with explicit unsupported-format errors and preserved events on failure.
- Cross-feature/native IPC regression coverage and guarded development-preview packaging with matching sources.

- Portable Rust task/project core, embedded versioned migrations and verified legacy backups.
- Many-to-many project memberships with independent status and completion timestamps.
- Status/project boards, custom status columns/defaults and project completion progress.
- Membership confirmation, safe deletion, keyboard movement and retained-input recovery.
- Shared task list/monthly calendar state and bounded dense-list rendering.
- Docker/core/UI/native workflow verification and a pull-request workflow gate.
- All supplied repository documents, populated planning artifacts and local help articles.
- Skippable/replayable onboarding, actual-control tours, context/search help, guided forms,
  troubleshooting, action search, an isolated sample and an opt-in tip.
- GPL-3.0-only first-party metadata and the full GPL text in About.

### Changed

- Packaged task commands use SQLite instead of the previous mock-task implementation.
- Project dragging adds membership; project status changes preserve other memberships.
- Regression runner targets the actual portable core and propagates scenario failures.

### Fixed

- Duplicate write risk after retry, stale mounted task state and late-refresh overwrite.
- Invalid order handling and unsafe project/default-column deletion paths.
- Legacy search debounce/form test inputs that did not simulate their intended actions.

## Earlier history

Performance/reminder changes are recorded in [the historical roadmap](docs/roadmap_summary.md)
and git history. No release date or version certification is inferred from those notes.
The npm application metadata says 1.0.0 while the Rust/Tauri package says 0.1.0;
[release preparation](RELEASE_PROCESS.md) must resolve that mismatch before tagging.
