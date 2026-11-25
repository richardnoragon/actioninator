# Actioninator user guide

Actioninator keeps task and project data on your computer. Start with
[Tasks and projects](docs/user/task_projects.md) for the complete delivered workflows.

## Installation and first use

A certified public installer is not recorded yet. Developers/testers can build the
Linux desktop app through [the setup guide](docs/process/dev_environment_setup.md).
The Docker verification command runs disposable headless tests; it is not an installer.

Open Tasks, create a project and create a task. Use Add to project to attach an existing
task to another project, choosing its initial status there. Switch between Status board,
Project board, Task list and Task calendar. The project picker controls what you see.

## Onboarding and in-app help

The first launch offers a skippable introduction, guided real forms and a read-only
example. Replay these from Help. Feature Tour highlights actual controls; Guided Tasks
opens ordinary project/task/membership forms and waits for your saved changes.

Use F1 for screen help after closing an active editing dialog, or Ctrl+Shift+P to find
an action. Search Help finds local articles by task/project keywords. Troubleshooting
suggests safe visibility, status, retry and recovery checks. The sample changes only
its own displayed state and never writes to your project database. Tips are opt-in.

## Managing content

Shared task details update every project appearance. A project's status card changes
only that project's membership. The project's own manual status label is separate from
its calculated completion percentage. Remove from project preserves the task; Delete
everywhere deletes it after confirmation. See the detailed task/project guide before
deleting columns or projects with tasks.

Search locates shared tasks, events and notes through the connected backend. Calendar
has registered event read/write commands. Advanced historical modules are not all
certified in the current desktop runtime.

## Calendar navigation and saving

Open Calendar and choose Month, Week, Day or Agenda. Previous and Next move by the
selected view's interval; Agenda moves one week. Today returns to the current date.
Events load for the displayed date range, including adjacent dates in a month grid.

If saving fails, the editor keeps your draft so you can retry. While saving, the form
is disabled to avoid duplicate submissions. If the save succeeds but refreshing fails,
the saved event stays visible and Retry loading events requests the range again.
For a repeating event, choose a named series timezone (initially your computer's
zone). Start and End are interpreted in that zone. Choose how nonexistent and repeated
local times are handled, then choose elapsed duration or local start/end times. These
choices are stored with the series. Monthly dates missing from a month use its last day;
a January 31 series therefore uses February 28/29 and returns to March 31.

Click a recurring occurrence to cancel or modify that occurrence. Its original identity
is retained when it moves, so later edits address the same occurrence. Occurrence edits
show times in your computer's timezone. Saving a series and its rule is one transaction;
a failed save retains the editor draft.

## Library, linked content and reminders

Library contains Notes, Categories, Participants, Time tracking, Holiday feeds and
Content transfer. Write notes in Markdown. Existing task details expose Notes, reminder
and timer; these attach to the shared task, independently of project membership/status.
Event and occurrence details expose notes, a single scheduled reminder, a timer and
participant links. On recurring events, notes, timers and participants attach to the series
identity rather than creating separate records per occurrence. Manage people in Library,
then link or unlink them from the event.

The in-app reminder inbox polls while Actioninator is running. Due reminders remain
pending across restart until dismissed. A recurring event's reminder editor schedules
one reminder; it does not automatically create a reminder for every occurrence. Task
reminders let you choose an explicit time rather than infer a clock time from a due date.

One timer runs at a time. Time tracking supports manual, task, event and category targets;
Library displays the timer and reports. Timer changes do not change project statuses.
The overall completed-task count in Library remains deferred.

Search spans shared tasks, events and notes. Task status filters match explicit project
memberships; notes/events use their content index. Selecting an event opens its calendar
date, selecting a note opens Library, and selecting a task opens Tasks. Results are bounded
to 200 in the UI; refine the domain or filters for more specific matches.

Holiday feeds support explicit all-day dates and UTC event times. Recurring or named-zone
ICS feeds are rejected with an error. A failed sync preserves previously imported events;
hiding a feed changes its calendar visibility, and deleting it removes only its own events.

## Import and export

Content transfer exports notes/categories as JSON and adds validated imports, skipping
identical content. It excludes task/event records, relationships, reminders and time entries.
Participants support CSV transfer. Holiday feeds use the limited ICS subset described above.
A whole task/project database import/export workflow is not part of this integration.

## Backup and recovery

The active database is `calendar_todo.db` in the application's user data directory.
On Linux this follows `XDG_DATA_HOME` (normally the user's `.local/share`) and the
existing `dev/calendar/todo` project-directory configuration. Migration reports record
the exact backup path; verified pre-project upgrade backups sit next to the database.
Automatic upgrade backup is not a scheduled ongoing backup service.

For an ordinary manual file backup, fully close the application first and preserve
the database plus any associated SQLite sidecar files. Keep backups in a private
location. For upgrade recovery retain the current files, restore the verified backup
with the matching earlier application version, then reopen. Restoring an older backup
loses later edits. Do not restore into a running app or share a private database in issues.

## Help and problem reports

Consult [FAQ](FAQ.md), [help framework and current availability](help_outline.md),
[release notes](CHANGELOG.md) and [security reporting](SECURITY.md). Include your platform,
steps and sanitized error text in ordinary defect reports. Native accessibility and
installation-package acceptance remain open release work.

## Interface preferences

Open **Tools → Interface…** to customize the interface. Changes save automatically
on this device and do not change tasks or projects.

- Choose Light, Dark, or System. System follows your operating system appearance.
- English is the currently supported interface language.
- Choose Cards or Table for the task list. Table columns can be hidden and reordered;
  Title always stays visible. Set the sort field and direction here, or click a
  sortable table heading to reverse its order. These choices are remembered.
- Enable **Remember window size and location** in the desktop app. Moving/resizing
  saves the normal window geometry, restored at the next launch. Width and height
  can also be entered in logical pixels. A window from a disconnected monitor is
  centered on an available monitor. Browser previews cannot move or resize their host window.
- **Export settings** downloads a JSON file. **Import settings** validates a matching
  Actioninator settings file before applying it. Imported window geometry takes effect
  at the next desktop launch. This file contains only interface preferences, not task data.

CPU and drive limits and their notifications are outside this project's scope.

## Developer testing package and sample data

The Linux x86_64 Docker testing package includes its image archive and launcher.
Extract the complete folder and run `./launch.sh` from an X11/XWayland desktop with
Docker, `xauth`, and `flock` available. The launcher loads the image automatically.
No Git checkout, compiler, registry login, or source build is required on the tester's machine.

The testing image enables `ACTIONINATOR_SAMPLE_DATA=1`. A fresh, isolated profile at
`~/.local/share/actioninator-developer-test/profile` receives 3 projects, 18 tasks,
4 calendar events, 3 categories, 3 linked notes, 2 fictional participants, and a completed
time entry. Dates are relative to the initial launch. Samples include overdue/undated
tasks, unassigned tasks, a custom Review column and shared tasks with independent status.
Existing content is never replaced or merged with samples, and subsequent edits persist.

For another fresh dataset, use `ACTIONINATOR_TEST_PROFILE=/absolute/new/folder ./launch.sh`.
The regular application does not seed data unless that environment flag is explicitly enabled.
See the package's `README.txt`, `manifest.json`, and `verification.log` for its exact contents.
