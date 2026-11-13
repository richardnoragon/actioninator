# Roadmap

Updated: 2026-11-13. Work is sequenced by dependencies and acceptance, without effort-time estimates.

## Implemented and automatically verified

- TK-00: portable core, runtime wiring, schema, versioned migration and board contexts.
- TK-01–04: coherent task state, persistent movement, visibility, safe lifecycle and recovery/keyboard flows.
- TK-05: quick creation in the board and monthly task calendar.
- Automated TK-06: portable core/UI checks, performance and bundle gates, real binary restart and native UI writes.

See the [delivery backlog](docs/planning/task_kanban_sprint_backlog.md) and
[acceptance record](docs/planning/task_kanban_acceptance.md) for exact scope and evidence.

## Integrated calendar and Library work

- Named-zone event recurrence with stored clock-change/duration policies and monthly last-day fallback.
- Visible-range navigation, draft recovery, cancellations and moved occurrences.
- Linked Markdown notes, categories, JSON content transfer, reminder inbox, timers and participants.
- Indexed content search preserving project-aware task filtering.
- Limited explicit-date/UTC holiday feeds and guarded development-packaging scripts.
- Core/UI/build/budget checks and real desktop IPC verification; manual installer acceptance remains separate.

## Current project-documentation work

All 15 supplied document templates have project-specific counterparts. Setup,
constitution/specification artifacts, GPL-3.0-only metadata and reporting policies
are aligned. Local onboarding, tours, searchable/context help and guided forms are implemented. The
[template audit](docs/process/template_document_audit.md) owns remaining decisions.

## Next acceptance and release work

- Separate tester's native keyboard, screen reader, pointer and package sign-off.
- Current Linux installation artifacts and supported-distribution selection.
- Consistent release version and verified desktop screenshots (GPL-3.0-only and reporting contact are resolved).
- Overall Library completion summary: deferred; shared tasks may have different statuses across projects.
- Full recurring/named-zone ICS feeds and automatic per-occurrence reminders remain later candidates.

## Later candidates

Column rename/reorder, saved filters, bulk actions, WIP limits, advanced board
virtualization, resource/memory profiling and richer reporting follow validated demand.
Cloud synchronization, multi-user support, plugins, mobile delivery and shared Inator
hub services are future considerations, not shipped capabilities.

The [historical roadmap](docs/roadmap_summary.md) retains earlier performance work and
links; it does not renew old Windows or full legacy-suite release claims.
