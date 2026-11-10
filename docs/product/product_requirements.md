# Actioninator product requirements

Updated: 2026-11-10. This is the current delivery baseline. The
[legacy combined PRD](archive/product_requirements_legacy.md) retains earlier scope,
assumptions and feature proposals; its unfilled decisions are historical rather than
proof of shipped capabilities.

## Goal and users

Provide a local desktop workspace for a single user to manage shared tasks across
projects with reliable, independent progress, useful calendar/search views and
recoverable changes. The project is developed and tested by separate people using
Linux and Docker, with no human effort-time targets.

## Delivered task/project requirements

Tasks share title/details, due date and priority. A task may belong to several projects;
each membership has independent status, completion timestamp, column and ordering.
Users switch status/project board modes and choose projects from a list. Custom
columns map to To Do, In Progress or Done with a default per base status.

Project dragging adds membership and confirms copy/select/create status initialization.
Existing destination membership is preserved. Manual project status stays separate
from calculated completion. Removing membership retains the task; deleting a nonempty
project requires relocation and preserves existing destination state.

Changes are transactional and idempotent, errors preserve input, stale reads do not
replace newer saved state, and supported upgrades have verified backups and version
checks. List/calendar views retain shared identity and project-specific status badges.

## Assistance requirements

First-use orientation is skippable/replayable. The app provides tours of actual controls,
context/error help, actionable empty states, local searchable articles, guided real
forms, a read-only sample, keyboard reference, symptom-oriented troubleshooting,
release notes and reporting instructions. No guidance silently saves user data or sends
external messages. See [the implemented framework](../../help_outline.md).

## Quality and release requirements

Focused core/UI tests, production build/budgets, performance checks and native restart/
write probes support automation. Separate native keyboard/screen-reader/pointer and
installation-package acceptance remain release gates. Follow [TESTING](../../TESTING.md),
[the acceptance record](../planning/task_kanban_acceptance.md) and
[release process](../../RELEASE_PROCESS.md). GPL-3.0-only is the selected project license.

## Outside current certification

Historical note, recurrence, reminder, time tracking and import/export modules need a
runtime integration audit before broad desktop claims. Cloud/multi-user synchronization,
mobile delivery, plugins and shared Inator services remain future considerations.
