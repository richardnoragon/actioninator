import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  columns,
  defaults,
  loadSettings,
  parseSettings,
  SETTINGS_KEY,
  Settings,
} from "./settings";
import "./Preferences.css";
const Context = createContext({
  settings: defaults,
  update: (_s: Settings): boolean => false,
  error: "",
});
export const usePreferences = () => useContext(Context);
export function PreferencesProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [settings, setSettings] = useState(loadSettings);
  const [error, setError] = useState("");
  const update = (next: Settings) => {
    try {
      const valid = parseSettings(next);
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(valid));
      setSettings(valid);
      setError("");
      return true;
    } catch (e) {
      setError(`Could not save interface settings: ${String(e)}`);
      return false;
    }
  };
  useEffect(() => {
    const media = window.matchMedia?.("(prefers-color-scheme: dark)");
    const apply = () => {
      document.documentElement.dataset.theme =
        settings.theme === "system"
          ? media?.matches
            ? "dark"
            : "light"
          : settings.theme;
      document.documentElement.lang = settings.language;
    };
    apply();
    media?.addEventListener("change", apply);
    return () => media?.removeEventListener("change", apply);
  }, [settings.theme, settings.language]);
  return (
    <Context.Provider value={{ settings, update, error }}>
      {children}
      {error && <p role="alert">{error}</p>}
    </Context.Provider>
  );
}
const native = () => "__TAURI_INTERNALS__" in window;
export function WindowPreferences() {
  const { settings, update } = usePreferences();
  const latest = useRef({ settings, update });
  latest.current = { settings, update };
  const [error, setError] = useState("");
  useEffect(() => {
    if (!native()) return;
    let stopped = false;
    const unlisten: (() => void)[] = [];
    let timer: ReturnType<typeof setTimeout>;
    void (async () => {
      const { getCurrentWindow, LogicalSize, LogicalPosition, availableMonitors } =
        await import("@tauri-apps/api/window");
      const appWindow = getCurrentWindow();
      const initial = latest.current.settings;
      if (initial.rememberWindow) {
        const monitors = await availableMonitors();
        if (stopped) return;
        const frame = initial.window;
        const monitor =
          monitors.find(
            (m) =>
              frame.x !== undefined &&
              frame.y !== undefined &&
              frame.x >= m.position.x / m.scaleFactor &&
              frame.y >= m.position.y / m.scaleFactor &&
              frame.x + frame.width <=
                (m.position.x + m.size.width) / m.scaleFactor &&
              frame.y + frame.height <=
                (m.position.y + m.size.height) / m.scaleFactor,
          ) || monitors[0];
        await appWindow.setSize(
          new LogicalSize(
            Math.min(
              frame.width,
              monitor ? monitor.size.width / monitor.scaleFactor : frame.width,
            ),
            Math.min(
              frame.height,
              monitor
                ? monitor.size.height / monitor.scaleFactor
                : frame.height,
            ),
          ),
        );
        if (stopped) return;
        if (
          frame.x !== undefined &&
          frame.y !== undefined &&
          monitor &&
          frame.x >= monitor.position.x / monitor.scaleFactor &&
          frame.y >= monitor.position.y / monitor.scaleFactor &&
          frame.x + frame.width <=
            (monitor.position.x + monitor.size.width) / monitor.scaleFactor &&
          frame.y + frame.height <=
            (monitor.position.y + monitor.size.height) / monitor.scaleFactor
        )
          await appWindow.setPosition(new LogicalPosition(frame.x, frame.y));
        else await appWindow.center();
      }
      const remember = () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          void (async () => {
            if (
              stopped ||
              !latest.current.settings.rememberWindow ||
              (await appWindow.isMaximized()) ||
              (await appWindow.isMinimized())
            )
              return;
            const [size, position, scale] = await Promise.all([
              appWindow.innerSize(),
              appWindow.outerPosition(),
              appWindow.scaleFactor(),
            ]);
            if (stopped) return;
            latest.current.update({
              ...latest.current.settings,
              window: {
                width: Math.round(size.width / scale),
                height: Math.round(size.height / scale),
                x: Math.round(position.x / scale),
                y: Math.round(position.y / scale),
              },
            });
          })().catch((e) =>
            setError(`Could not remember window: ${String(e)}`),
          );
        }, 250);
      };
      for (const subscribe of [
        appWindow.onMoved.bind(appWindow),
        appWindow.onResized.bind(appWindow),
      ]) {
        const off = await subscribe(remember);
        if (stopped) off();
        else unlisten.push(off);
      }
    })().catch((e) => {
      if (!stopped) setError(`Could not restore window: ${String(e)}`);
    });
    return () => {
      stopped = true;
      clearTimeout(timer);
      unlisten.forEach((off) => off());
    };
  }, []);
  return error ? <p role="alert">{error}</p> : null;
}
const names = {
  title: "Title",
  due_date: "Due date",
  priority: "Priority",
  projects: "Projects and status",
};
export function InterfaceSettings() {
  const { settings, update, error } = usePreferences();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);
  const change = (patch: Partial<Settings>) =>
    update({ ...settings, ...patch });
  return (
    <div className="interface-tools">
      <details>
        <summary>Tools</summary>
        <button
          ref={trigger}
          onClick={() => {
            setMessage("");
            setOpen(true);
          }}
        >
          Interface…
        </button>
      </details>
      {open && (
        <dialog
          ref={dialog}
          className="interface-dialog"
          aria-labelledby="interface-title"
          onCancel={() => setOpen(false)}
          onClose={() => {
            setOpen(false);
            trigger.current?.focus();
          }}
        >
          <h2 id="interface-title">Interface settings</h2>
          {error && <p role="alert">{error}</p>}
          <p>Changes are saved automatically on this device.</p>
          <label>
            Theme
            <select
              value={settings.theme}
              onChange={(e) =>
                change({ theme: e.target.value as Settings["theme"] })
              }
            >
              <option value="light">Light</option>
              <option value="dark">Dark</option>
              <option value="system">System</option>
            </select>
          </label>
          <label>
            Interface language
            <select value="en" disabled>
              <option value="en">English</option>
            </select>
          </label>
          <p>English is the currently supported language.</p>
          <fieldset>
            <legend>Task list</legend>
            <label>
              Layout
              <select
                value={settings.listLayout}
                onChange={(e) =>
                  change({
                    listLayout: e.target.value as Settings["listLayout"],
                  })
                }
              >
                <option value="cards">Cards</option>
                <option value="table">Table</option>
              </select>
            </label>
            <p>
              Table columns (title is required). Use the arrows to change their
              order.
            </p>
            {settings.columns
              .concat(columns.filter((c) => !settings.columns.includes(c)))
              .map((c) => (
                <div className="interface-column" key={c}>
                  <label>
                    <input
                      type="checkbox"
                      checked={settings.columns.includes(c)}
                      disabled={c === "title"}
                      onChange={(e) =>
                        change({
                          columns: e.target.checked
                            ? [...settings.columns, c]
                            : settings.columns.filter((v) => v !== c),
                        })
                      }
                    />
                    {names[c]}
                  </label>
                  {settings.columns.includes(c) &&
                    [-1, 1].map((direction) => (
                      <button
                        key={direction}
                        aria-label={`Move ${names[c]} ${direction === -1 ? "left" : "right"}`}
                        disabled={
                          settings.columns.indexOf(c) + direction < 0 ||
                          settings.columns.indexOf(c) + direction >=
                            settings.columns.length
                        }
                        onClick={() => {
                          const next = [...settings.columns];
                          const index = next.indexOf(c);
                          [next[index], next[index + direction]] = [
                            next[index + direction],
                            next[index],
                          ];
                          change({ columns: next });
                        }}
                      >
                        {direction === -1 ? "←" : "→"}
                      </button>
                    ))}
                </div>
              ))}
            <label>
              Sort by
              <select
                value={settings.sortBy}
                onChange={(e) =>
                  change({ sortBy: e.target.value as Settings["sortBy"] })
                }
              >
                {(["title", "due_date", "priority"] as const).map((c) => (
                  <option key={c} value={c}>
                    {names[c]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Order
              <select
                value={settings.sortDirection}
                onChange={(e) =>
                  change({
                    sortDirection: e.target.value as Settings["sortDirection"],
                  })
                }
              >
                <option value="asc">Ascending</option>
                <option value="desc">Descending</option>
              </select>
            </label>
          </fieldset>
          <fieldset>
            <legend>Opening window</legend>
            <label>
              <input
                type="checkbox"
                checked={settings.rememberWindow}
                onChange={(e) => change({ rememberWindow: e.target.checked })}
              />
              Remember window size and location
            </label>
            <p>
              {native()
                ? "Saved when you move or resize the desktop window; restored at next launch."
                : "Size and location restoration is available in the desktop app."}
            </p>
            {(["width", "height"] as const).map((key) => (
              <label key={key}>
                {key === "width" ? "Width" : "Height"} (pixels)
                <input
                  type="number"
                  min={key === "width" ? 640 : 480}
                  max={10000}
                  defaultValue={settings.window[key]}
                  key={`${key}-${settings.window[key]}`}
                  onBlur={(e) => {
                    const number = Number(e.target.value);
                    if (
                      Number.isInteger(number) &&
                      number >= (key === "width" ? 640 : 480) &&
                      number <= 10000
                    )
                      change({ window: { ...settings.window, [key]: number } });
                    else {
                      e.target.value = String(settings.window[key]);
                      setMessage(
                        "Window width must be 640–10000 and height 480–10000 pixels.",
                      );
                    }
                  }}
                />
              </label>
            ))}
          </fieldset>
          <button
            onClick={() => {
              const url = URL.createObjectURL(
                new Blob([JSON.stringify(settings, null, 2)], {
                  type: "application/json",
                }),
              );
              const link = document.createElement("a");
              link.href = url;
              link.download = "actioninator-interface.json";
              document.body.appendChild(link);
              link.click();
              link.remove();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
            }}
          >
            Export settings
          </button>
          <label>
            Import settings
            <input
              type="file"
              accept=".json,application/json"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                try {
                  if (file.size > 100000)
                    throw new Error("Settings file is too large.");
                  const next = parseSettings(JSON.parse(await file.text()));
                  if (update(next))
                    setMessage(
                      "Settings imported. Window settings apply at next launch.",
                    );
                  else setMessage("Could not save imported settings.");
                } catch (error) {
                  setMessage(String(error));
                }
              }}
            />
          </label>
          {message && <p role="status">{message}</p>}
          <button onClick={() => dialog.current?.close()}>Close</button>
        </dialog>
      )}
    </div>
  );
}
