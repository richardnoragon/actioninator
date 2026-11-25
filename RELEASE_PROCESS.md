# Release process

This is the project-specific release procedure, not a record that a release occurred.
The project owner selects a release candidate; a separate tester records acceptance.

## 1. Define and freeze the candidate

Select the delivered scope and resolve open decisions in the roadmap/audit. Freeze
feature work for the candidate; accept focused corrections with regression evidence.
Choose a single candidate version and align application npm, Rust/Tauri and release
metadata. The current 1.0.0/0.1.0 mismatch is a release blocker, not evidence of a release.
Verify the selected GPL-3.0-only license and reporting contact, and choose supported Linux package targets.

## 2. Build reproducibly

Use committed Cargo/npm locks and the pinned Docker base. Run the documented container
verification, selected UI/core tests, bundle budgets, performance scenarios, native
restart and real UI write probes. Record source revision, image ID, commands and logs.
Build native installation artifacts for each chosen distribution; a headless debug
binary is not itself an installation-package acceptance result.

## 3. Trial and independent acceptance

The tester uses disposable fresh and legacy databases on the intended native desktop.
Exercise task/project workflows, copy/select/create membership, conflicting destination
states, failures, restart, keyboard-only operation, screen reader behavior and long/
dense content at the default window size. Test clean install, upgrade with backup,
launch and uninstall. Record outcomes in the [acceptance record](docs/planning/task_kanban_acceptance.md).

Trial exit is evidence-based; no arbitrary number of days is required. Critical data
loss, migration, accessibility or installation defects block promotion. Record all
other unresolved defects and their disposition rather than silently dropping them.

## 4. Approval and publication

The owner reviews the exact candidate and tester results and explicitly authorizes
publication. Only then create the version entry/tag and publish selected artifacts,
checksums, supported platforms and known limitations. This documentation update does
not authorize publication, external messages or a new license grant.

## 5. Recovery and maintenance

Retain candidate artifacts and verified pre-upgrade backups. Rollback restores a
backup with the matching earlier binary and explicitly loses later edits; do not
invent a destructive automatic down-migration. Collect feedback, triage regressions
and publish maintenance changes through the same evidence/approval process.

## Integrated development preview tooling

`cd calendar-todo-app && npm run release:prealpha` prepares a new Linux x86_64 Docker/X11
preview directory after the current-source Docker verification gate passes. The script
refuses existing output paths, records binary/source hashes, includes GPL text and the
matching nonignored project sources, and uses a Debian 12 runtime matching the builder ABI.
The 0.1.0-dev.2 testing package uses a dedicated developer-test profile and seeds fictional
data only when the profile has no content; it never automatically selects a legacy profile.
This is development packaging; it does not resolve the candidate-version or independent
installer/signing acceptance decisions above. No preview is built merely by integrating
these scripts.
