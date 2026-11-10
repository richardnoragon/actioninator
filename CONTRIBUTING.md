# Contributing

Read [architecture](ARCHITECTURE.md), [decisions](DECISIONS.md), [testing](TESTING.md)
and the [code of conduct](CODE_OF_CONDUCT.md) before changing behavior.

## Workflow and branches

`master` is the current integration branch. Use a focused topic branch for new
contributions; preserve any existing workspace changes. Keep pull requests scoped to
one coherent behavior, with a concrete before/after description, validation evidence
and known acceptance limits. Do not mark an independent tester's work complete on
that person's behalf. Staffing is one developer and one separate tester; progress is
acceptance-based rather than estimated in days or sprints of fixed duration.

## Coding standards

Format Rust with rustfmt and new TypeScript/CSS with the installed Prettier. Keep the
portable core independent of Tauri and DOM code. Use typed UI data contracts and
explicit task/project IDs; validate backend actions and use parameterized SQL.
Shared task edits must not overwrite membership-specific status. Domain writes belong
in transactions and must preserve retry identity and ordering invariants.

## Changes and tests

Run the focused checks in [TESTING](TESTING.md). Schema changes require legacy,
fresh-install, restart, rollback and backup coverage. UI workflows need meaningful
interaction tests, with real native evidence for integration-sensitive changes.
Reversible prose corrections need link/consistency checks, not artificial unit tests.
Explain inherited failures rather than disguising them as new passing coverage.

Commit messages may use `feat:`, `fix:`, `docs:`, `test:` or `chore:` prefixes with a
specific subject. Update the changelog, affected user/help content, decisions and
traceability when behavior changes. Never publish, tag a release or send external
messages solely because a template mentions that action.

## Reporting problems

Use the repository's issue workflow for non-sensitive defects, including environment,
reproduction steps, expected/actual behavior and sanitized logs. Follow
[SECURITY](SECURITY.md) for security-sensitive reports. Do not attach personal databases.
