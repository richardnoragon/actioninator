import React, { FormEvent, useEffect, useMemo, useRef, useState } from "react";
const TaskReminder = React.lazy(() => import('../reminders/ReminderManager').then(m => ({default:m.ReminderManager})));
const TaskTimer = React.lazy(() => import('../timetracking/TimerManager').then(m => ({default:m.TimerManager})));
const TaskNotes = React.lazy(() => import('../notes/NotesList').then(m => ({default:m.NotesList})));
import {
  Action,
  Board,
  Column,
  Context,
  MutationRequest,
  SharedTask,
  Status,
  Workspace,
  errorMessage,
  statusLabels,
  workspaceService,
} from "../../services/workspaceService";
import "./TaskWorkspace.css";
import { usePreferences } from "../../interface/Preferences";
import { useAssistance } from "../../help/Assistance";

function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement;
    box.current
      ?.querySelector<HTMLElement>("input,select,button,textarea")
      ?.focus();
    return () => {
      if (previous?.isConnected) previous.focus();
      else document.getElementById("workspace-mode")?.focus();
    };
  }, []);
  return (
    <div className="workspace-overlay">
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="workspace-dialog"
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            close();
          }
          if (e.key === "Tab") {
            const items = Array.from(
              box.current?.querySelectorAll<HTMLElement>(
                "input:not(:disabled),select:not(:disabled),button:not(:disabled),textarea:not(:disabled)",
              ) || [],
            );
            const first = items[0],
              last = items[items.length - 1];
            if (e.shiftKey && document.activeElement === first) {
              e.preventDefault();
              last?.focus();
            }
            if (!e.shiftKey && document.activeElement === last) {
              e.preventDefault();
              first?.focus();
            }
          }
        }}
      >
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}
const initialSelection = (): number[] | null => {
  try {
    const v = JSON.parse(
      localStorage.getItem("task-project-selection") || "null",
    );
    return Array.isArray(v) && v.every(Number.isInteger) ? v : null;
  } catch {
    return null;
  }
};
export default function TaskWorkspace({
  initialView = "status",
}: { initialView?: "status" | "projects" | "list" | "calendar" } = {}) {
  const assistance = useAssistance();
  const { settings: preferences, update: updatePreferences } = usePreferences();
  const [data, setData] = useState<Workspace | null>(null);
  const [selected, setSelected] = useState<number[] | null>(initialSelection);
  const [mode, setMode] = useState<"status" | "projects" | "list" | "calendar">(
    initialView,
  );
  const [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true);
  const [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [dialog, setDialog] = useState<React.ReactNode>(null);
  const [openContext, setOpenContext] = useState<{
    task: number;
    board: number;
  } | null>(null);
  useEffect(() => {
    const projectBoards = new Set(
      (data?.boards || [])
        .filter((b) => b.project_id !== null)
        .map((b) => b.id),
    );
    assistance.updateFacts({
      loaded: !!data,
      projects: projectBoards.size,
      tasks: data?.tasks.length || 0,
      memberships: (data?.contexts || []).filter((c) =>
        projectBoards.has(c.board_id),
      ).length,
    });
  }, [data, assistance.updateFacts]);
  const dataRef = useRef(data);
  dataRef.current = data;
  const [search, setSearch] = useState(""),
    [filter, setFilter] = useState<Status | "">("");
  const [scroll, setScroll] = useState(0);
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const dateKey = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const pending = useRef<MutationRequest | null>(null);
  const locked = useRef(false);
  const drag = useRef<Context | null>(null);
  const acceptSnapshot = (next: Workspace) =>
    setData((current) =>
      !current || next.revision >= current.revision ? next : current,
    );
  const reload = async () => {
    setLoading(true);
    setError("");
    try {
      acceptSnapshot(await workspaceService.load());
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void reload();
  }, []);
  const mutate = async (action: Action): Promise<boolean> => {
    if (!dataRef.current || locked.current) return false;
    locked.current = true;
    setBusy(true);
    setError("");
    const same =
      pending.current &&
      JSON.stringify(pending.current.action) === JSON.stringify(action);
    const request = same
      ? pending.current!
      : {
          operation_id:
            globalThis.crypto?.randomUUID?.() ||
            `operation-${Date.now()}-${Math.random().toString(36).slice(2)}`,
          expected_revision: dataRef.current.revision,
          action,
        };
    pending.current = request;
    try {
      acceptSnapshot(await workspaceService.mutate(request));
      pending.current = null;
      setNotice("Changes saved.");
      return true;
    } catch (e) {
      setError(errorMessage(e));
      if ((e as { code?: string })?.code === "CONFLICT") {
        pending.current = null;
        try {
          acceptSnapshot(await workspaceService.load());
        } catch {
          /* Original error stays visible. */
        }
      }
      return false;
    } finally {
      locked.current = false;
      setBusy(false);
    }
  };
  const close = () => {
    if (!locked.current) {
      setDialog(null);
      setOpenContext(null);
    }
  };
  const name = (b: Board) =>
    b.project_id === null
      ? "Unassigned"
      : data?.boards.some(
            (other) => other.id !== b.id && other.name === b.name,
          ) || b.name === "Unassigned"
        ? `${b.name} (#${b.project_id})`
        : b.name || `Project ${b.project_id}`;
  const boards = data?.boards || [];
  const projects = boards.filter((b) => b.project_id !== null);
  const active = boards.filter(
    (b) =>
      b.project_id === null || selected === null || selected.includes(b.id),
  );
  const task = (c: Context) => data!.tasks.find((t) => t.id === c.task_id)!;
  const visible = (c: Context) => {
    const t = task(c);
    return (
      !!t &&
      (!filter || c.status === filter) &&
      `${t.title} ${t.description || ""}`
        .toLowerCase()
        .includes(search.toLowerCase())
    );
  };
  const unassigned = (t: number) =>
    !data!.contexts.some(
      (c) => c.task_id === t && projects.some((b) => b.id === c.board_id),
    );
  const contexts = (b: Board) =>
    (data?.contexts || []).filter(
      (c) =>
        c.board_id === b.id && (b.project_id !== null || unassigned(c.task_id)),
    );
  const input = (
    label: string,
    value: string,
    update: (v: string) => void,
    type = "text",
  ) => (
    <label>
      {label}
      <input
        type={type}
        value={value}
        onChange={(e) => update(e.target.value)}
        required={type === "text"}
      />
    </label>
  );

  function textDialog(
    title: string,
    label: string,
    value: string,
    build: (text: string) => Action,
  ) {
    function Form() {
      const [text, setText] = useState(value);
      const [saving, setSaving] = useState(false);
      return (
        <Modal title={title} close={close}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSaving(true);
              if (await mutate(build(text))) setDialog(null);
              setSaving(false);
            }}
          >
            <fieldset disabled={saving}>
              {input(label, text, setText)}
              <button disabled={!text.trim()}>Save</button>
              <button type="button" onClick={close}>
                Cancel
              </button>
            </fieldset>
          </form>

        </Modal>
      );
    }
    setDialog(<Form />);
  }
  function editDialog(
    t?: SharedTask,
    b?: Board,
    col?: Column,
    initialDue?: string,
  ) {
    function Form() {
      const [showNotes,setShowNotes] = useState(false);
      const [title, setTitle] = useState(t?.title || ""),
        [description, setDescription] = useState(t?.description || ""),
        [due, setDue] = useState(t?.due_date?.slice(0, 10) || initialDue || "");
      const [priority, setPriority] = useState(t?.priority || 3),
        [saving, setSaving] = useState(false);
      return (
        <Modal
          title={t ? "Edit shared task details" : "Create task"}
          close={close}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSaving(true);
              const action: Action = {
                type: t ? "edit_task" : "create_task",
                title,
                description,
                due_date: due || null,
                priority,
              };
              if (t) action.task_id = t.id;
              else if (b) {
                action.board_id = b.id;
                if (col) action.column_id = col.id;
              }
              if (await mutate(action)) setDialog(null);
              setSaving(false);
            }}
          >
            <fieldset disabled={saving}>
              {input("Title", title, setTitle)}
              <label>
                Description
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </label>
              {input("Due date", due, setDue, "date")}
              <label>
                Priority
                <select
                  value={priority}
                  onChange={(e) => setPriority(Number(e.target.value))}
                >
                  {[1, 2, 3, 4, 5].map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </label>
              {t && (
                <p>
                  These details are shared across all projects. Change status on
                  the project’s card.
                </p>
              )}
              {!t && b && (
                <p>
                  Project: {name(b)}. Initial status:{" "}
                  {col ? statusLabels[col.status] : "To Do"}.
                </p>
              )}
              <button disabled={!title.trim()}>Save task</button>
              <button type="button" onClick={close}>
                Cancel
              </button>
            </fieldset>
          </form>
          {t && <><button type="button" onClick={() => setShowNotes(value => !value)} aria-expanded={showNotes}>Notes, reminder and timer</button>
            {showNotes && <React.Suspense fallback={<p>Loading notes...</p>}><TaskNotes entityType="task" entityId={t.id} /><TaskReminder itemType="TASK" itemId={t.id} showNotifications={false} /><TaskTimer itemType="TASK" itemId={t.id} /></React.Suspense>}</>}
        </Modal>
      );
    }
    setDialog(<Form />);
  }
  function addDialog(source: Context, target?: Board) {
    function Form() {
      const [dest, setDest] = useState(
        target?.id || projects.find((b) => b.id !== source.board_id)?.id || 0,
      );
      const [choice, setChoice] = useState("copy"),
        [col, setCol] = useState(""),
        [newName, setNewName] = useState(""),
        [status, setStatus] = useState<Status>("PENDING"),
        [saving, setSaving] = useState(false);
      const columns = data!.columns.filter((c) => c.board_id === dest);
      return (
        <Modal title={`Add ${task(source).title} to a project`} close={close}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSaving(true);
              const action: Action = {
                type: "add_membership",
                task_id: source.task_id,
                source_board_id: source.board_id,
                board_id: dest,
                choice,
              };
              if (choice === "existing")
                action.column_id = Number(col || columns[0]?.id);
              if (choice === "new") {
                action.name = newName;
                action.status = status;
              }
              if (await mutate(action)) setDialog(null);
              setSaving(false);
            }}
          >
            <fieldset disabled={saving}>
              <label>
                Destination project
                <select
                  value={dest}
                  onChange={(e) => {
                    setDest(Number(e.target.value));
                    setCol("");
                  }}
                  required
                >
                  <option value={0}>Choose project</option>
                  {projects
                    .filter((b) => b.id !== source.board_id)
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {name(b)}
                      </option>
                    ))}
                </select>
              </label>
              <p>
                The source project and its status remain unchanged. An existing
                destination membership is preserved.
              </p>
              <label>
                Initial status
                <select
                  value={choice}
                  onChange={(e) => setChoice(e.target.value)}
                >
                  <option value="copy">
                    Copy source status ({statusLabels[source.status]})
                  </option>
                  <option value="existing">Choose existing column</option>
                  <option value="new">Create custom status column</option>
                </select>
              </label>
              {choice === "existing" && (
                <label>
                  Destination column
                  <select
                    value={col || columns[0]?.id || ""}
                    onChange={(e) => setCol(e.target.value)}
                  >
                    {columns.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({statusLabels[c.status]})
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {choice === "new" && (
                <>
                  {input("Column name", newName, setNewName)}
                  <label>
                    Maps to
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as Status)}
                    >
                      {Object.entries(statusLabels).map(([s, l]) => (
                        <option key={s} value={s}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}
              <button disabled={!dest || (choice === "new" && !newName.trim())}>
                Add membership
              </button>
              <button type="button" onClick={close}>
                Cancel
              </button>
            </fieldset>
          </form>
        </Modal>
      );
    }
    setDialog(<Form />);
  }
  function columnDialog(b: Board) {
    function Form() {
      const [text, setText] = useState(""),
        [s, setS] = useState<Status>("PENDING"),
        [saving, setSaving] = useState(false);
      return (
        <Modal title={`Add column to ${name(b)}`} close={close}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSaving(true);
              if (
                await mutate({
                  type: "create_column",
                  board_id: b.id,
                  name: text,
                  status: s,
                })
              )
                setDialog(null);
              setSaving(false);
            }}
          >
            <fieldset disabled={saving}>
              {input("Column name", text, setText)}
              <label>
                Maps to
                <select
                  value={s}
                  onChange={(e) => setS(e.target.value as Status)}
                >
                  {Object.entries(statusLabels).map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
              <button disabled={!text.trim()}>Create column</button>
              <button type="button" onClick={close}>
                Cancel
              </button>
            </fieldset>
          </form>
        </Modal>
      );
    }
    setDialog(<Form />);
  }
  function deleteColumn(b: Board, col: Column) {
    const others = data!.columns.filter(
      (c) => c.board_id === b.id && c.id !== col.id,
    );
    function Form() {
      const [dest, setDest] = useState(others[0]?.id || 0),
        [replacement, setReplacement] = useState(
          others.find((c) => c.status === col.status)?.id || 0,
        ),
        [saving, setSaving] = useState(false);
      return (
        <Modal title={`Delete column ${col.name}`} close={close}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSaving(true);
              if (
                await mutate({
                  type: "delete_column",
                  board_id: b.id,
                  column_id: col.id,
                  destination_column_id: dest,
                  replacement_default_id: replacement,
                })
              )
                setDialog(null);
              setSaving(false);
            }}
          >
            <fieldset disabled={saving}>
              <p>
                {data!.contexts.filter((c) => c.column_id === col.id).length}{" "}
                tasks will move to the destination and adopt its status.
              </p>
              <label>
                Destination column
                <select
                  value={dest}
                  onChange={(e) => setDest(Number(e.target.value))}
                >
                  {others.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({statusLabels[c.status]})
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Replacement default for {statusLabels[col.status]}
                <select
                  value={replacement}
                  onChange={(e) => setReplacement(Number(e.target.value))}
                >
                  <option value={0}>Choose matching default</option>
                  {others
                    .filter((c) => c.status === col.status)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </label>
              <p>The final column for a status cannot be deleted.</p>
              <button disabled={!dest || !replacement}>
                Delete column and move tasks
              </button>
              <button type="button" onClick={close}>
                Cancel
              </button>
            </fieldset>
          </form>
        </Modal>
      );
    }
    setDialog(<Form />);
  }
  function deleteProject(b: Board) {
    function Form() {
      const [dest, setDest] = useState(
          projects.find((x) => x.id !== b.id)?.id || 0,
        ),
        [saving, setSaving] = useState(false);
      return (
        <Modal title={`Delete project ${name(b)}`} close={close}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSaving(true);
              if (
                await mutate({
                  type: "delete_project",
                  board_id: b.id,
                  destination_board_id: dest,
                })
              )
                setDialog(null);
              setSaving(false);
            }}
          >
            <fieldset disabled={saving}>
              <p>
                {b.total} memberships will transfer. Existing destination
                statuses and completion times are preserved; tasks are never
                deleted.
              </p>
              {b.total > 0 && (
                <label>
                  Destination project
                  <select
                    value={dest}
                    onChange={(e) => setDest(Number(e.target.value))}
                  >
                    <option value={0}>Choose project</option>
                    {projects
                      .filter((x) => x.id !== b.id)
                      .map((x) => (
                        <option key={x.id} value={x.id}>
                          {name(x)}
                        </option>
                      ))}
                  </select>
                </label>
              )}
              <button disabled={b.total > 0 && !dest}>Delete project</button>
              <button type="button" onClick={close}>
                Cancel
              </button>
            </fieldset>
          </form>
        </Modal>
      );
    }
    setDialog(<Form />);
  }
  function confirm(title: string, text: string, action: Action) {
    function Form() {
      const [saving, setSaving] = useState(false);
      return (
        <Modal title={title} close={close}>
          <p>{text}</p>
          <button
            disabled={saving}
            onClick={async () => {
              setSaving(true);
              if (await mutate(action)) setDialog(null);
              setSaving(false);
            }}
          >
            Confirm
          </button>
          <button disabled={saving} onClick={close}>
            Cancel
          </button>
        </Modal>
      );
    }
    setDialog(<Form />);
  }
  function card(c: Context, compact = false) {
    const t = task(c),
      b = boards.find((b) => b.id === c.board_id)!;
    const choices = data!.columns.filter((x) => x.board_id === b.id);
    return (
      <article
        className={`workspace-card ${compact ? "compact" : ""}`}
        aria-label={`${t.title}, ${name(b)}`}
        draggable={!busy}
        onDragStart={(e) => {
          drag.current = c;
          e.dataTransfer.setData("text/plain", `${c.task_id}:${c.board_id}`);
        }}
        onDragEnd={() => {
          drag.current = null;
        }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          const source = drag.current;
          drag.current = null;
          if (!source || busy) return;
          if (source.board_id !== b.id) {
            if (b.project_id !== null) addDialog(source, b);
            return;
          }
          void mutate({
            type: mode === "projects" ? "reorder_project" : "move_status",
            task_id: source.task_id,
            board_id: b.id,
            column_id: c.column_id,
            position: mode === "projects" ? c.project_order : c.status_order,
          });
        }}
      >
        <h4>{t.title}</h4>
        <p className="workspace-card-meta">
          {name(b)} · {statusLabels[c.status]} · Priority {t.priority}
          {t.due_date ? ` · Due ${t.due_date.slice(0, 10)}` : ""}
        </p>
        {!compact && t.description && (
          <p className="workspace-description">{t.description}</p>
        )}
        <div className="workspace-card-actions">
          <label>
            <input
              type="checkbox"
              aria-label={`Complete ${t.title} in ${name(b)}`}
              checked={c.status === "COMPLETED"}
              disabled={busy}
              onChange={() =>
                void mutate({
                  type: "status",
                  task_id: t.id,
                  board_id: b.id,
                  status: c.status === "COMPLETED" ? "PENDING" : "COMPLETED",
                })
              }
            />
            Done
          </label>
          <label className="sr-only" htmlFor={`move-${t.id}-${b.id}`}>
            Status column for {t.title} in {name(b)}
          </label>
          <select
            id={`move-${t.id}-${b.id}`}
            disabled={busy}
            value={c.column_id}
            onChange={(e) =>
              void mutate({
                type: "move_status",
                task_id: t.id,
                board_id: b.id,
                column_id: Number(e.target.value),
              })
            }
          >
            {choices.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name} ({statusLabels[x.status]})
              </option>
            ))}
          </select>
          <button disabled={busy} onClick={() => editDialog(t)}>
            Edit
          </button>
          <button
            disabled={busy || projects.every((x) => x.id === b.id)}
            data-help="add-membership"
            title="Keep the source project and choose the new membership’s status"
            onClick={() => addDialog(c)}
          >
            Add to project
          </button>
          {!compact && (
            <>
              <button
                disabled={busy}
                aria-label={`Move ${t.title} up in ${name(b)}`}
                onClick={() =>
                  void mutate({
                    type:
                      mode === "projects" ? "reorder_project" : "move_status",
                    task_id: t.id,
                    board_id: b.id,
                    column_id: c.column_id,
                    position: Math.max(
                      0,
                      (mode === "projects" ? c.project_order : c.status_order) -
                        1,
                    ),
                  })
                }
              >
                Up
              </button>
              <button
                disabled={busy}
                aria-label={`Move ${t.title} down in ${name(b)}`}
                onClick={() =>
                  void mutate({
                    type:
                      mode === "projects" ? "reorder_project" : "move_status",
                    task_id: t.id,
                    board_id: b.id,
                    column_id: c.column_id,
                    position:
                      (mode === "projects" ? c.project_order : c.status_order) +
                      1,
                  })
                }
              >
                Down
              </button>
              {b.project_id !== null && (
                <button
                  disabled={busy}
                  onClick={() =>
                    confirm(
                      "Remove membership",
                      `Remove ${t.title} from ${name(b)}? Other projects and the task are preserved.`,
                      {
                        type: "remove_membership",
                        task_id: t.id,
                        board_id: b.id,
                      },
                    )
                  }
                >
                  Remove from project
                </button>
              )}
              <button
                disabled={busy}
                onClick={() =>
                  confirm(
                    "Delete task everywhere",
                    `Delete ${t.title} from every project? This deletes the task itself.`,
                    { type: "delete_task", task_id: t.id },
                  )
                }
              >
                Delete everywhere
              </button>
            </>
          )}
        </div>
      </article>
    );
  }
  const filteredTasks = useMemo(() => {
    if (!data) return [];
    return data.tasks
      .filter((t) =>
        data.contexts.some(
          (c) =>
            c.task_id === t.id &&
            active.some((b) => b.id === c.board_id) &&
            (boards.find((b) => b.id === c.board_id)?.project_id !== null ||
              unassigned(t.id)) &&
            visible(c),
        ),
      )
      .sort(
        (a, b) =>
          ((preferences.sortBy === 'priority' ? a.priority - b.priority :
            preferences.sortBy === 'title' ? a.title.localeCompare(b.title) :
            (a.due_date || "9999").localeCompare(b.due_date || "9999")) *
            (preferences.sortDirection === 'asc' ? 1 : -1)) || a.id - b.id,
      );
  }, [data, selected, search, filter, preferences.sortBy, preferences.sortDirection]);
  const rowHeight = 156,
    virtual = mode === "list" && preferences.listLayout === "cards" && filteredTasks.length > 40,
    start = virtual
      ? Math.min(
          Math.max(0, filteredTasks.length - 12),
          Math.max(0, Math.floor(scroll / rowHeight) - 3),
        )
      : 0;
  const listed = virtual
    ? filteredTasks.slice(start, start + 12)
    : filteredTasks;
  const summary = (t: SharedTask) => (
    <article className="workspace-summary" aria-label={t.title}>
      <h3>{t.title}</h3>
      <p>
        Due {t.due_date?.slice(0, 10) || "No date"} · Priority {t.priority}
      </p>
      <div>
        {data!.contexts
          .filter(
            (c) =>
              c.task_id === t.id &&
              active.some((b) => b.id === c.board_id) &&
              (boards.find((b) => b.id === c.board_id)?.project_id !== null ||
                unassigned(t.id)),
          )
          .map((c) => (
            <button
              key={c.board_id}
              disabled={busy}
              onClick={() => setOpenContext({ task: t.id, board: c.board_id })}
            >
              {name(boards.find((b) => b.id === c.board_id)!)}:{" "}
              {statusLabels[c.status]}
            </button>
          ))}
        <button disabled={busy} onClick={() => editDialog(t)}>
          Edit details
        </button>
      </div>
    </article>
  );

  return (
    <section className="task-workspace" aria-busy={loading || busy}>
      <h1>Tasks and projects</h1>
      <button onClick={() => assistance.openHelp("projects")}>
        Help for tasks
      </button>
      <div className="workspace-toolbar">
        <label>
          View
          <select
            data-help="task-mode"
            title="Choose status/project boards, the task list, or the monthly task calendar"
            id="workspace-mode"
            value={mode}
            onChange={(e) => {
              setMode(e.target.value as typeof mode);
              setScroll(0);
            }}
          >
            <option value="status">Status board</option>
            <option value="projects">Project board</option>
            <option value="list">Task list</option>
            <option value="calendar">Task calendar</option>
          </select>
        </label>
        <button
          data-help="create-project"
          title="Create a project with independent task status"
          disabled={busy || !data}
          onClick={() =>
            textDialog("Create project", "Project name", "", (text) => ({
              type: "create_project",
              name: text,
            }))
          }
        >
          Create project
        </button>
        <button
          data-help="create-task"
          title="Create shared task details; add project memberships afterward"
          disabled={busy || !data}
          onClick={() => editDialog()}
        >
          Create task
        </button>
        <button disabled={busy || loading} onClick={() => void reload()}>
          Refresh
        </button>
      </div>
      <div role="status" aria-live="polite">
        {busy ? "Saving…" : notice}
      </div>
      {error && (
        <div role="alert" className="workspace-error">
          {error}
          <button onClick={() => assistance.openHelp("recovery")}>
            Help with this problem
          </button>
          <button disabled={busy} onClick={() => void reload()}>
            Reload data
          </button>
        </div>
      )}
      {loading && !data && <p>Loading tasks and projects…</p>}
      {data && (
        <>
          <fieldset data-help="project-picker" className="workspace-selection">
            <legend>Projects to show</legend>
            {projects.map((b) => (
              <label key={b.id}>
                <input
                  type="checkbox"
                  checked={selected === null || selected.includes(b.id)}
                  onChange={(e) => {
                    const current =
                      selected === null ? projects.map((x) => x.id) : selected;
                    const next = e.target.checked
                      ? [...current, b.id]
                      : current.filter((id) => id !== b.id);
                    setSelected(next);
                    localStorage.setItem(
                      "task-project-selection",
                      JSON.stringify(next),
                    );
                  }}
                />
                {name(b)}
              </label>
            ))}
            {projects.length === 0 && (
              <div>
                <p>
                  No projects yet. Create one or work with Unassigned tasks.
                </p>
                <button onClick={() => assistance.guide("project")}>
                  Guide me through a project
                </button>
                <button onClick={() => assistance.openHelp("getting-started")}>
                  Learn the first steps
                </button>
              </div>
            )}
            <span>Unassigned tasks remain visible.</span>
          </fieldset>
          <div className="workspace-toolbar">
            <label>
              Search tasks
              <input
                data-help="task-search"
                title="Filter task titles and descriptions in the selected projects"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setScroll(0);
                }}
              />
            </label>
            <label>
              Status filter
              <select
                value={filter}
                onChange={(e) => {
                  setFilter(e.target.value as Status | "");
                  setScroll(0);
                }}
              >
                <option value="">All statuses</option>
                {Object.entries(statusLabels).map(([s, l]) => (
                  <option key={s} value={s}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {(mode === "status" || mode === "projects") && (
            <div
              className={mode === "projects" ? "workspace-project-columns" : ""}
            >
              {active.map((b) => (
                <section
                  key={b.id}
                  className="workspace-board"
                  aria-label={`${name(b)} board`}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    if (mode !== "projects") return;
                    e.preventDefault();
                    const source = drag.current;
                    if (
                      source &&
                      source.board_id !== b.id &&
                      b.project_id !== null
                    )
                      addDialog(source, b);
                    drag.current = null;
                  }}
                >
                  <header>
                    <h2>{name(b)}</h2>
                    {b.project_id !== null && (
                      <>
                        <p>
                          {b.manual_status} ·{" "}
                          {b.total ? Math.round((b.done / b.total) * 100) : 0}%
                          complete ({b.done}/{b.total})
                          {!b.total ? " · No tasks" : ""}
                        </p>
                        <button
                          disabled={busy}
                          onClick={() =>
                            textDialog(
                              `Project status: ${name(b)}`,
                              "Manual project status",
                              b.manual_status || "",
                              (text) => ({
                                type: "project_status",
                                project_id: b.project_id,
                                status: text,
                              }),
                            )
                          }
                        >
                          Edit project status
                        </button>
                        <button
                          disabled={busy}
                          onClick={() => deleteProject(b)}
                        >
                          Delete project
                        </button>
                      </>
                    )}
                    <button disabled={busy} onClick={() => columnDialog(b)}>
                      Add status column
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => editDialog(undefined, b)}
                    >
                      Create task here
                    </button>
                  </header>
                  {mode === "projects" ? (
                    <div className="workspace-project-content">
                      {contexts(b)
                        .filter(visible)
                        .sort((a, c) => a.project_order - c.project_order)
                        .map((c) => (
                          <React.Fragment key={c.task_id}>
                            {card(c)}
                          </React.Fragment>
                        ))}
                      {contexts(b).filter(visible).length === 0 && (
                        <p>No matching tasks in this project.</p>
                      )}
                    </div>
                  ) : (
                    <div className="workspace-status-columns">
                      {data.columns
                        .filter((c) => c.board_id === b.id)
                        .map((col) => (
                          <section
                            className="workspace-column"
                            key={col.id}
                            aria-label={`${col.name}, ${name(b)}`}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              const source = drag.current;
                              if (source) {
                                if (source.board_id === b.id)
                                  void mutate({
                                    type: "move_status",
                                    task_id: source.task_id,
                                    board_id: b.id,
                                    column_id: col.id,
                                    position: 2147483647,
                                  });
                                else if (b.project_id !== null)
                                  addDialog(source, b);
                              }
                              drag.current = null;
                            }}
                          >
                            <h3>
                              {col.name}{" "}
                              <small>{statusLabels[col.status]}</small>
                            </h3>
                            <p>
                              {data.defaults.some(
                                (d) => d.column_id === col.id,
                              ) ? (
                                "Default destination"
                              ) : (
                                <button
                                  disabled={busy}
                                  onClick={() =>
                                    void mutate({
                                      type: "set_default",
                                      board_id: b.id,
                                      column_id: col.id,
                                    })
                                  }
                                >
                                  Use as default
                                </button>
                              )}
                            </p>
                            <button
                              disabled={busy}
                              onClick={() => deleteColumn(b, col)}
                            >
                              Delete column
                            </button>
                            <button
                              disabled={busy}
                              onClick={() => editDialog(undefined, b, col)}
                            >
                              Add task
                            </button>
                            {contexts(b)
                              .filter(
                                (c) => c.column_id === col.id && visible(c),
                              )
                              .sort((a, c) => a.status_order - c.status_order)
                              .map((c) => (
                                <React.Fragment key={c.task_id}>
                                  {card(c)}
                                </React.Fragment>
                              ))}
                            {!contexts(b).some(
                              (c) => c.column_id === col.id && visible(c),
                            ) && <p>No matching tasks.</p>}
                          </section>
                        ))}
                    </div>
                  )}
                </section>
              ))}
            </div>
          )}
          {mode === "list" && preferences.listLayout === "cards" && (
            <div
              className="workspace-list"
              role="list"
              aria-label="Task list"
              tabIndex={0}
              onScroll={(e) => setScroll(e.currentTarget.scrollTop)}
            >
              <div
                style={
                  virtual
                    ? {
                        height: filteredTasks.length * rowHeight,
                        position: "relative",
                      }
                    : undefined
                }
              >
                {listed.map((t, i) => (
                  <div
                    key={t.id}
                    role="listitem"
                    style={
                      virtual
                        ? {
                            position: "absolute",
                            top: (start + i) * rowHeight,
                            height: rowHeight,
                            left: 0,
                            right: 0,
                          }
                        : undefined
                    }
                  >
                    {summary(t)}
                  </div>
                ))}
              </div>
              {!filteredTasks.length && (
                <p>No tasks match the selected projects and filters.</p>
              )}
            </div>
          )}
          {mode === "list" && preferences.listLayout === "table" && (
            <div className="workspace-table-scroll">
              <table className="workspace-table">
                <caption>Tasks in the selected projects</caption>
                <thead><tr>{preferences.columns.map(column => <th key={column} scope="col" aria-sort={column === preferences.sortBy ? (preferences.sortDirection === 'asc' ? 'ascending' : 'descending') : undefined}>
                  {column === 'projects' ? 'Projects and status' : <button onClick={() => updatePreferences({ ...preferences, sortBy: column, sortDirection: preferences.sortBy === column && preferences.sortDirection === 'asc' ? 'desc' : 'asc' })}>
                    {{ title: 'Title', due_date: 'Due date', priority: 'Priority' }[column]}
                    {preferences.sortBy === column ? (preferences.sortDirection === 'asc' ? ' ↑' : ' ↓') : ''}
                  </button>}
                </th>)}</tr></thead>
                <tbody>{filteredTasks.map(t => <tr key={t.id}>{preferences.columns.map(column => <td key={column}>
                  {column === 'title' ? <button disabled={busy} onClick={() => editDialog(t)}>{t.title}</button> :
                    column === 'due_date' ? t.due_date?.slice(0, 10) || 'No date' :
                    column === 'priority' ? t.priority :
                    data!.contexts.filter(c => c.task_id === t.id && active.some(b => b.id === c.board_id) && (boards.find(b => b.id === c.board_id)?.project_id !== null || unassigned(t.id))).map(c => <button key={c.board_id} onClick={() => setOpenContext({ task: t.id, board: c.board_id })}>{name(boards.find(b => b.id === c.board_id)!)}: {statusLabels[c.status]}</button>)}
                </td>)}</tr>)}</tbody>
              </table>
              {!filteredTasks.length && <p>No tasks match the selected projects and filters.</p>}
            </div>
          )}
          {mode === "calendar" && (
            <div className="workspace-calendar" aria-label="Task calendar">
              <div className="workspace-toolbar">
                <button
                  onClick={() =>
                    setMonth(
                      new Date(month.getFullYear(), month.getMonth() - 1, 1),
                    )
                  }
                >
                  Previous month
                </button>
                <h2>
                  {month.toLocaleDateString(undefined, {
                    month: "long",
                    year: "numeric",
                  })}
                </h2>
                <button
                  onClick={() =>
                    setMonth(
                      new Date(month.getFullYear(), month.getMonth() + 1, 1),
                    )
                  }
                >
                  Next month
                </button>
              </div>
              <div className="workspace-calendar-grid">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(
                  (day) => (
                    <strong key={day}>{day}</strong>
                  ),
                )}
                {Array.from(
                  { length: 42 },
                  (_, i) =>
                    new Date(
                      month.getFullYear(),
                      month.getMonth(),
                      i - month.getDay() + 1,
                    ),
                ).map((day) => (
                  <section
                    key={dateKey(day)}
                    className={
                      day.getMonth() === month.getMonth() ? "" : "outside-month"
                    }
                    aria-label={dateKey(day)}
                  >
                    <h3>{day.getDate()}</h3>
                    <button
                      disabled={busy}
                      onClick={() =>
                        editDialog(
                          undefined,
                          undefined,
                          undefined,
                          dateKey(day),
                        )
                      }
                      aria-label={`Create task due ${dateKey(day)}`}
                    >
                      Add task
                    </button>
                    {filteredTasks
                      .filter((t) => t.due_date?.slice(0, 10) === dateKey(day))
                      .map((t) => (
                        <React.Fragment key={t.id}>{summary(t)}</React.Fragment>
                      ))}
                  </section>
                ))}
              </div>
              <section>
                <h2>No due date</h2>
                {filteredTasks
                  .filter((t) => !t.due_date)
                  .map((t) => (
                    <React.Fragment key={t.id}>{summary(t)}</React.Fragment>
                  ))}
              </section>
            </div>
          )}
        </>
      )}
      {openContext &&
        !dialog &&
        data?.contexts
          .filter(
            (c) =>
              c.task_id === openContext.task &&
              c.board_id === openContext.board,
          )
          .map((c) => (
            <Modal
              key={`${c.task_id}:${c.board_id}`}
              title={`${task(c).title}: ${name(boards.find((b) => b.id === c.board_id)!)}`}
              close={close}
            >
              {card(c)}
              <button onClick={close}>Close</button>
            </Modal>
          ))}
      {(dialog || openContext) && error && (
        <div role="alert" className="workspace-dialog-error">
          {error}
        </div>
      )}
      {dialog && <div className={busy ? "workspace-saving" : ""}>{dialog}</div>}
    </section>
  );
}
