import { Suspense, lazy, useEffect, useState } from "react";
import "./App.css";
import { AssistanceProvider } from "./help/Assistance";
import { CalendarProvider } from "./components/calendar/CalendarContext";
import {
  markStartupPhase,
  measureStartupPhase,
} from "./services/startupMetrics";

const Calendar = lazy(() => import("./components/calendar/Calendar"));
const CalendarControls = lazy(
  () => import("./components/calendar/CalendarControls"),
);
const Search = lazy(() =>
  import("./components/search/Search").then((module) => ({
    default: module.Search,
  })),
);
const TaskWorkspace = lazy(() => import("./components/tasks/TaskWorkspace"));

type View = "calendar" | "tasks" | "search";

function App(): JSX.Element {
  const renderLoadingState = (message: string): JSX.Element => (
    <div className="loading-container">
      <p>{message}</p>
    </div>
  );

  const [currentView, setCurrentView] = useState<View>("tasks");
  useEffect(() => {
    markStartupPhase("app_bootstrap_start");
    markStartupPhase("app_shell_rendered");
    measureStartupPhase(
      "startup_shell_ready",
      "app_bootstrap_start",
      "app_shell_rendered",
    );
  }, []);

  const renderCurrentView = (): JSX.Element => {
    if (currentView === "calendar") {
      return (
        <Suspense fallback={renderLoadingState("Loading calendar view...")}>
          <>
            <CalendarControls />
            <Calendar />
          </>
        </Suspense>
      );
    }

    if (currentView === "search") {
      return (
        <Suspense fallback={renderLoadingState("Loading search view...")}>
          <Search />
        </Suspense>
      );
    }

    return (
      <Suspense fallback={renderLoadingState("Loading tasks view...")}>
        <TaskWorkspace />
      </Suspense>
    );
  };

  return (
    <CalendarProvider>
      <AssistanceProvider navigate={setCurrentView} currentView={currentView}>
        <div className="app">
          <div className="app-header">
            <div className="view-selector">
              <button
                className={currentView === "calendar" ? "active" : ""}
                onClick={() => setCurrentView("calendar")}
              >
                Calendar
              </button>
              <button
                data-help="tasks-navigation"
                className={currentView === "tasks" ? "active" : ""}
                onClick={() => setCurrentView("tasks")}
              >
                Tasks
              </button>
              <button
                className={currentView === "search" ? "active" : ""}
                onClick={() => setCurrentView("search")}
              >
                Search
              </button>
            </div>
          </div>

          {renderCurrentView()}
        </div>
      </AssistanceProvider>
    </CalendarProvider>
  );
}

export default App;
