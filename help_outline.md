# Actioninator user assistance framework

Updated: 2026-11-10. This is the project-specific implementation of the supplied
`Project Documents Templates/help_outline.md`, adapted to tasks/projects rather than
unrelated book libraries, file hashing or NAS workflows.

## Shared help menu

The header Help control contains Getting Started, Feature Tour, Guided Tasks, User
Guide, Search Help, Troubleshooting, Keyboard Shortcuts, Release Notes, Report Problem
and About. Replay introduction, Try read-only sample and Find an action are also
available. Help is local; it does not contact an external AI or send reports automatically.

## Implemented layers

| Template layer | Actioninator implementation |
| --- | --- |
| First launch/welcome | Three skippable orientation steps, completion stored locally, replay from Help. |
| Interactive tour | Highlights actual view, create-project/task, project-picker and search controls; previous/next/finish/close. |
| Context help | Help for tasks, error recovery help, F1 screen guidance and related articles. |
| Smart empty states | Real create actions plus first-project guidance and learning links. |
| Inline explanation | Tooltips, project/status labels, destination/default explanations and confirmation text. |
| Command palette | Ctrl+Shift+P and Find an action search real supported navigation/create actions. |
| Searchable knowledge base | Offline title/description/keyword/body search, common task/project synonyms and related topics. |
| Guided tasks | Project/task creation and membership guidance opens real forms and waits for saved snapshot evidence. |
| Troubleshooting assistant | Symptom-specific visibility, save, status and upgrade advice with safe navigation/help actions. |
| Advanced/learning concepts | Separate shared-task/project status, defaults, progress, backup and feature-availability articles. |
| Discovery tips | Explicitly opt-in helpful tip, dismissible; no repeated timed interruption. |
| Demo | Isolated read-only sample shows different Alpha/Beta status; never writes to the real workspace. |

## Article structure and maintenance

The runtime catalog is
[content.json](calendar-todo-app/ui/src/help/content.json). Every article has an ID,
title, category, description, keywords, body and related article IDs. The matching
[Markdown help library](docs/help/README.md) follows Getting Started, Core Concepts,
Common Tasks, Advanced Features, Troubleshooting, Reference and Release Notes.
The documentation validator checks parity so active help does not drift between app
and repository. Update both representations together using the sync tool.

The [user guide](USER_GUIDE.md) and [task/project guide](docs/user/task_projects.md)
provide longer workflows; [FAQ](FAQ.md) covers common confusion. About includes the
full GPL version 3 license text. Report Problem explains sanitized reporting and the
private security/conduct contact without automatically sending anything.

## Behavior and accessibility contract

Onboarding and tours do not create user data. Guidance opens an ordinary real form;
the user controls save/cancel and completion is confirmed from persisted workspace
facts. Tours can be closed and replayed. Context/error help preserves workspace data.
Assistance dialogs trap focus and restore it; F1 and Ctrl+Shift+P are documented, with
action launch suppressed while an editing dialog is active. Keyboard-only and screen-
reader usability still needs the separate tester's native acceptance.

## Applicable scope and later work

The delivered help covers registered task/project, calendar/search and recovery
workflows. It explicitly explains that historical import/export, recurrence, reminders
and other modules are not all certified in the current desktop runtime. It does not
invent buttons for unavailable features. AI-powered help, cloud recommendations,
file-hash repair and ecosystem-wide shared hubs are future work or inapplicable here;
no accounts, external service or new dependency on those systems is introduced.
