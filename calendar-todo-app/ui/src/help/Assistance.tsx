import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import catalog from "./content.json";
import gplText from "./gpl-3.0.txt?raw";
import "./Assistance.css";
type View = "tasks" | "calendar" | "search" | "library";
type Facts = {
  loaded: boolean;
  projects: number;
  tasks: number;
  memberships: number;
};
const emptyFacts: Facts = {
  loaded: false,
  projects: 0,
  tasks: 0,
  memberships: 0,
};
type Guide = "project" | "task" | "membership";
interface Assistance {
  openHelp: (id?: string) => void;
  guide: (id: Guide) => void;
  updateFacts: (facts: Facts) => void;
}
const defaults: Assistance = {
  openHelp: () => {},
  guide: () => {},
  updateFacts: () => {},
};
const Context = createContext<Assistance>(defaults);
export const useAssistance = () => useContext(Context);
export function searchHelp(query: string) {
  const words = query
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .split(/\s+/)
    .filter(
      (x) =>
        x &&
        !["a", "an", "the", "how", "do", "i", "to", "in", "my"].includes(x),
    )
    .map((x) => x.replace(/s$/, ""));
  return catalog.filter((t) => {
    const hay = [t.title, t.description, ...t.keywords, ...t.body]
      .join(" ")
      .toLowerCase();
    return words.every((word) => hay.includes(word));
  });
}
function Dialog({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement;
    ref.current?.querySelector<HTMLElement>("input,button,a[href]")?.focus();
    return () => {
      if (before?.isConnected) before.focus();
      else document.getElementById("assistance-menu")?.focus();
    };
  }, []);
  return (
    <div className="assistance-overlay">
      <div
        ref={ref}
        className="assistance-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            close();
          }
          if (e.key === "Tab") {
            const nodes = Array.from(
              ref.current?.querySelectorAll<HTMLElement>(
                "button:not(:disabled),input:not(:disabled),select:not(:disabled),a[href]",
              ) || [],
            );
            if (e.shiftKey && document.activeElement === nodes[0]) {
              e.preventDefault();
              nodes[nodes.length - 1]?.focus();
            } else if (
              !e.shiftKey &&
              document.activeElement === nodes[nodes.length - 1]
            ) {
              e.preventDefault();
              nodes[0]?.focus();
            }
          }
        }}
      >
        <header>
          <h2>{title}</h2>
          <button onClick={close}>Close help</button>
        </header>
        {children}
      </div>
    </div>
  );
}
const tourSteps = [
  {
    selector: '[data-help="task-mode"]',
    title: "Choose a way to view work",
    text: "Status board tracks each project’s progress; Project board groups its tasks. List and calendar show shared tasks once.",
  },
  {
    selector: '[data-help="create-project"]',
    title: "Create a project",
    text: "Projects have independent task statuses and a manual project label. Creating a project never duplicates shared tasks.",
  },
  {
    selector: '[data-help="create-task"]',
    title: "Create or add tasks",
    text: "Create a task here, then use Add to project on its card to choose another membership’s initial status.",
  },
  {
    selector: '[data-help="project-picker"]',
    title: "Choose projects to show",
    text: "The project list changes visibility, not membership. Unassigned tasks remain available.",
  },
  {
    selector: '[data-help="task-search"]',
    title: "Find work",
    text: "Search titles and descriptions, then choose a project-specific status badge. Help is available through F1 and the header.",
  },
];
export function AssistanceProvider({
  children,
  navigate,
  currentView,
}: {
  children: React.ReactNode;
  navigate: (v: View) => void;
  currentView: View;
}) {
  const [panel, setPanel] = useState<
    "welcome" | "help" | "palette" | "demo" | null
  >(() => {
    try {
      return localStorage.getItem("actioninator-onboarding-v1")
        ? null
        : "welcome";
    } catch {
      return "welcome";
    }
  });
  const [topic, setTopic] = useState("getting-started"),
    [query, setQuery] = useState(""),
    [menu, setMenu] = useState(false),
    [welcomeStep, setWelcomeStep] = useState(0);
  const [tour, setTour] = useState<number | null>(null),
    [target, setTarget] = useState<DOMRect | null>(null);
  const [guide, setGuide] = useState<Guide | null>(null),
    [guideStage, setGuideStage] = useState(0),
    [facts, setFacts] = useState<Facts>(emptyFacts);
  useEffect(() => {
    document.body.classList.toggle("assistance-guiding", guide !== null);
    return () => document.body.classList.remove("assistance-guiding");
  }, [guide]);
  const baseline = useRef<Facts>(emptyFacts),
    [notice, setNotice] = useState(""),
    [demoDone, setDemoDone] = useState(false);
  const [tip, setTip] = useState(false);
  const updateFacts = useCallback(
    (next: Facts) =>
      setFacts((prior) =>
        JSON.stringify(prior) === JSON.stringify(next) ? prior : next,
      ),
    [],
  );
  const finishWelcome = () => {
    try {
      localStorage.setItem("actioninator-onboarding-v1", "complete");
    } catch {}
    setPanel(null);
  };
  const close = () => {
    if (panel === "welcome") finishWelcome();
    else setPanel(null);
    setMenu(false);
  };
  const openHelp = (id = "getting-started") => {
    setTopic(id);
    setQuery("");
    setPanel("help");
    setMenu(false);
    setTour(null);
  };
  const waitTarget = async (selector: string) => {
    navigate("tasks");
    for (let i = 0; i < 100; i++) {
      const el = Array.from(
        document.querySelectorAll<HTMLElement>(selector),
      ).find(
        (node) => !("disabled" in node && (node as HTMLButtonElement).disabled),
      );
      if (el) return el;
      await new Promise((resolve) => setTimeout(resolve, 40));
    }
    setNotice(
      "The requested control is unavailable. Wait for loading, or create a project and task before adding membership.",
    );
    return null;
  };
  const runAction = async (action: string) => {
    if (panel === "welcome") finishWelcome();
    else setPanel(null);
    setMenu(false);
    if (action === "search") {
      navigate("search");
      return;
    }
    const selector =
      action === "project"
        ? '[data-help="create-project"]'
        : action === "task"
          ? '[data-help="create-task"]'
          : action === "membership"
            ? '[data-help="add-membership"]'
            : '[data-help="task-mode"]';
    const el = await waitTarget(selector);
    if (!el) return;
    if (action === "list" || action === "calendar") {
      const select = el as HTMLSelectElement;
      const setter = Object.getOwnPropertyDescriptor(
        HTMLSelectElement.prototype,
        "value",
      )!.set!;
      setter.call(select, action);
      select.dispatchEvent(new Event("change", { bubbles: true }));
      el.focus();
    } else {
      el.click();
    }
  };
  const startGuide = (id: Guide) => {
    if (panel === "welcome") finishWelcome();
    else setPanel(null);
    setMenu(false);
    setTour(null);
    setGuide(id);
    setGuideStage(0);
    navigate("tasks");
  };
  const startTour = () => {
    if (panel === "welcome") finishWelcome();
    else setPanel(null);
    setMenu(false);
    setGuide(null);
    navigate("tasks");
    setTour(0);
  };
  useEffect(() => {
    if (tour === null) {
      setTarget(null);
      return;
    }
    let active = true,
      element: HTMLElement | null = null;
    const refresh = () => {
      if (element) setTarget(element.getBoundingClientRect());
    };
    void waitTarget(tourSteps[tour].selector).then((el) => {
      if (!active || !el) return;
      element = el;
      el.classList.add("assistance-highlight");
      el.scrollIntoView?.({ block: "center", behavior: "smooth" });
      refresh();
    });
    window.addEventListener("resize", refresh);
    window.addEventListener("scroll", refresh, true);
    return () => {
      active = false;
      element?.classList.remove("assistance-highlight");
      window.removeEventListener("resize", refresh);
      window.removeEventListener("scroll", refresh, true);
    };
  }, [tour]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const otherDialog = document.querySelector(
        '[role="dialog"]:not(.assistance-dialog)',
      );
      if (e.key === "F1") {
        e.preventDefault();
        if (otherDialog)
          setNotice(
            "Finish or cancel the editing dialog before opening screen help.",
          );
        else openHelp(currentView === "tasks" ? "projects" : "search");
      }
      if (
        e.ctrlKey &&
        e.shiftKey &&
        e.key.toLowerCase() === "p" &&
        !otherDialog
      ) {
        e.preventDefault();
        setTour(null);
        setPanel("palette");
        setQuery("");
        setMenu(false);
      }
      if (e.key === "Escape") {
        setMenu(false);
        if (tour !== null) setTour(null);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [currentView, tour]);
  useEffect(() => {
    if (!guide || guideStage !== 1) return;
    const changed =
      guide === "project"
        ? facts.projects > baseline.current.projects
        : guide === "task"
          ? facts.tasks > baseline.current.tasks
          : facts.memberships > baseline.current.memberships;
    if (changed) setGuideStage(2);
  }, [facts, guide, guideStage]);
  const current = catalog.find((t) => t.id === topic) || catalog[0];
  const actions = [
    { id: "project", label: "Create project" },
    { id: "task", label: "Create task" },
    { id: "list", label: "Open task list" },
    { id: "calendar", label: "Open task calendar" },
    { id: "search", label: "Open shared search" },
  ];
  const assistanceMenu = [
    ["Getting Started", "getting-started"],
    ["User Guide", "projects"],
    ["Search Help", ""],
    ["Troubleshooting", "recovery"],
    ["Keyboard Shortcuts", "shortcuts"],
    ["Release Notes", "releases"],
    ["Report Problem", "report"],
    ["About", "about"],
  ];
  const canGuide =
    facts.loaded &&
    (guide !== "membership" || (facts.projects > 0 && facts.tasks > 0));
  return (
    <Context.Provider value={{ openHelp, guide: startGuide, updateFacts }}>
      {children}
      <div className="assistance-launcher">
        <button
          id="assistance-menu"
          aria-expanded={menu}
          aria-controls="assistance-navigation"
          onClick={() => setMenu(!menu)}
        >
          Help
        </button>
        {menu && (
          <nav id="assistance-navigation" aria-label="Help navigation">
            {assistanceMenu.slice(0, 1).map(([label, id]) => (
              <button key={label} onClick={() => openHelp(id)}>
                {label}
              </button>
            ))}
            <button onClick={startTour}>Feature Tour</button>
            <button
              onClick={() => {
                setGuide("project");
                setGuideStage(0);
                setPanel(null);
                setMenu(false);
                navigate("tasks");
              }}
            >
              Guided Tasks
            </button>
            {assistanceMenu.slice(1).map(([label, id]) => (
              <button key={label} onClick={() => openHelp(id)}>
                {label}
              </button>
            ))}
            <button
              onClick={() => {
                setPanel("welcome");
                setWelcomeStep(0);
                setMenu(false);
              }}
            >
              Replay introduction
            </button>
            <button
              onClick={() => {
                setPanel("demo");
                setMenu(false);
              }}
            >
              Try read-only sample
            </button>
            <button
              onClick={() => {
                setPanel("palette");
                setQuery("");
                setMenu(false);
              }}
            >
              Find an action
            </button>
          </nav>
        )}
      </div>
      <div role="status" aria-live="polite" className="assistance-announcement">
        {notice}
      </div>
      {panel === "welcome" && (
        <Dialog title="Welcome to Actioninator" close={finishWelcome}>
          <p>Step {welcomeStep + 1} of 3</p>
          {welcomeStep === 0 ? (
            <>
              <p>
                Keep task details shared while tracking independent progress in
                each project.
              </p>
              <p>
                Guidance is optional. You can replay it from Help at any time.
              </p>
              <button onClick={() => setPanel("demo")}>
                Explore a read-only example
              </button>
            </>
          ) : welcomeStep === 1 ? (
            <>
              <p>
                Create a project, create a task, then add it to a project.
                Existing data stays as it is until you save a real action.
              </p>
              <button onClick={() => startGuide("project")}>
                Guide me through a project
              </button>
              <button onClick={() => startGuide("task")}>
                Guide me through a task
              </button>
            </>
          ) : (
            <>
              <p>
                Find your task using the view selector and project list. Open
                Help or press F1 whenever you need instructions.
              </p>
              <button onClick={startTour}>Take the feature tour</button>
            </>
          )}
          {welcomeStep > 0 && (
            <button onClick={() => setWelcomeStep(welcomeStep - 1)}>
              Back
            </button>
          )}
          {welcomeStep < 2 ? (
            <button onClick={() => setWelcomeStep(welcomeStep + 1)}>
              Next
            </button>
          ) : (
            <button onClick={finishWelcome}>Finish introduction</button>
          )}
          <button onClick={finishWelcome}>Skip introduction</button>
        </Dialog>
      )}
      {panel === "demo" && (
        <Dialog title="Read-only project example" close={close}>
          <p>
            This sample lives only in help. It never creates tasks or projects
            in your database.
          </p>
          <h3>Shared task: Prepare a project brief</h3>
          <p>Alpha: {demoDone ? "Done" : "To Do"}</p>
          <p>Beta: In Progress</p>
          <button onClick={() => setDemoDone(!demoDone)}>
            {demoDone ? "Reopen in Alpha" : "Complete in Alpha"}
          </button>
          <p>
            The other project keeps its independent status. Shared details still
            describe one task.
          </p>
          <button onClick={() => startGuide("project")}>
            Start a real project with guidance
          </button>
          <button onClick={() => openHelp("projects")}>
            Learn about projects
          </button>
        </Dialog>
      )}
      {panel === "help" && (
        <Dialog title="Actioninator help" close={close}>
          <label>
            Search help
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Try add task, copy status, or backup"
            />
          </label>
          <div className="assistance-articles">
            <nav aria-label="Help articles">
              {searchHelp(query).map((t) => (
                <button
                  key={t.id}
                  aria-current={current.id === t.id ? "page" : undefined}
                  onClick={() => setTopic(t.id)}
                >
                  <strong>{t.title}</strong>
                  <small>{t.category}</small>
                </button>
              ))}
              {!searchHelp(query).length && (
                <p>No help matches. Try task, project, status or recovery.</p>
              )}
            </nav>
            <article>
              <h3>{current.title}</h3>
              <p>{current.description}</p>
              {current.body.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
              {current.id === "getting-started" && (
                <>
                  <button onClick={() => startGuide("project")}>
                    Guide: create project
                  </button>
                  <button onClick={() => startGuide("task")}>
                    Guide: create task
                  </button>
                </>
              )}
              {current.id === "membership" && (
                <button onClick={() => startGuide("membership")}>
                  Guide: add membership
                </button>
              )}
              {current.id === "recovery" && (
                <Troubleshooter runAction={runAction} openHelp={openHelp} />
              )}
              <p>Related topics</p>
              {current.related.map((id) => (
                <button
                  key={id}
                  onClick={() => {
                    setTopic(id);
                    setQuery("");
                  }}
                >
                  {catalog.find((t) => t.id === id)?.title}
                </button>
              ))}
              {current.id === "about" && (
                <details>
                  <summary>Full GNU GPL version 3 license</summary>
                  <pre className="assistance-license">{gplText}</pre>
                </details>
              )}
              {current.id === "about" && (
                <label>
                  <input
                    type="checkbox"
                    checked={tip}
                    onChange={(e) => setTip(e.target.checked)}
                  />
                  Show a helpful tip
                </label>
              )}
            </article>
          </div>
        </Dialog>
      )}
      {panel === "palette" && (
        <Dialog title="Find an action" close={close}>
          <label>
            Action search
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  const first = actions.find((a) =>
                    a.label.toLowerCase().includes(query.toLowerCase()),
                  );
                  if (first) void runAction(first.id);
                }
              }}
            />
          </label>
          {actions
            .filter((a) => a.label.toLowerCase().includes(query.toLowerCase()))
            .map((a) => (
              <button key={a.id} onClick={() => void runAction(a.id)}>
                {a.label}
              </button>
            ))}
          <button onClick={startTour}>Start feature tour</button>
          <button onClick={() => openHelp()}>Open user guide</button>
        </Dialog>
      )}
      {tour !== null && (
        <>
          {target && (
            <div
              className="assistance-spotlight"
              aria-hidden="true"
              style={{
                left: target.left - 5,
                top: target.top - 5,
                width: target.width + 10,
                height: target.height + 10,
              }}
            />
          )}
          <aside className="assistance-coach" aria-label="Feature tour">
            <h2>{tourSteps[tour].title}</h2>
            <p>{tourSteps[tour].text}</p>
            <p>
              Step {tour + 1} of {tourSteps.length}
            </p>
            {tour > 0 && (
              <button onClick={() => setTour(tour - 1)}>
                Previous tour step
              </button>
            )}
            {tour < tourSteps.length - 1 ? (
              <button onClick={() => setTour(tour + 1)}>Next tour step</button>
            ) : (
              <button onClick={() => setTour(null)}>Finish tour</button>
            )}
            <button onClick={() => setTour(null)}>Close tour</button>
          </aside>
        </>
      )}
      {guide && (
        <aside
          className="assistance-coach assistance-guide"
          aria-label="Guided task"
        >
          <h2>
            {guide === "project"
              ? "Create a project"
              : guide === "task"
                ? "Create a task"
                : "Add a project membership"}
          </h2>
          <label>
            Choose a guide
            <select
              value={guide}
              onChange={(e) => {
                setGuide(e.target.value as Guide);
                setGuideStage(0);
              }}
            >
              <option value="project">Create project</option>
              <option value="task">Create task</option>
              <option value="membership">Add membership</option>
            </select>
          </label>
          {guideStage === 0 ? (
            <>
              <p>
                {canGuide
                  ? "The guide opens the real form. Enter your values and save; it never saves on your behalf."
                  : "Wait for the workspace to load. Membership guidance needs at least one project and task."}
              </p>
              <button
                disabled={!canGuide}
                onClick={() => {
                  baseline.current = facts;
                  setGuideStage(1);
                  void runAction(guide);
                }}
              >
                Open the form
              </button>
            </>
          ) : guideStage === 1 ? (
            <p>
              Complete the form and save, or cancel it to keep data unchanged.
              The guide confirms completion after the saved data arrives.
            </p>
          ) : (
            <>
              <p role="status">
                Guided task completed: the saved workspace confirms your change.
              </p>
              <button
                onClick={() =>
                  openHelp(
                    guide === "membership" ? "membership" : "getting-started",
                  )
                }
              >
                Related instructions
              </button>
            </>
          )}
          <button
            onClick={() => {
              setGuide(null);
              setGuideStage(0);
            }}
          >
            Close guide
          </button>
        </aside>
      )}
      {tip && panel !== "help" && (
        <aside className="assistance-tip">
          <p>
            Tip: adding a task to another project keeps its source status
            independent.
          </p>
          <button onClick={() => setTip(false)}>Dismiss tip</button>
        </aside>
      )}
    </Context.Provider>
  );
}
function Troubleshooter({
  runAction,
  openHelp,
}: {
  runAction: (id: string) => Promise<void>;
  openHelp: (id: string) => void;
}) {
  const [symptom, setSymptom] = useState("missing");
  return (
    <section aria-label="Troubleshooting assistant">
      <h4>Choose a symptom</h4>
      <label>
        Problem
        <select value={symptom} onChange={(e) => setSymptom(e.target.value)}>
          <option value="missing">I cannot find a task</option>
          <option value="save">A save or load failed</option>
          <option value="status">Project status looks wrong</option>
          <option value="upgrade">An upgrade failed</option>
        </select>
      </label>
      {symptom === "missing" ? (
        <>
          <p>
            Check selected projects, clear filters, then check Unassigned. A
            different project may show a different status.
          </p>
          <button onClick={() => void runAction("list")}>Open task list</button>
        </>
      ) : symptom === "save" ? (
        <p>
          Keep your input. Review the error and available storage, then retry.
          If data changed, review the refreshed workspace. Browser-only
          development needs the native backend.
        </p>
      ) : symptom === "status" ? (
        <>
          <p>
            Check the card’s project label and the column mapping. Manual
            project labels and calculated completion describe different things.
          </p>
          <button onClick={() => openHelp("columns")}>
            Explain status mappings
          </button>
        </>
      ) : (
        <>
          <p>
            Close the application and preserve current data. Review the verified
            upgrade backup before attempting recovery; do not replace a live
            database.
          </p>
          <button onClick={() => openHelp("backup")}>
            Backup and recovery instructions
          </button>
        </>
      )}
    </section>
  );
}
