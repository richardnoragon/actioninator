# Source investigation and resolved choices

Date: 2026-11-10. This is repository evidence, not an external research claim.

- The former packaged entry point served mock tasks; domain source in a sibling folder
  was not automatically part of its module tree. A portable core plus explicit wrappers
  establishes a testable production path.
- The historical initializer replayed unconditional schema creation relative to cwd.
  The new runner embeds SQL, recognizes supported legacy structure, verifies backups,
  records checksums and applies the project schema transactionally.
- Old task DTOs combined shared and status/column fields. Explicit membership operations
  prevent project status from being overwritten through generic shared edits.
- Independent memberships and custom per-status columns require board/context keys;
  project dragging adds membership rather than moving a global task record.
- A global workspace revision and small retry receipts were selected for simpler local
  consistency. Late snapshots are accepted only when not older than current state.
- Native/core/UI probes are complementary; none can certify a separate human's screen-reader
  or clean installation-package acceptance. Those remain open release gates.

All accepted product choices are indexed in [DECISIONS](../../DECISIONS.md).
