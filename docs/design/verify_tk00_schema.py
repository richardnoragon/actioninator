"""Executable schema design checks; not application or migration acceptance tests."""
from pathlib import Path
import sqlite3

ROOT = Path(__file__).resolve().parents[2]
conn = sqlite3.connect(':memory:')
conn.execute('PRAGMA foreign_keys = ON')
conn.executescript((ROOT / 'calendar-todo-app/migrations/001_initial_schema.sql').read_text())
conn.execute("INSERT INTO tasks(id,title,status) VALUES(1,'Shared task','PENDING')")
conn.commit()
legacy = conn.execute('SELECT * FROM tasks').fetchall()
conn.executescript((Path(__file__).with_name('tk00_schema.sql')).read_text())
assert conn.execute('SELECT * FROM tasks').fetchall() == legacy
assert conn.execute('SELECT count(*) FROM projects').fetchone()[0] == 0


def rejected(sql, params=()):
    conn.execute('SAVEPOINT invalid_write')
    try:
        conn.execute(sql, params)
    except sqlite3.IntegrityError:
        pass
    else:
        raise AssertionError(f'Invalid write accepted: {sql}')
    finally:
        conn.execute('ROLLBACK TO invalid_write')
        conn.execute('RELEASE invalid_write')


conn.execute("INSERT INTO projects(id,name) VALUES(10,'A'),(20,'B')")
conn.execute('INSERT INTO task_boards(id,project_id) VALUES(1,NULL),(2,10),(3,20)')
for board in (1, 2, 3):
    for offset, status in enumerate(('PENDING', 'IN_PROGRESS', 'COMPLETED')):
        col = board * 10 + offset
        conn.execute('INSERT INTO status_columns VALUES(?,?,?,?,?)',
                     (col, board, status, status, offset))
        conn.execute('INSERT INTO board_status_defaults VALUES(?,?,?)', (board, status, col))
for board, col, status, completed in (
    (1, 10, 'PENDING', None),
    (2, 22, 'COMPLETED', '2026-11-10T09:00:00Z'),
    (3, 30, 'PENDING', None),
):
    conn.execute('''INSERT INTO task_contexts
        (task_id,board_id,column_id,status,completed_at,status_order,project_order)
        VALUES(1,?,?,?,?,0,0)''', (board, col, status, completed))
conn.commit()
assert conn.execute('SELECT count(*) FROM task_contexts WHERE task_id=1').fetchone()[0] == 3
rejected('INSERT INTO task_boards(id,project_id) VALUES(4,NULL)')
rejected('INSERT INTO task_boards(id,project_id) VALUES(4,10)')
rejected("INSERT INTO projects(id,name) VALUES(30,'   ')")
rejected('''INSERT INTO task_contexts
    (task_id,board_id,column_id,status,status_order,project_order)
    VALUES(1,2,20,'PENDING',0,0)''')
rejected("UPDATE task_contexts SET column_id=30 WHERE board_id=2")
rejected("UPDATE task_contexts SET column_id=20 WHERE board_id=2")
rejected("UPDATE task_contexts SET status='CUSTOM' WHERE board_id=2")
rejected('UPDATE task_contexts SET status_order=-1 WHERE board_id=2')
rejected("UPDATE board_status_defaults SET column_id=30 WHERE board_id=2 AND status='PENDING'")
rejected('DELETE FROM status_columns WHERE id=22')
rejected('DELETE FROM projects WHERE id=10')

# Changing A does not change B, standalone state, or project-view ordering.
conn.execute("UPDATE task_contexts SET column_id=20,status='PENDING',completed_at=NULL WHERE board_id=2")
assert conn.execute('SELECT status,completed_at FROM task_contexts WHERE board_id=3').fetchone() == ('PENDING', None)
assert conn.execute('SELECT project_order FROM task_contexts WHERE board_id=2').fetchone() == (0,)
conn.commit()

# SQLite can atomically roll back DDL and data when the runner owns the transaction.
conn.execute('BEGIN IMMEDIATE')
conn.execute('CREATE TABLE rollback_probe(id INTEGER)')
conn.execute("UPDATE projects SET manual_status='Changed' WHERE id=10")
conn.rollback()
assert conn.execute("SELECT count(*) FROM sqlite_master WHERE name='rollback_probe'").fetchone()[0] == 0
assert conn.execute('SELECT manual_status FROM projects WHERE id=10').fetchone()[0] == 'Not started'

# Deleting a shared task removes contexts without deleting projects.
conn.execute('DELETE FROM tasks WHERE id=1')
assert conn.execute('SELECT count(*) FROM task_contexts').fetchone()[0] == 0
assert conn.execute('SELECT count(*) FROM projects').fetchone()[0] == 2
assert conn.execute('PRAGMA foreign_key_check').fetchall() == []
assert conn.execute('PRAGMA integrity_check').fetchone()[0] == 'ok'
print(f'PASS: TK-00 schema design checks (SQLite {sqlite3.sqlite_version}).')
print('Scope: additive DDL, legacy-row preservation, membership isolation, keys/FKs, rollback, task cascade.')
print('Not covered: production migration runner/backups, Rust commands, UI, or packaged application.')
