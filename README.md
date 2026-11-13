# Actioninator

Actioninator is a local desktop calendar and task/project application built with
Rust, SQLite, Tauri and React. A task can belong to several projects and have an
independent status in each one. Calendar and Library share the same local database.

## Current capabilities

- Status and project boards, multiple project selection and custom mapped columns.
- Shared task details with independent project status, completion time and ordering.
- Confirmed copy/select/create membership, safe column/project deletion and retry recovery.
- Manual project status alongside calculated completion progress.
- Task list, monthly task calendar, keyboard movement and offline persistence.
- Calendar navigation, retained-draft recovery, and transactional recurring series in named timezones.
- Per-series clock-change and duration choices, month-end fallback, and individual occurrence changes.
- Markdown notes linked to shared tasks/events, categories and repeatable JSON content transfer.
- Persistent in-app reminder inbox, task/event/manual timers and time reports.
- Participant management/CSV transfer and event links.
- Indexed note/event search alongside project-aware task search.
- Explicit-date/UTC holiday feeds with failed-sync preservation and visibility controls.

The overall completed-task Library summary is deferred pending a project-status decision.
Historical modules under `calendar-todo-app/src` are not automatically active. See
[ROADMAP](ROADMAP.md), [TESTING](TESTING.md) and the
[integration record](docs/planning/calendar-integration-decisions.json) for scope and evidence.

## Project identity

Actioninator is the calendar/task application in this checkout. Coreinator is the separate
Python/PyQt tools suite at [richardnoragon/coreinator](https://github.com/richardnoragon/coreinator).
Open `actioninator.code-workspace` for this project. Historical internal package names and
the existing SQLite location are retained for compatibility.

## Quick start on Linux with Docker

From the repository root:

```sh
cd calendar-todo-app
docker build -f docker/Dockerfile -t actioninator-task-verification .
docker run --rm actioninator-task-verification bash docker/verify.sh
```

For verification without keeping a runnable image, use the cache-only alternative in [TESTING](TESTING.md).

This compiles and checks the native desktop application in a disposable headless
container. It is a verification environment, not a published installation package.
For interactive desktop development, follow the [setup guide](docs/process/dev_environment_setup.md).
A browser-only Vite session cannot persist changes without the Tauri backend.

## Documentation

Start with the [user guide](USER_GUIDE.md), [architecture](ARCHITECTURE.md),
[testing instructions](TESTING.md), [contributor guide](CONTRIBUTING.md), or
[complete contents](TOC.md). The [template implementation audit](docs/process/template_document_audit.md)
explains how the supplied generic documents were adapted.

## Screenshots and delivery status

Native startup, IPC and real UI writes have automated evidence in the
[acceptance record](docs/planning/task_kanban_acceptance.md). Human-reviewed screenshots,
native screen-reader acceptance and clean installation-package acceptance remain
release tasks; the repository does not substitute mockups for verified screenshots.

No version 1.0 release is certified. Package version metadata differs and must be
aligned for a release candidate. Read [CHANGELOG](CHANGELOG.md) and
[RELEASE_PROCESS](RELEASE_PROCESS.md) before publishing.

## License and participation

See [LICENSE](LICENSE.md) for the confirmed licensing status and
[CODE_OF_CONDUCT](CODE_OF_CONDUCT.md) for participation expectations.
Repository: [richardnoragon/actioninator](https://github.com/richardnoragon/actioninator).
