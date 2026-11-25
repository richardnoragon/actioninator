import React from "react";
import {
  act,
  render,
  screen,
  within,
  waitFor,
  fireEvent,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import TaskWorkspace from "./TaskWorkspace";
import { PreferencesProvider } from "../../interface/Preferences";
import { defaults, SETTINGS_KEY } from "../../interface/settings";
import { workspaceService, Workspace } from "../../services/workspaceService";
jest.mock("../../services/workspaceService", () => ({
  ...jest.requireActual("../../services/workspaceService"),
  workspaceService: { load: jest.fn(), mutate: jest.fn() },
}));
const load = workspaceService.load as jest.Mock,
  mutate = workspaceService.mutate as jest.Mock;
function fixture(): Workspace {
  const statuses = ["PENDING", "IN_PROGRESS", "COMPLETED"] as const;
  return {
    revision: 1,
    tasks: [
      {
        id: 1,
        title: "Shared task",
        description: "Details",
        due_date: null,
        priority: 3,
      },
    ],
    boards: [
      {
        id: 1,
        project_id: null,
        name: null,
        manual_status: null,
        total: 1,
        done: 0,
      },
      {
        id: 2,
        project_id: 1,
        name: "Alpha",
        manual_status: "Review",
        total: 1,
        done: 1,
      },
      {
        id: 3,
        project_id: 2,
        name: "Beta",
        manual_status: "Active",
        total: 0,
        done: 0,
      },
    ],
    columns: [1, 2, 3].flatMap((b) =>
      statuses.map((s, i) => ({
        id: b * 10 + i,
        board_id: b,
        name: s,
        status: s,
        column_order: i,
      })),
    ),
    defaults: [1, 2, 3].flatMap((b) =>
      statuses.map((s, i) => ({
        board_id: b,
        status: s,
        column_id: b * 10 + i,
      })),
    ),
    contexts: [
      {
        task_id: 1,
        board_id: 1,
        column_id: 10,
        status: "PENDING",
        completed_at: null,
        status_order: 0,
        project_order: 0,
      },
      {
        task_id: 1,
        board_id: 2,
        column_id: 22,
        status: "COMPLETED",
        completed_at: "2026-11-10T10:00:00Z",
        status_order: 0,
        project_order: 0,
      },
    ],
    migration_report: "{}",
  };
}
beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  Object.defineProperty(globalThis.crypto, "randomUUID", {
    configurable: true,
    value: () => "operation-1",
  });
  load.mockResolvedValue(fixture());
});
it("changes status only in the card project", async () => {
  const user = userEvent.setup();
  mutate.mockResolvedValue(fixture());
  render(<TaskWorkspace />);
  const card = await screen.findByRole("article", {
    name: "Shared task, Alpha",
  });
  expect(
    screen.queryByRole("article", { name: "Shared task, Unassigned" }),
  ).not.toBeInTheDocument();
  await user.click(
    within(card).getByRole("checkbox", {
      name: "Complete Shared task in Alpha",
    }),
  );
  expect(mutate).toHaveBeenCalledWith(
    expect.objectContaining({
      expected_revision: 1,
      action: { type: "status", task_id: 1, board_id: 2, status: "PENDING" },
    }),
  );
});
it("confirms custom column and membership creation together", async () => {
  const user = userEvent.setup();
  mutate.mockResolvedValue(fixture());
  render(<TaskWorkspace />);
  const card = await screen.findByRole("article", {
    name: "Shared task, Alpha",
  });
  await user.click(
    within(card).getByRole("button", { name: "Add to project" }),
  );
  const dialog = screen.getByRole("dialog");
  await user.selectOptions(
    within(dialog).getByLabelText("Initial status"),
    "new",
  );
  await user.type(within(dialog).getByLabelText("Column name"), "QA");
  await user.selectOptions(
    within(dialog).getByLabelText("Maps to"),
    "IN_PROGRESS",
  );
  expect(mutate).not.toHaveBeenCalled();
  await user.click(
    within(dialog).getByRole("button", { name: "Add membership" }),
  );
  expect(mutate).toHaveBeenCalledWith(
    expect.objectContaining({
      action: {
        type: "add_membership",
        task_id: 1,
        source_board_id: 2,
        board_id: 3,
        choice: "new",
        name: "QA",
        status: "IN_PROGRESS",
      },
    }),
  );
});
it("cancel writes nothing and restores focus", async () => {
  const user = userEvent.setup();
  render(<TaskWorkspace />);
  const card = await screen.findByRole("article", {
    name: "Shared task, Alpha",
  });
  const button = within(card).getByRole("button", { name: "Add to project" });
  await user.click(button);
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(mutate).not.toHaveBeenCalled();
  expect(button).toHaveFocus();
});
it("retains input after failure and retries the same operation", async () => {
  const user = userEvent.setup();
  mutate
    .mockRejectedValueOnce({ code: "PERSISTENCE", message: "Disk full" })
    .mockResolvedValue(fixture());
  render(<TaskWorkspace />);
  await screen.findByRole("article", { name: "Shared task, Alpha" });
  await user.click(screen.getByRole("button", { name: "Create project" }));
  const dialog = screen.getByRole("dialog");
  await user.type(within(dialog).getByLabelText("Project name"), "New project");
  await user.click(within(dialog).getByRole("button", { name: "Save" }));
  await screen.findAllByText("Disk full");
  expect(within(dialog).getByLabelText("Project name")).toHaveValue(
    "New project",
  );
  await user.click(within(dialog).getByRole("button", { name: "Save" }));
  expect(mutate.mock.calls[0][0]).toEqual(mutate.mock.calls[1][0]);
});
it("project selection never writes task data", async () => {
  const user = userEvent.setup();
  render(<TaskWorkspace />);
  await screen.findByRole("article", { name: "Shared task, Alpha" });
  await user.click(screen.getByRole("checkbox", { name: "Alpha" }));
  expect(
    screen.queryByRole("region", { name: "Alpha board" }),
  ).not.toBeInTheDocument();
  expect(mutate).not.toHaveBeenCalled();
});
it("virtualizes 1000 tasks and scrolls to later rows", async () => {
  const data = fixture();
  data.tasks = Array.from({ length: 1000 }, (_, i) => ({
    ...data.tasks[0],
    id: i + 1,
    title: `Task ${i + 1}`,
  }));
  data.contexts = data.tasks.map((t, i) => ({
    ...data.contexts[0],
    task_id: t.id,
    status_order: i,
    project_order: i,
  }));
  load.mockResolvedValue(data);
  const user = userEvent.setup();
  render(<TaskWorkspace initialView="list" />);
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Create task" }),
    ).not.toBeDisabled(),
  );
  await user.selectOptions(screen.getByLabelText("View"), "list");
  expect(screen.getAllByRole("listitem").length).toBeLessThan(20);
  fireEvent.scroll(screen.getByRole("list", { name: "Task list" }), {
    target: { scrollTop: 156 * 500 },
  });
  expect(screen.getByRole("article", { name: "Task 501" })).toBeInTheDocument();
});
it("passes automated board accessibility checks", async () => {
  const { axe } = require("jest-axe");
  const { container } = render(<TaskWorkspace />);
  await screen.findByRole("article", { name: "Shared task, Alpha" });
  expect((await axe(container)).violations).toEqual([]);
});

