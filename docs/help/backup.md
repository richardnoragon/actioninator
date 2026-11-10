# Backups and recovery

Protect local data and understand upgrade backup limits.

Actioninator stores data locally. Verified upgrade backups protect supported schema adoption; they are not an ongoing scheduled backup service.

For manual file backup or restore, fully close the application and preserve the database and associated SQLite sidecar files when present. Keep backups private.

To recover an upgrade, retain the current files and restore the verified backup with its matching earlier application version. Restoring an older backup loses later edits.

Do not restore into a running application, edit database tables as an import workaround, or attach personal databases to public issue reports.

Related: [Troubleshoot a task or save problem](recovery.md), [Feature availability and import/export](availability.md), [Report a problem](report.md)
