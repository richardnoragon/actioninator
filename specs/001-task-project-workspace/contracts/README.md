# Task/project command contracts

`get_task_workspace` returns revision, shared tasks, boards/progress, columns, defaults,
contexts and migration report. `mutate_task_workspace` receives a request with
`operation_id`, `expected_revision` and `action`. Both accept optional trace context.

An action identifies its exact task/board/project. Supported task-domain action names:

- create_project, project_status, create_column, set_default;
- create_task, edit_task, status, move_status;
- add_membership, remove_membership, reorder_project;
- delete_column, delete_project, delete_task.

The [core dispatcher](../../../calendar-todo-app/core/src/lib.rs) defines validated
fields and transaction behavior. The [typed UI adapter](../../../calendar-todo-app/ui/src/services/workspaceService.ts)
defines snapshots; [native wrappers](../../../calendar-todo-app/src-tauri/src/main.rs)
define command registration. This index does not authorize arbitrary SQL or legacy
full-task writes.

Example action: `{"type":"status","task_id":1,"board_id":2,"status":"COMPLETED"}`.
A successful identical retry returns current data without reapplying the write.
A stale revision conflicts; load/write failure remains distinguishable from success.
Domain error codes include VALIDATION, NOT_FOUND, CONFLICT, BUSY, PERSISTENCE and
UNSUPPORTED_SCHEMA. Generic old service names are not evidence of registered support.
