Actioninator 0.1.0-dev.2 — Linux x86_64 developer testing package

1. Extract the complete package on a Linux x86_64 desktop.
2. Run ./launch.sh in an X11/XWayland session. Docker, xauth and flock are required.
   The included image archive loads automatically; no build or registry login is needed.
3. Optional: run ./install.sh to verify checksums and add a desktop menu shortcut.

This is a native desktop app in Docker, not a browser service or certified installer.
The profile is isolated under ~/.local/share/actioninator-developer-test/profile.
Use ACTIONINATOR_TEST_PROFILE=/absolute/new/folder ./launch.sh for a fresh test run.
Existing profiles are preserved; fictional samples are inserted only into an empty library.
Dates are relative to the first launch. Changes persist between runs.

Sample library: 3 projects, 18 tasks (including shared, unassigned, overdue and undated
examples), a custom Review column, 4 events, 3 categories, 3 linked Markdown notes,
2 fictional participants and 1 completed time entry. No external feeds or real contacts.

Suggested checks:
- Compare Review accessibility in Website launch and Team onboarding: statuses differ.
- Move cards, edit shared details and change project memberships.
- Open Tools > Interface: Light/Dark/System, table column visibility/order and sorting.
- Export/import interface settings; restart to check preferences and window geometry.
- Browse calendar events, linked notes, participants, search and time reports.

Project code: GPL-3.0-only; see LICENSE.md. Matching sources, lockfiles and build
instructions are in corresponding-source.tar.gz. Runtime packages retain their licenses.
Verification results belong to this source snapshot; see verification.log and manifest.json.
