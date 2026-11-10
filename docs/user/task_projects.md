# Tasks and projects

Open **Tasks** to manage work in a status board, project board, task list or monthly
calendar. Choose the projects to display using **Projects to show**. Tasks without
projects remain in **Unassigned**.

## Status and project boards

In the status board, each selected project has its own columns. Columns map to
**To Do**, **In Progress** or **Done**. You can create several columns for the same
status, such as “Review” and “Testing” mapped to In Progress. **Use as default** selects
where a task goes when its status changes without a specific column choice.

In the project board, columns represent projects. A task can appear in several
projects. Its title, description, priority and due date are shared; its status is
independent in each project. For example, the same task can be Done in Alpha and
To Do in Beta.

Move a status card by dragging it or choosing its status column. **Up** and **Down**
change its position using the keyboard or pointer. Marking Done changes only the
project named on that card. Reopening it sends it to that project's To Do default.

## Add a task to another project

Choose **Add to project**, or drag a card to another project. Confirm how the task
should start there:

- Copy its source status into the destination's default column.
- Select an existing destination column.
- Create a custom column and choose which of the three statuses it represents.

The source membership remains. Later status changes are independent. Cancel makes
no changes. Adding a task to a project it already belongs to preserves that project's
existing status and position.

## Project progress

Each project shows a manually editable status label and a completion percentage.
The percentage is the number of Done tasks divided by the number of tasks in that
project. A shared task counts once in each project using its status there. Empty
projects show 0% and “No tasks”. Changing task completion does not overwrite the manual
project label.

## Edit, remove and delete

**Edit** changes shared task details. In the list or calendar, choose a project's
status badge to change only that project's state. The list shows each task once;
the calendar groups tasks by due date and provides month navigation.

**Remove from project** removes one membership and preserves the task and its other
projects. Removing the final membership reveals the task in Unassigned, with its
retained standalone status.

**Delete everywhere** deletes the task itself after confirmation.

Deleting a nonempty project requires a destination. Tasks already in the destination
keep their destination status and completion time. Other tasks transfer with their
source status. Other project memberships remain.

Deleting a status column requires a destination column and a valid replacement default
when needed. Tasks adopt the destination column's mapped status. The final column for
any of the three statuses cannot be deleted without a replacement.

## Recover from a failed change

Failed saves keep your input so you can retry. Wait for an in-progress save to finish.
If the app reports that data changed, review the refreshed state and submit again.
Use **Refresh** or **Reload data** after a load failure. Saved changes persist when the
application restarts.
