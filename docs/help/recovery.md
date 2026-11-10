# Troubleshoot a task or save problem

Diagnose load, save, visibility and project-status problems.

Load failed: choose Reload data or Refresh. A browser-only page cannot reach the Tauri backend; use the native desktop build.

Save failed: your form stays open with its values. Review the error, correct the input or storage issue, then retry. Wait for an in-progress save to finish.

Data changed: review the refreshed state before submitting again. The application does not silently overwrite a newer saved snapshot.

Task missing: clear search/status filters, select the relevant projects, then check Unassigned. A shared task may have a different status in another project.

Unexpected progress: inspect that project membership and its column mapping. Manual project status is independent of the percentage.

Related: [Shared tasks and independent project status](projects.md), [Find tasks and choose views](search.md), [Backups and recovery](backup.md), [Report a problem](report.md)
