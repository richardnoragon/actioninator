# Frequently asked questions

## Why does the same task appear in several projects?

Its shared details belong to one task, but each project has its own membership and
status. Editing the title updates all appearances; completing it in Alpha does not
complete it in Beta.

## Does dragging to another project remove the original?

No. It adds membership after you choose copy source, an existing column or a new
mapped column. Use Remove from project to remove a membership.

## What is the difference between a project status and its percentage?

The status is a manual label. The percentage counts Done memberships in that project.
Neither automatically overwrites the other.

## Where are tasks with no project?

In Unassigned. Removing the last membership reveals the retained standalone state.
No task is deleted merely because it has no project.

## Can I change a column's name to make tasks Done?

Names do not control status. A custom column maps to one of the three base statuses.
The current delivery does not change a column's mapping after creation.

## Are import/export, reminders and cloud synchronization ready?

The source contains historical modules for several advanced features. Current native
certification covers the task/project delivery and limited calendar/search entry points.
Cloud/multi-user synchronization is future work. Do not rely on an unregistered legacy
command as a delivered feature; see [ROADMAP](ROADMAP.md).

## Why does the browser development page fail to save?

Persistence is provided by the Tauri desktop backend. Vite alone serves the UI.
Follow [the setup guide](docs/process/dev_environment_setup.md).

## How do I recover from an error or an upgrade problem?

Retry preserved form input after a failed save; refresh after a conflict. For backup
and recovery follow [USER_GUIDE](USER_GUIDE.md). Restore only with the app closed and
keep the current database before replacing it. Never attach private data to an issue.

## Is there a published 1.0 installer?

No certified 1.0 release is recorded. Package metadata and historical Windows build
notes do not substitute for release approval and current package acceptance.
