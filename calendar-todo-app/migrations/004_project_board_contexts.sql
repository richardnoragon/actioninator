-- Project boards and independent membership state. Applied by the core migration runner.
-- Requires existing tasks(id). Caller enables foreign_keys before a transaction.
-- Services must enforce the commit-time invariants in tk00_board_context_design.md.
CREATE TABLE projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL CHECK (length(trim(name)) > 0),
    manual_status TEXT NOT NULL DEFAULT 'Not started'
        CHECK (length(trim(manual_status)) > 0),
    revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE task_boards (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER UNIQUE REFERENCES projects(id) ON DELETE RESTRICT,
    revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0)
);
-- Exactly one standalone board is created by bootstrap; this enforces at most one.
CREATE UNIQUE INDEX one_standalone_board ON task_boards((1)) WHERE project_id IS NULL;
CREATE TABLE status_columns (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    board_id INTEGER NOT NULL REFERENCES task_boards(id) ON DELETE RESTRICT,
    name TEXT NOT NULL CHECK (length(trim(name)) > 0),
    status TEXT NOT NULL CHECK (status IN ('PENDING','IN_PROGRESS','COMPLETED')),
    column_order INTEGER NOT NULL CHECK (column_order >= 0),
    UNIQUE (id, board_id, status)
);
CREATE INDEX status_columns_board_order ON status_columns(board_id, column_order, id);
CREATE TABLE board_status_defaults (
    board_id INTEGER NOT NULL REFERENCES task_boards(id) ON DELETE RESTRICT,
    status TEXT NOT NULL CHECK (status IN ('PENDING','IN_PROGRESS','COMPLETED')),
    column_id INTEGER NOT NULL,
    PRIMARY KEY (board_id, status),
    FOREIGN KEY (column_id, board_id, status)
        REFERENCES status_columns(id, board_id, status) ON DELETE RESTRICT
);
CREATE TABLE task_contexts (
    task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    board_id INTEGER NOT NULL REFERENCES task_boards(id) ON DELETE RESTRICT,
    column_id INTEGER NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('PENDING','IN_PROGRESS','COMPLETED')),
    completed_at TEXT,
    status_order INTEGER NOT NULL CHECK (status_order >= 0),
    project_order INTEGER NOT NULL CHECK (project_order >= 0),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (task_id, board_id),
    FOREIGN KEY (column_id, board_id, status)
        REFERENCES status_columns(id, board_id, status) ON DELETE RESTRICT
);
CREATE INDEX task_contexts_status_order
    ON task_contexts(board_id, column_id, status_order, task_id);
CREATE INDEX task_contexts_project_order
    ON task_contexts(board_id, project_order, task_id);
CREATE TABLE task_revisions (
    task_id INTEGER PRIMARY KEY REFERENCES tasks(id) ON DELETE CASCADE,
    revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0)
);
CREATE TABLE board_mutation_receipts (
    operation_id TEXT PRIMARY KEY,
    request_fingerprint TEXT NOT NULL,
    response_json TEXT NOT NULL,
    committed_at TEXT NOT NULL DEFAULT (datetime('now'))
);
