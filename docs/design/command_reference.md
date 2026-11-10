# Registered desktop command reference

Updated: 2026-11-10. Source of truth:
[the Tauri wrapper registration](../../calendar-todo-app/src-tauri/src/main.rs).
This covers the commands currently registered by the desktop binary, not every
historical function under `src/services`.

| Command | Input | Result and scope |
| --- | --- | --- |
| get_task_workspace | optional traceContext | Revision, tasks, boards/progress, columns, defaults, contexts and migration report. |
| mutate_task_workspace | request, optional traceContext | Atomic explicit domain action; returns current committed snapshot. |
| get_categories | none | Local categories ordered by name and ID. |
| get_events_in_range | start, end | Events whose valid time interval overlaps the requested range. |
| create_event | event | Persist event details and return actual event ID. |
| update_event | event including id | Update existing event; not-found and invalid intervals are errors. |
| delete_event | id | Delete the event through existing foreign-key relationships. |
| search_all | query | Shared task/event/note results; tasks use the current FTS/fallback path. |
| search_events | query, optional startDate, endDate, categoryId | Filtered event results. |
| search_tasks | query, optional dueDateStart, dueDateEnd, categoryId, status, priority | Shared task results; status matches an existing task context. |
| search_notes | query | Local note matches; no separate note management flow is implied. |

Tauri wrapper argument names use camelCase in invoke payloads. The nested workspace
request uses `operation_id`, `expected_revision` and `action`; the action identifies
explicit `task_id`, `board_id`, project/column IDs and choice-specific fields.
The [workspace contracts](../../specs/001-task-project-workspace/contracts/README.md)
and [typed adapter](../../calendar-todo-app/ui/src/services/workspaceService.ts)
provide action names and snapshot shapes.

Repeated identical operation IDs do not reapply writes; a changed payload with the
same ID conflicts. Stale revisions require refresh. Errors include VALIDATION,
NOT_FOUND, CONFLICT, BUSY, PERSISTENCE and UNSUPPORTED_SCHEMA. Trace fields diagnose
timing and do not authorize state changes or contain task content.

Historical reminder, recurrence, note mutation, import/export and time-tracking service
functions are not automatically registered commands. Integrate and test their real
runtime contracts before documenting them as available APIs.
