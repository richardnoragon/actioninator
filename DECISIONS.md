# Architecture and product decisions

Updated: 2026-11-10. Accepted entries below reflect explicit project-owner choices
or the delivered implementation. Supporting implementation defaults remain changeable
through a documented update; this file does not invent a release approval.

| ID | Decision | Reason and consequences |
| --- | --- | --- |
| ADR-001 | Local single-user desktop application | Rust/Tauri and SQLite own persistence; cloud/multi-user behavior is future work. |
| ADR-002 | Shared task identity, multiple project memberships | Shared details update once; status, completion and placement are independent per project. |
| ADR-003 | Switchable Status and Projects boards | Users choose projects from a list; the implementation supports multiple selected, labeled boards. |
| ADR-004 | Three base statuses with custom mapped columns | To Do/PENDING, In Progress/IN_PROGRESS and Done/COMPLETED stay canonical; each project has defaults. |
| ADR-005 | Project dragging adds membership | The source remains. Copy/select/create initialization is user-confirmed and existing destination state is preserved. |
| ADR-006 | Card status edits affect only that project | A task can be Done in A and To Do in B. No global completion is inferred. |
| ADR-007 | Manual project status plus calculated percentage | Project progress uses that project's Done count; the manual label is independent. |
| ADR-008 | Nonempty project deletion requires relocation | Existing destination status/time/placement wins; other memberships and task identity remain. |
| ADR-009 | Portable core and explicit command adapters | Real runtime persistence replaces mocks; historical modules require explicit integration. |
| ADR-010 | Transactional migration with verified backup and no guessed projects | Preserve legacy records and reject unknown schemas; no name-driven inference. |
| ADR-011 | Global workspace revision and small retry acknowledgements | Simpler local write conflict handling; identical retries do not reapply writes or archive full snapshots. |
| ADR-012 | One developer and a separate tester, Linux/Docker, no effort-time targets | Automated evidence is distinct from independent native accessibility/package acceptance. |
| ADR-013 | Local selection preference and retained standalone context | Unassigned stays visible; removing the last membership reveals retained standalone state. |
| ADR-014 | GPL-3.0-only and owner-provided reporting email | Explicitly selected on 2026-11-10; first-party metadata aligned and third-party licenses retained. |
| ADR-015 | Implement applicable local assistance layers | Skippable onboarding, real-control tours, local searchable help, guided forms, read-only sample, palette and troubleshooting; no external AI service. |

Licensing, reporting-contact and assistance-scope decisions are recorded in the
[template audit](docs/process/template_document_audit.md).
For future decisions record context, chosen behavior, alternatives, consequences,
acceptance evidence and superseded decision IDs. Do not rewrite historical acceptance
records to make an incomplete requirement appear delivered.
