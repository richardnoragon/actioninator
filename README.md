# Actioninator

Actioninator is a local desktop calendar and task/project application built with
Rust, SQLite, Tauri and React. The current delivery focuses on reliable task work:
a task can belong to several projects and have an independent status in each one.

## Current capabilities

- Status and project boards, multiple project selection and custom mapped columns.
- Shared task details with independent project status, completion time and ordering.
- Confirmed copy/select/create membership, safe column/project deletion and retry recovery.
- Manual project status alongside calculated completion progress.
- Task list, monthly task calendar, keyboard movement and offline persistence.
- Calendar CRUD and shared search entry points on the real database connection.

Historical service modules for notes, recurrence, reminders, import/export and time
tracking remain in the repository. Their presence does not establish current desktop
integration or release certification. See [ROADMAP](ROADMAP.md) and [TESTING](TESTING.md).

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
