# Security policy

Updated: 2026-11-10.

## Supported development scope

The current development workspace has no certified public 1.0 release or promised
maintenance window. Report problems against the current source revision and include
the affected build. Supported release versions will be listed here when a release is
actually approved; historical installers are not automatically supported releases.

## Private vulnerability reporting

Send security-sensitive reports privately to [richardnoragon@mac.com](mailto:richardnoragon@mac.com).
Include affected revision/platform, reproduction steps, impact and a minimal sanitized
example. Do not post exploit details, personal databases, credentials or private logs
in public issues. No response-time or bounty promise has been established.
Use ordinary repository issues for non-sensitive defects.

## Data and trust boundaries

SQLite data stays in the local user data directory. The application does not implement
accounts, a cloud synchronization service or encrypted database storage. Local filesystem
permissions and private backups matter. Domain commands validate explicit task/project
context and use parameterized SQL; the UI is not an arbitrary-SQL interface.

Upgrade backups are verified SQLite snapshots, not ongoing scheduled backups. Reports
record the backup path/checksum. Keep backups private; close the app before manual
file backup or restore and preserve sidecar files when present. Read
[the user guide](USER_GUIDE.md) for recovery limits.

## Testing and diagnostic content

Native workflow probes are debug-only, explicitly enabled and run against disposable
data homes. The container headless verifier sets a WebKit sandbox override only for its
isolated test process; normal desktop launches do not enable it. Timing logs omit task
content, but review any diagnostics before sharing them. Release validation and separate
native accessibility/package acceptance remain open as documented in [TESTING](TESTING.md).
