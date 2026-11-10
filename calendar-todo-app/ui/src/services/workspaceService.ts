import { timedInvoke } from "./observability";
export type Status = "PENDING" | "IN_PROGRESS" | "COMPLETED";
export const statusLabels: Record<Status, string> = {
  PENDING: "To Do",
  IN_PROGRESS: "In Progress",
  COMPLETED: "Done",
};
export interface SharedTask {
  id: number;
  title: string;
  description: string | null;
  due_date: string | null;
  priority: number;
}
export interface Board {
  id: number;
  project_id: number | null;
  name: string | null;
  manual_status: string | null;
  total: number;
  done: number;
}
export interface Column {
  id: number;
  board_id: number;
  name: string;
  status: Status;
  column_order: number;
}
export interface Context {
  task_id: number;
  board_id: number;
  column_id: number;
  status: Status;
  completed_at: string | null;
  status_order: number;
  project_order: number;
}
export interface Workspace {
  revision: number;
  tasks: SharedTask[];
  boards: Board[];
  columns: Column[];
  contexts: Context[];
  defaults: { board_id: number; status: Status; column_id: number }[];
  migration_report: string;
}
export type Action = { type: string; [key: string]: unknown };
export interface MutationRequest {
  operation_id: string;
  expected_revision: number;
  action: Action;
}
export const workspaceService = {
  load: () =>
    timedInvoke<Workspace>("get_task_workspace", undefined, {
      includeTraceContext: true,
      uiAction: "task-workspace-load",
    }),
  mutate: (request: MutationRequest) =>
    timedInvoke<Workspace>(
      "mutate_task_workspace",
      { request },
      { includeTraceContext: true, uiAction: request.action.type },
    ),
};
export function errorMessage(e: unknown): string {
  if (e && typeof e === "object" && "message" in e)
    return String((e as { message: unknown }).message);
  return String(e);
}