it("does not let a delayed refresh overwrite a newer saved snapshot", async () => {
  const user = userEvent.setup();
  let finishRefresh: (value: Workspace) => void = () => {};
  load.mockResolvedValueOnce(fixture()).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finishRefresh = resolve;
      }),
  );
  const saved = fixture();
  saved.revision = 2;
  saved.tasks[0].title = "Saved task";
  mutate.mockResolvedValue(saved);
  render(<TaskWorkspace />);
  const card = await screen.findByRole("article", {
    name: "Shared task, Alpha",
  });
  await user.click(screen.getByRole("button", { name: "Refresh" }));
  await user.click(
    within(card).getByRole("checkbox", {
      name: "Complete Shared task in Alpha",
    }),
  );
  await screen.findByRole("article", { name: "Saved task, Alpha" });
  await act(async () => finishRefresh(fixture()));
  expect(
    screen.getByRole("article", { name: "Saved task, Alpha" }),
  ).toBeInTheDocument();
});


it('renders saved table columns and persists header sorting without changing task data', async () => {
  const data = fixture();
  data.tasks.push({ ...data.tasks[0], id: 2, title: 'Another task', priority: 1 });
  data.contexts.push({ ...data.contexts[0], task_id: 2 });
  load.mockResolvedValue(data);
  localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...defaults, listLayout: 'table', columns: ['priority', 'title'], sortBy: 'title' }));
  render(<PreferencesProvider><TaskWorkspace initialView="list" /></PreferencesProvider>);
  const table = await screen.findByRole('table');
  const headers = within(table).getAllByRole('columnheader');
  expect(headers.map(h => h.textContent)).toEqual(['Priority', 'Title ↑']);
  expect(within(table).getAllByRole('row')[1]).toHaveTextContent('Another task');
  await userEvent.click(within(headers[0]).getByRole('button'));
  expect(headers[0]).toHaveAttribute('aria-sort', 'ascending');
  await userEvent.click(within(headers[0]).getByRole('button'));
  expect(within(table).getAllByRole('row')[1]).toHaveTextContent('Shared task');
  expect(JSON.parse(localStorage.getItem(SETTINGS_KEY)!)).toMatchObject({ sortBy: 'priority', sortDirection: 'desc' });
  expect(mutate).not.toHaveBeenCalled();
});
