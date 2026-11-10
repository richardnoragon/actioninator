# Actioninator project constitution

Version: 0.1.0 working agreement. Updated: 2026-11-10.
Formal ratification is not recorded; this document consolidates the existing project
choices and delivered architecture rather than inventing a new approval workflow.

## Core principles

### I. Explicit task and project identity

A task owns shared details. Each project membership owns its status, completion and
placement. No operation silently changes every project's status or infers status from
a column name. Product behavior follows [the recorded decisions](../../DECISIONS.md).

### II. Local persistence and recoverability

The portable Rust core owns domain transactions and versioned SQLite migrations.
Preserve legacy data, verify upgrade backups, reject unknown schemas and keep retries
idempotent. Do not expose arbitrary SQL to the UI or claim rollback without evidence.

### III. One authoritative workspace state

React views consume a coherent snapshot through explicit Tauri contracts. Writes have
observable success/failure, conflicts refresh safely, and late reads do not overwrite
newer saves. Keep shell navigation usable during feature loading.

### IV. Evidence proportional to change

Domain, migration and workflow changes need focused executable checks. Native-sensitive
behavior also needs native evidence. Documentation corrections need link/consistency
validation. Automated tests do not certify the separate tester's accessibility or
installation-package acceptance.

### V. Honest scope and usable assistance

Document the actual implementation, limitations and remaining decisions. Historical
modules, example templates and package version numbers are not release certification.
Use clear task-oriented help, discoverable actions and recoverable errors; assistance
implementation scope follows the owner's current decisions.

## Working environment

One developer and one separate tester use Linux and Docker. Work is completed by
acceptance criteria without measuring human effort in days, fixed sprint durations
or velocity. Rust/Tauri, SQLite and React/TypeScript remain the current stack.

## Delivery and governance

Maintain the changelog, user/help content, decisions and template traceability when
behavior changes. Record release scope, exact validation and tester results before
requesting owner publication approval. Existing user authorization controls current
work; this working agreement does not require reapproval for routine reversible edits.
Never mark another person's review or acceptance complete without their evidence.

Amend this document when a recorded product/architecture choice changes and link the
superseding decision. Reusable generator files under `.specify/templates` retain tokens
for future instantiation; active feature documents must replace their generic examples.
