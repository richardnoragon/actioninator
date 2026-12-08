import React from "react";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import {
  InterfaceSettings,
  PreferencesProvider,
  WindowPreferences,
} from "./Preferences";
import { defaults, parseSettings, SETTINGS_KEY } from "./settings";
const win = {
  setSize: jest.fn().mockResolvedValue(undefined),
  setPosition: jest.fn().mockResolvedValue(undefined),
  center: jest.fn().mockResolvedValue(undefined),
  onMoved: jest.fn().mockResolvedValue(jest.fn()),
  onResized: jest.fn().mockResolvedValue(jest.fn()),
  isMaximized: jest.fn().mockResolvedValue(false),
  isMinimized: jest.fn().mockResolvedValue(false),
  innerSize: jest.fn().mockResolvedValue({ width: 1200, height: 800 }),
  outerPosition: jest.fn().mockResolvedValue({ x: 40, y: 60 }),
  scaleFactor: jest.fn().mockResolvedValue(1),
};
jest.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => win,
  LogicalSize: class {
    constructor(
      public width: number,
      public height: number,
    ) {}
  },
  LogicalPosition: class {
    constructor(
      public x: number,
      public y: number,
    ) {}
  },
  availableMonitors: jest.fn().mockResolvedValue([
    {
      position: { x: 0, y: 0 },
      size: { width: 1920, height: 1080 },
      scaleFactor: 1,
    },
  ]),
}));
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
});
beforeEach(() => {
  localStorage.clear();
  jest.clearAllMocks();
  delete (window as any).__TAURI_INTERNALS__;
});
function show() {
  render(
    <PreferencesProvider>
      <InterfaceSettings />
    </PreferencesProvider>,
  );
  fireEvent.click(screen.getByText("Interface…"));
}
it("validates imported settings, including unsafe geometry and required columns", () => {
  expect(parseSettings(JSON.parse(JSON.stringify(defaults)))).toEqual(defaults);
  for (const patch of [
    { version: 2 },
    { language: "de" },
    { columns: ["priority"] },
    { columns: ["title", "title"] },
    { window: { width: 1, height: 700 } },
    { window: { width: 800, height: 600, x: 1 } },
  ]) {
    expect(() => parseSettings({ ...defaults, ...patch })).toThrow(
      "Invalid interface settings",
    );
  }
});
it("persists theme, table layout, columns and sort order across reopening", () => {
  show();
  fireEvent.change(screen.getByLabelText("Theme"), {
    target: { value: "dark" },
  });
  fireEvent.change(screen.getByLabelText("Layout"), {
    target: { value: "table" },
  });
  fireEvent.click(screen.getByLabelText("Priority"));
  fireEvent.change(screen.getByLabelText("Sort by"), {
    target: { value: "title" },
  });
  expect(document.documentElement.dataset.theme).toBe("dark");
  fireEvent.click(screen.getByText("Close"));
  fireEvent.click(screen.getByText("Interface…"));
  expect(screen.getByLabelText("Layout")).toHaveValue("table");
  expect(screen.getByLabelText("Priority")).not.toBeChecked();
  expect(JSON.parse(localStorage.getItem(SETTINGS_KEY)!)).toMatchObject({
    theme: "dark",
    sortBy: "title",
    columns: ["title", "due_date", "projects"],
  });
});
it("rejects an invalid import without changing saved preferences, then accepts a valid file", async () => {
  show();
  const file = (contents: unknown) => ({
    size: 100,
    text: async () => JSON.stringify(contents),
  });
  fireEvent.change(screen.getByLabelText("Import settings"), {
    target: { files: [file({ theme: "bad" })] },
  });
  expect(await screen.findByRole("status")).toHaveTextContent(
    "Invalid interface settings",
  );
  expect(localStorage.getItem(SETTINGS_KEY)).toBeNull();
  fireEvent.change(screen.getByLabelText("Import settings"), {
    target: { files: [file({ ...defaults, theme: "dark" })] },
  });
  await waitFor(() =>
    expect(screen.getByRole("status")).toHaveTextContent("Settings imported"),
  );
  expect(document.documentElement.dataset.theme).toBe("dark");
});
it("follows system theme changes and removes the listener on unmount", () => {
  let listener: () => void = () => {};
  const media = {
    matches: false,
    addEventListener: jest.fn((_event, fn) => {
      listener = fn;
    }),
    removeEventListener: jest.fn(),
  };
  window.matchMedia = jest.fn().mockReturnValue(media);
  const view = render(
    <PreferencesProvider>
      <div />
    </PreferencesProvider>,
  );
  expect(document.documentElement.dataset.theme).toBe("light");
  act(() => {
    media.matches = true;
    listener();
  });
  expect(document.documentElement.dataset.theme).toBe("dark");
  view.unmount();
  expect(media.removeEventListener).toHaveBeenCalledWith("change", listener);
});
it("restores on-screen desktop geometry and centers disconnected monitor positions", async () => {
  (window as any).__TAURI_INTERNALS__ = jest.fn();
  localStorage.setItem(
    SETTINGS_KEY,
    JSON.stringify({
      ...defaults,
      rememberWindow: true,
      window: { width: 1000, height: 700, x: 9000, y: 0 },
    }),
  );
  const view = render(
    <PreferencesProvider>
      <WindowPreferences />
    </PreferencesProvider>,
  );
  await waitFor(() => expect(win.center).toHaveBeenCalled());
  expect(win.setSize).toHaveBeenCalledWith({ width: 1000, height: 700 });
  expect(win.setPosition).not.toHaveBeenCalled();
  view.unmount();
});

it("restores a visible desktop position and saves subsequent move/resize events", async () => {
  (window as any).__TAURI_INTERNALS__ = jest.fn();
  localStorage.setItem(
    SETTINGS_KEY,
    JSON.stringify({
      ...defaults,
      rememberWindow: true,
      window: { width: 900, height: 600, x: 20, y: 30 },
    }),
  );
  render(
    <PreferencesProvider>
      <WindowPreferences />
    </PreferencesProvider>,
  );
  await waitFor(() => expect(win.onResized).toHaveBeenCalled());
  expect(win.setPosition).toHaveBeenCalledWith({ x: 20, y: 30 });
  expect(win.center).not.toHaveBeenCalled();
  act(() => {
    win.onMoved.mock.calls[0][0]();
  });
  await waitFor(() =>
    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY)!).window).toEqual({
      width: 1200,
      height: 800,
      x: 40,
      y: 60,
    }),
  );
});

it("does not restore desktop geometry when remembering is disabled", async () => {
  (window as any).__TAURI_INTERNALS__ = jest.fn();
  render(
    <PreferencesProvider>
      <WindowPreferences />
    </PreferencesProvider>,
  );
  await waitFor(() => expect(win.onResized).toHaveBeenCalled());
  expect(win.setSize).not.toHaveBeenCalled();
  expect(localStorage.getItem(SETTINGS_KEY)).toBeNull();
});
