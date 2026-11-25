#!/usr/bin/env bash
set -euo pipefail
cd /app
cargo test --manifest-path core/Cargo.toml --locked
(cd ui && npm test -- --runInBand --coverage=false --silent --runTestsByPath src/interface/Preferences.test.tsx src/help/Assistance.test.tsx src/components/tasks/TaskWorkspace.test.tsx src/components/tasks/TaskListView.test.tsx src/components/search/Search.perf.test.tsx src/components/calendar/Calendar.reliability.test.tsx src/components/calendar/Calendar.test.tsx src/components/calendar/CalendarControls.test.tsx src/components/calendar/CalendarContext.test.tsx src/components/calendar/EventForm.test.tsx src/components/calendar/RecurringForm.test.tsx src/components/calendar/RecurringForm.policies.test.tsx src/components/calendar/ExceptionForm.test.tsx src/components/calendar/EventExtras.test.tsx src/components/notes/NotesList.reliability.test.tsx src/components/library/ContentTransfer.test.tsx src/components/reminders/ReminderManager.reliability.test.tsx src/components/timetracking/TimerManager.reliability.test.tsx src/components/search/Search.reliability.test.tsx)
(cd ui && npm run bundle:check)
node scripts/integration/performance/run_regression_suite.js
cargo build --manifest-path src-tauri/Cargo.toml --locked --features custom-protocol
# Real desktop executable, two distinct processes, arbitrary launch directory.
work=$(mktemp -d)
cd "$work"
/app/src-tauri/target/debug/calendar-todo-app --database-smoke "$work/restart.db" > first.json
/app/src-tauri/target/debug/calendar-todo-app --database-smoke "$work/restart.db" > second.json
cmp first.json second.json
printf 'PASS: binary database persistence across process restart and changed working directory\n'
# The embedded WebView must successfully call the real Rust read command.
export XDG_DATA_HOME="$work/native-data"
export WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS=1
# Prove that the actual packaged startup seeds once and preserves that library.
set +e
XDG_DATA_HOME="$work/sample-data" ACTIONINATOR_SAMPLE_DATA=1 xvfb-run -a dbus-run-session -- timeout 10s /app/src-tauri/target/debug/calendar-todo-app > sample.log 2>&1
sample_exit=$?
set -e
if [ "$sample_exit" != 124 ]; then cat sample.log; exit 1; fi
sample_db=$(find "$work/sample-data" -name calendar_todo.db -print -quit)
/app/src-tauri/target/debug/calendar-todo-app --database-smoke "$sample_db" > sample-state.json
node -e 'const s=require(process.argv[1]); if(s.tasks.length!==18 || s.boards.length!==4) process.exit(1)' "$work/sample-state.json"
printf 'PASS: native startup loaded fictional sample projects and tasks\n'
export ACTIONINATOR_NATIVE_PROBE=1
node /app/docker/feed-fixture.cjs &
feed_fixture_pid=$!
trap 'kill "$feed_fixture_pid" 2>/dev/null || true' EXIT
set +e
xvfb-run -a dbus-run-session -- timeout 55s /app/src-tauri/target/debug/calendar-todo-app > native.log 2>&1
exit_code=$?
set -e
if [ "$exit_code" != 124 ]; then
  cat native.log
  printf 'FAIL: desktop exited early (%s)\n' "$exit_code"
  exit 1
fi
if ! grep -q '"command":"get_task_workspace".*"success":true' native.log; then
  cat native.log
  printf 'FAIL: no successful native WebView-to-Rust workspace read observed\n'
  exit 1
fi
printf 'PASS: embedded native WebView loaded task workspace through real Tauri IPC\n'
native_db=$(find "$XDG_DATA_HOME" -name calendar_todo.db -print -quit)
/app/src-tauri/target/debug/calendar-todo-app --database-smoke "$native_db" > native-state.json
node /app/docker/assert_native.cjs native-state.json || { cat native.log; cat native-state.json; exit 1; }

rustc --version
node --version
cat /etc/os-release
