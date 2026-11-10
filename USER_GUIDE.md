# Actioninator user guide

Actioninator keeps task and project data on your computer. Start with
[Tasks and projects](docs/user/task_projects.md) for the complete delivered workflows.

## Installation and first use

A certified public installer is not recorded yet. Developers/testers can build the
Linux desktop app through [the setup guide](docs/process/dev_environment_setup.md).
The Docker verification command runs disposable headless tests; it is not an installer.

Open Tasks, create a project and create a task. Use Add to project to attach an existing
task to another project, choosing its initial status there. Switch between Status board,
Project board, Task list and Task calendar. The project picker controls what you see.

## Onboarding and in-app help

The first launch offers a skippable introduction, guided real forms and a read-only
example. Replay these from Help. Feature Tour highlights actual controls; Guided Tasks
opens ordinary project/task/membership forms and waits for your saved changes.

Use F1 for screen help after closing an active editing dialog, or Ctrl+Shift+P to find
an action. Search Help finds local articles by task/project keywords. Troubleshooting
suggests safe visibility, status, retry and recovery checks. The sample changes only
its own displayed state and never writes to your project database. Tips are opt-in.

## Managing content

Shared task details update every project appearance. A project's status card changes
only that project's membership. The project's own manual status label is separate from
its calculated completion percentage. Remove from project preserves the task; Delete
everywhere deletes it after confirmation. See the detailed task/project guide before
deleting columns or projects with tasks.

Search locates shared tasks, events and notes through the connected backend. Calendar
has registered event read/write commands. Advanced historical modules are not all
certified in the current desktop runtime.

## Import and export

The repository includes historical import/export implementations, but the task/project
workspace has no certified import/export flow in this delivery. Do not promise CSV,
ICS or database conversion based on source-file presence. Until a validated flow is
available, retain verified database backups rather than editing SQLite tables manually.

## Backup and recovery

The active database is `calendar_todo.db` in the application's user data directory.
On Linux this follows `XDG_DATA_HOME` (normally the user's `.local/share`) and the
existing `dev/calendar/todo` project-directory configuration. Migration reports record
the exact backup path; verified pre-project upgrade backups sit next to the database.
Automatic upgrade backup is not a scheduled ongoing backup service.

For an ordinary manual file backup, fully close the application first and preserve
the database plus any associated SQLite sidecar files. Keep backups in a private
location. For upgrade recovery retain the current files, restore the verified backup
with the matching earlier application version, then reopen. Restoring an older backup
loses later edits. Do not restore into a running app or share a private database in issues.

## Help and problem reports

Consult [FAQ](FAQ.md), [help framework and current availability](help_outline.md),
[release notes](CHANGELOG.md) and [security reporting](SECURITY.md). Include your platform,
steps and sanitized error text in ordinary defect reports. Native accessibility and
installation-package acceptance remain open release work.
