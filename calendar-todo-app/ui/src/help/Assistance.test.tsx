import React from "react";
import {
  render,
  screen,
  within,
  waitFor,
  fireEvent,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AssistanceProvider, searchHelp } from "./Assistance";
import TaskWorkspace from "../components/tasks/TaskWorkspace";
import { workspaceService, Workspace } from "../services/workspaceService";
jest.mock("../services/workspaceService", () => ({
  ...jest.requireActual("../services/workspaceService"),
  workspaceService: { load: jest.fn(), mutate: jest.fn() },
}));
const load = workspaceService.load as jest.Mock,
  mutate = workspaceService.mutate as jest.Mock;
function data(): Workspace {
  return {
    revision: 0,
    tasks: [],
    boards: [
      {
        id: 1,
        project_id: null,
        name: null,
        manual_status: null,
        total: 0,
        done: 0,
      },
    ],
    columns: [
      { id: 1, board_id: 1, name: "To Do", status: "PENDING", column_order: 0 },
      {
        id: 2,
        board_id: 1,
        name: "In Progress",
        status: "IN_PROGRESS",
        column_order: 1,
      },
      {
        id: 3,
        board_id: 1,
        name: "Done",
        status: "COMPLETED",
        column_order: 2,
      },
    ],
    defaults: [],
    contexts: [],
    migration_report: "{}",
  };
}
const renderApp = () =>
  render(
    <AssistanceProvider navigate={jest.fn()} currentView="tasks">
      <TaskWorkspace />
    </AssistanceProvider>,
  );
beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  load.mockResolvedValue(data());
  Object.defineProperty(globalThis.crypto, "randomUUID", {
    configurable: true,
    value: () => "help-operation",
  });
});
it("shows skippable onboarding and remembers completion without writing data", async () => {
  const user = userEvent.setup();
  const first = renderApp();
  expect(
    screen.getByRole("dialog", { name: "Welcome to Actioninator" }),
  ).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Skip introduction" }));
  expect(localStorage.getItem("actioninator-onboarding-v1")).toBe("complete");
  expect(mutate).not.toHaveBeenCalled();
  first.unmount();
  renderApp();
  expect(
    screen.queryByRole("dialog", { name: "Welcome to Actioninator" }),
  ).not.toBeInTheDocument();
});
it("keeps demo changes out of the real database", async () => {
  const user = userEvent.setup();
  renderApp();
  await user.click(
    screen.getByRole("button", { name: "Explore a read-only example" }),
  );
  await user.click(screen.getByRole("button", { name: "Complete in Alpha" }));
  expect(screen.getByText("Alpha: Done")).toBeInTheDocument();
  expect(screen.getByText("Beta: In Progress")).toBeInTheDocument();
  expect(mutate).not.toHaveBeenCalled();
});
it("searches local help by task/project synonyms and shows contextual topics", async () => {
  expect(searchHelp("add tasks").some((t) => t.id === "membership")).toBe(true);
  expect(searchHelp("copy status").some((t) => t.id === "membership")).toBe(
    true,
  );
  const user = userEvent.setup();
  localStorage.setItem("actioninator-onboarding-v1", "complete");
  renderApp();
  await user.click(screen.getByRole("button", { name: "Help for tasks" }));
  const box = screen.getByRole("dialog", { name: "Actioninator help" });
  expect(
    within(box).getByRole("heading", {
      name: "Shared tasks and independent project status",
    }),
  ).toBeInTheDocument();
  await user.type(
    within(box).getByLabelText("Search help"),
    "zzzz-no-such-topic",
  );
  expect(within(box).getByText(/No help matches/)).toBeInTheDocument();
});
it("opens the actual project form and waits for a confirmed save during guidance", async () => {
  const user = userEvent.setup();
  const saved = data();
  saved.revision = 1;
  saved.boards.push({
    id: 2,
    project_id: 1,
    name: "Guided project",
    manual_status: "Not started",
    total: 0,
    done: 0,
  });
  mutate.mockResolvedValue(saved);
  renderApp();
  await user.click(screen.getByRole("button", { name: "Next" }));
  await user.click(
    within(
      screen.getByRole("dialog", { name: "Welcome to Actioninator" }),
    ).getByRole("button", { name: "Guide me through a project" }),
  );
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Open the form" }),
    ).not.toBeDisabled(),
  );
  await user.click(screen.getByRole("button", { name: "Open the form" }));
  const dialog = await screen.findByRole("dialog", { name: "Create project" });
  expect(mutate).not.toHaveBeenCalled();
  await user.type(
    within(dialog).getByLabelText("Project name"),
    "Guided project",
  );
  await user.click(within(dialog).getByRole("button", { name: "Save" }));
  await screen.findByText(/Guided task completed/);
  expect(mutate).toHaveBeenCalledWith(
    expect.objectContaining({
      action: { type: "create_project", name: "Guided project" },
    }),
  );
});
it("highlights real controls in a replayable tour without changing task data", async () => {
  const user = userEvent.setup();
  localStorage.setItem("actioninator-onboarding-v1", "complete");
  renderApp();
  await screen.findByRole("button", { name: "Create task" });
  await user.click(screen.getByRole("button", { name: "Help" }));
  await user.click(screen.getByRole("button", { name: "Feature Tour" }));
  await waitFor(() =>
    expect(screen.getByLabelText("View")).toHaveClass("assistance-highlight"),
  );
  await user.click(screen.getByRole("button", { name: "Next tour step" }));
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Create project" })).toHaveClass(
      "assistance-highlight",
    ),
  );
  await user.click(screen.getByRole("button", { name: "Close tour" }));
  expect(
    screen.getByRole("button", { name: "Create project" }),
  ).not.toHaveClass("assistance-highlight");
  expect(mutate).not.toHaveBeenCalled();
});
it("supports F1, action search and guided troubleshooting", async () => {
  const user = userEvent.setup();
  localStorage.setItem("actioninator-onboarding-v1", "complete");
  renderApp();
  fireEvent.keyDown(window, { key: "F1" });
  await screen.findByRole("dialog", { name: "Actioninator help" });
  await user.click(screen.getByRole("button", { name: "Close help" }));
  fireEvent.keyDown(window, { key: "P", ctrlKey: true, shiftKey: true });
  const palette = screen.getByRole("dialog", { name: "Find an action" });
  await user.type(
    within(palette).getByLabelText("Action search"),
    "create project",
  );
  await user.click(
    within(palette).getByRole("button", { name: "Create project" }),
  );
  await screen.findByRole("dialog", { name: "Create project" });
  await user.click(screen.getByRole("button", { name: "Cancel" }));
  await user.click(screen.getByRole("button", { name: "Help" }));
  await user.click(screen.getByRole("button", { name: "Troubleshooting" }));
  const help = screen.getByRole("dialog", { name: "Actioninator help" });
  await user.selectOptions(within(help).getByLabelText("Problem"), "status");
  expect(
    within(help).getByText(/Check the card’s project label/),
  ).toBeInTheDocument();
});
it("has no automated accessibility violations in the searchable help dialog", async () => {
  const { axe } = require("jest-axe");
  const user = userEvent.setup();
  localStorage.setItem("actioninator-onboarding-v1", "complete");
  const { container } = renderApp();
  await user.click(screen.getByRole("button", { name: "Help for tasks" }));
  expect((await axe(container)).violations).toEqual([]);
});
