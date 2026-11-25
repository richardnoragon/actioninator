import { Suspense, lazy, useEffect, useState } from "react";
import "./App.css";
import { InterfaceSettings, PreferencesProvider, WindowPreferences } from "./interface/Preferences";
import { AssistanceProvider } from "./help/Assistance";
import { CalendarProvider } from "./components/calendar/CalendarContext";
import {
  markStartupPhase,
  measureStartupPhase,
} from "./services/startupMetrics";

const CalendarWorkspace = lazy(() => import("./components/calendar/CalendarWorkspace"));
const Search = lazy(() =>
  import("./components/search/Search").then((module) => ({
    default: module.Search,
  })),
);
const ReminderInbox = lazy(() => import('./components/reminders/ReminderManager').then(m => ({default:m.ReminderManager})));
const Library = lazy(() => import('./components/library/Library'));
const TaskWorkspace = lazy(() => import("./components/tasks/TaskWorkspace"));

type View = "calendar" | "tasks" | "search" | "library";

function App(): JSX.Element {
  const renderLoadingState = (message: string): JSX.Element => (
    <div className="loading-container">
      <p>{message}</p>
    </div>
  );

  const [currentView, setCurrentView] = useState<View>("tasks");
  const [focusDate,setFocusDate] = useState<string>();
  const [focusNoteId,setFocusNoteId] = useState<number>();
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
          <CalendarWorkspace focusDate={focusDate} />
        </Suspense>
      );
    }

    if (currentView === 'library') return <Suspense fallback={renderLoadingState('Loading library...')}><Library focusNoteId={focusNoteId} /></Suspense>;
    if (currentView === "search") {
      return (
        <Suspense fallback={renderLoadingState("Loading search view...")}>
          <Search onSelect={result => {
            if(result.itemType === 'EVENT') {setFocusDate(result.date);setCurrentView('calendar');}
            else if(result.itemType === 'NOTE') {setFocusNoteId(result.id);setCurrentView('library');}
            else setCurrentView('tasks');
          }} />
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
    <PreferencesProvider>
      <WindowPreferences />
      <CalendarProvider>
      <AssistanceProvider navigate={setCurrentView} currentView={currentView}>
        <div className="app">
          <div className="app-header">
            <InterfaceSettings />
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
              <button className={currentView === 'library' ? 'active' : ''} onClick={() => setCurrentView('library')}>Library</button>
            </div>
          </div>

          {renderCurrentView()}
          <Suspense fallback={null}><ReminderInbox /></Suspense>
        </div>
      </AssistanceProvider>
    </CalendarProvider>
    </PreferencesProvider>
  );
}

export default App;
