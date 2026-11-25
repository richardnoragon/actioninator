export const SETTINGS_KEY = "actioninator-interface-v1";
export const columns = ["title", "due_date", "priority", "projects"] as const;
export type Column = (typeof columns)[number];
export type Settings = {
  version: 1;
  theme: "light" | "dark" | "system";
  language: "en";
  listLayout: "cards" | "table";
  columns: Column[];
  sortBy: "title" | "due_date" | "priority";
  sortDirection: "asc" | "desc";
  rememberWindow: boolean;
  window: { width: number; height: number; x?: number; y?: number };
};
export const defaults: Settings = {
  version: 1,
  theme: "system",
  language: "en",
  listLayout: "cards",
  columns: [...columns],
  sortBy: "due_date",
  sortDirection: "asc",
  rememberWindow: false,
  window: { width: 1000, height: 700 },
};
export function parseSettings(value: unknown): Settings {
  const s = value as Settings;
  if (
    !s ||
    s.version !== 1 ||
    !["light", "dark", "system"].includes(s.theme) ||
    s.language !== "en" ||
    !["cards", "table"].includes(s.listLayout) ||
    !Array.isArray(s.columns) ||
    !s.columns.includes("title") ||
    s.columns.some((c) => !columns.includes(c)) ||
    new Set(s.columns).size !== s.columns.length ||
    !["title", "due_date", "priority"].includes(s.sortBy) ||
    !["asc", "desc"].includes(s.sortDirection) ||
    typeof s.rememberWindow !== "boolean" ||
    !s.window ||
    !Number.isInteger(s.window.width) ||
    s.window.width < 640 ||
    s.window.width > 10000 ||
    !Number.isInteger(s.window.height) ||
    s.window.height < 480 ||
    s.window.height > 10000 ||
    (s.window.x === undefined) !== (s.window.y === undefined) ||
    [s.window.x, s.window.y].some(
      (n) => n !== undefined && (!Number.isInteger(n) || Math.abs(n) > 100000),
    )
  ) {
    throw new Error(
      "Invalid interface settings. Select an Actioninator version 1 settings file.",
    );
  }
  // Only copy supported settings; imported files cannot inject unrelated data.
  return {
    version: 1,
    theme: s.theme,
    language: s.language,
    listLayout: s.listLayout,
    columns: [...s.columns],
    sortBy: s.sortBy,
    sortDirection: s.sortDirection,
    rememberWindow: s.rememberWindow,
    window: {
      width: s.window.width,
      height: s.window.height,
      ...(s.window.x !== undefined ? { x: s.window.x, y: s.window.y } : {}),
    },
  };
}
export function loadSettings(): Settings {
  try {
    const value = localStorage.getItem(SETTINGS_KEY);
    return value ? parseSettings(JSON.parse(value)) : defaults;
  } catch {
    return defaults;
  }
}
