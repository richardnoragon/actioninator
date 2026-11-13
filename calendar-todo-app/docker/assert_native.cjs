const assert = require("node:assert/strict");
const fs = require("node:fs");
const s = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
if (!s.boards.some((b) => b.name === "NATIVE_WORKFLOW_PASS"))
  console.error(JSON.stringify(s));
assert(
  s.boards.some((b) => b.name === "NATIVE_WORKFLOW_PASS"),
  "Native UI workflow did not reach its completion marker",
);
const task = s.tasks.find((t) => t.title === "Native acceptance task");
assert(task, "Native UI did not persist task creation");
const alpha = s.boards.find((b) => b.name === "Probe Alpha");
const beta = s.boards.find((b) => b.name === "Probe Beta");
const a = s.contexts.find(
  (c) => c.task_id === task.id && c.board_id === alpha.id,
);
const b = s.contexts.find(
  (c) => c.task_id === task.id && c.board_id === beta.id,
);
assert.equal(a.status, "COMPLETED");
assert(a.completed_at);
assert.equal(b.status, "IN_PROGRESS");
assert.equal(b.completed_at, null);
assert(
  s.columns.some(
    (c) =>
      c.board_id === beta.id &&
      c.name === "Native review" &&
      c.status === "IN_PROGRESS",
  ),
);
assert.equal(alpha.done, 1);
assert.equal(beta.done, 0);
console.log(
  "PASS: native UI preserved independent project statuses; recurrence, notes/search, imports, participants, timers, reminders and feed IPC checks reached the final marker",
);
