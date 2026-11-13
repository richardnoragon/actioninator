//! Native content management. Imports and relationship changes share SQLite transactions.
type CalendarState<'a> = &'a std::sync::Mutex<crate::Database>;
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
type Result<T> = std::result::Result<T, String>;

pub fn initialize(conn: &Connection) -> Result<()> {
    let has_title: bool = conn
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM pragma_table_info('notes') WHERE name='title')",
            [],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
    if !has_title {
        tx.execute_batch("ALTER TABLE notes ADD COLUMN title TEXT NOT NULL DEFAULT ''; UPDATE notes SET title=substr(content,1,80);").map_err(|e|e.to_string())?;
    }
    let old_trigger:bool=tx.query_row("SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE name='native_fts_notes_insert' AND sql LIKE '%substr(%')",[],|r|r.get(0)).map_err(|e|e.to_string())?;
    if old_trigger {
        tx.execute_batch("DROP TRIGGER IF EXISTS native_fts_notes_insert; DROP TRIGGER IF EXISTS native_fts_notes_update; DROP TRIGGER IF EXISTS native_fts_notes_delete;").map_err(|e|e.to_string())?;
    }
    tx.execute_batch("CREATE INDEX IF NOT EXISTS idx_time_tracking_active ON time_tracking(id DESC) WHERE end_time IS NULL; CREATE INDEX IF NOT EXISTS idx_time_tracking_start ON time_tracking(julianday(start_time) DESC,id DESC); CREATE INDEX IF NOT EXISTS idx_notes_title ON notes(title); CREATE INDEX IF NOT EXISTS idx_categories_name ON categories(name); CREATE INDEX IF NOT EXISTS idx_notes_updated ON notes(updated_at DESC,id DESC); CREATE INDEX IF NOT EXISTS idx_task_notes_note ON task_notes(note_id); CREATE INDEX IF NOT EXISTS idx_event_notes_note ON event_notes(note_id);").map_err(|e|e.to_string())?;
    tx.commit().map_err(|e| e.to_string())
}
fn changed(n: usize) -> Result<()> {
    if n == 0 {
        Err("Item no longer exists. Refresh and retry.".into())
    } else {
        Ok(())
    }
}
fn title(s: &str) -> Result<&str> {
    let s = s.trim();
    if s.is_empty() {
        Err("A name or title is required".into())
    } else {
        Ok(s)
    }
}
#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct Note {
    pub id: Option<i64>,
    pub title: String,
    pub content: String,
    pub created_at: Option<String>,
    pub updated_at: Option<String>,
}
fn note_row(r: &rusqlite::Row<'_>) -> rusqlite::Result<Note> {
    Ok(Note {
        id: r.get(0)?,
        title: r.get(1)?,
        content: r.get(2)?,
        created_at: r.get(3)?,
        updated_at: r.get(4)?,
    })
}
#[derive(Deserialize)]
pub struct NoteLink {
    pub note_id: i64,
    pub entity_type: String,
    pub entity_id: i64,
}
fn link_table(kind: &str) -> Result<(&'static str, &'static str)> {
    match kind {
        "task" => Ok(("task_notes", "task_id")),
        "event" => Ok(("event_notes", "event_id")),
        _ => Err("Invalid note target".into()),
    }
}
pub fn get_notes(db: CalendarState<'_>) -> Result<Vec<Note>> {
    let db = db.lock().map_err(|e| e.to_string())?;
    let mut stmt=db.conn.prepare("SELECT id,title,content,created_at,updated_at FROM notes ORDER BY updated_at DESC,id DESC").map_err(|e|e.to_string())?;
    let rows = stmt.query_map([], note_row).map_err(|e| e.to_string())?;
    rows.collect::<rusqlite::Result<_>>()
        .map_err(|e| e.to_string())
}
pub fn create_note(note: Note, db: CalendarState<'_>) -> Result<i64> {
    let db = db.lock().map_err(|e| e.to_string())?;
    db.conn
        .execute(
            "INSERT INTO notes(title,content) VALUES(?1,?2)",
            params![title(&note.title)?, note.content],
        )
        .map_err(|e| e.to_string())?;
    Ok(db.conn.last_insert_rowid())
}
pub fn update_note(note: Note, db: CalendarState<'_>) -> Result<()> {
    let db = db.lock().map_err(|e| e.to_string())?;
    changed(
        db.conn
            .execute(
                "UPDATE notes SET title=?1,content=?2 WHERE id=?3",
                params![
                    title(&note.title)?,
                    note.content,
                    note.id.ok_or("Note ID is required")?
                ],
            )
            .map_err(|e| e.to_string())?,
    )
}
pub fn delete_note(id: i64, db: CalendarState<'_>) -> Result<()> {
    let db = db.lock().map_err(|e| e.to_string())?;
    changed(
        db.conn
            .execute("DELETE FROM notes WHERE id=?", [id])
            .map_err(|e| e.to_string())?,
    )
}
pub fn link_note(link: NoteLink, db: CalendarState<'_>) -> Result<()> {
    let (t, c) = link_table(&link.entity_type)?;
    let db = db.lock().map_err(|e| e.to_string())?;
    db.conn
        .execute(
            &format!("INSERT INTO {t}({c},note_id) VALUES(?1,?2) ON CONFLICT DO NOTHING"),
            params![link.entity_id, link.note_id],
        )
        .map_err(|e| e.to_string())?;
    Ok(())
}
pub fn unlink_note(link: NoteLink, db: CalendarState<'_>) -> Result<()> {
    let (t, c) = link_table(&link.entity_type)?;
    let db = db.lock().map_err(|e| e.to_string())?;
    db.conn
        .execute(
            &format!("DELETE FROM {t} WHERE {c}=?1 AND note_id=?2"),
            params![link.entity_id, link.note_id],
        )
        .map_err(|e| e.to_string())?;
    Ok(())
}
pub fn get_notes_for_entity(
    entity_type: String,
    entity_id: i64,
    db: CalendarState<'_>,
) -> Result<Vec<Note>> {
    let (t, c) = link_table(&entity_type)?;
    let db = db.lock().map_err(|e| e.to_string())?;
    let mut stmt=db.conn.prepare(&format!("SELECT n.id,n.title,n.content,n.created_at,n.updated_at FROM notes n JOIN {t} l ON l.note_id=n.id WHERE l.{c}=? ORDER BY n.updated_at DESC,n.id DESC")).map_err(|e|e.to_string())?;
    let rows = stmt
        .query_map([entity_id], note_row)
        .map_err(|e| e.to_string())?;
    rows.collect::<rusqlite::Result<_>>()
        .map_err(|e| e.to_string())
}
#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct Category {
    pub id: Option<i64>,
    pub name: String,
    pub color: String,
    pub symbol: String,
}
fn validate_category(c: &Category) -> Result<()> {
    title(&c.name)?;
    if c.color.len() != 7
        || !c.color.starts_with('#')
        || !c.color[1..].bytes().all(|b| b.is_ascii_hexdigit())
    {
        return Err("Use a six-digit hex color".into());
    }
    if ![
        "circle", "triangle", "square", "pentagon", "hexagon", "octagon",
    ]
    .contains(&c.symbol.as_str())
    {
        return Err("Invalid category symbol".into());
    }
    Ok(())
}
pub fn create_category(category: Category, db: CalendarState<'_>) -> Result<i64> {
    validate_category(&category)?;
    let db = db.lock().map_err(|e| e.to_string())?;
    db.conn
        .execute(
            "INSERT INTO categories(name,color,symbol) VALUES(?1,?2,?3)",
            params![category.name.trim(), category.color, category.symbol],
        )
        .map_err(|e| e.to_string())?;
    Ok(db.conn.last_insert_rowid())
}
pub fn update_category(category: Category, db: CalendarState<'_>) -> Result<()> {
    validate_category(&category)?;
    let db = db.lock().map_err(|e| e.to_string())?;
    changed(
        db.conn
            .execute(
                "UPDATE categories SET name=?1,color=?2,symbol=?3 WHERE id=?4",
                params![
                    category.name.trim(),
                    category.color,
                    category.symbol,
                    category.id.ok_or("Category ID is required")?
                ],
            )
            .map_err(|e| e.to_string())?,
    )
}
pub fn delete_category(id: i64, db: CalendarState<'_>) -> Result<()> {
    let db = db.lock().map_err(|e| e.to_string())?;
    changed(
        db.conn
            .execute("DELETE FROM categories WHERE id=?", [id])
            .map_err(|e| e.to_string())?,
    )
}
fn categories(conn: &Connection) -> Result<Vec<Category>> {
    let mut stmt = conn
        .prepare("SELECT id,name,color,symbol FROM categories ORDER BY name,id")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |r| {
            Ok(Category {
                id: r.get(0)?,
                name: r.get(1)?,
                color: r.get(2)?,
                symbol: r.get(3)?,
            })
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<rusqlite::Result<_>>()
        .map_err(|e| e.to_string())
}
pub fn export_categories(db: CalendarState<'_>) -> Result<String> {
    let db = db.lock().map_err(|e| e.to_string())?;
    serde_json::to_string_pretty(&categories(&db.conn)?).map_err(|e| e.to_string())
}
pub fn import_categories(json_data: String, db: CalendarState<'_>) -> Result<()> {
    if json_data.len() > 5_000_000 {
        return Err("Category import is limited to 5 MB".into());
    }
    let values: Vec<Category> = serde_json::from_str(&json_data).map_err(|e| e.to_string())?;
    for c in &values {
        validate_category(c)?;
    }
    let mut db = db.lock().map_err(|e| e.to_string())?;
    let tx = db.conn.transaction().map_err(|e| e.to_string())?;
    for c in values {
        tx.execute("INSERT INTO categories(name,color,symbol) SELECT ?1,?2,?3 WHERE NOT EXISTS(SELECT 1 FROM categories WHERE name=?1 AND color=?2 AND symbol=?3)",params![c.name.trim(),c.color,c.symbol]).map_err(|e|e.to_string())?;
    }
    tx.commit().map_err(|e| e.to_string())
}

#[derive(Deserialize, Serialize)]
pub struct ContentBundle {
    version: u32,
    notes: Vec<Note>,
    categories: Vec<Category>,
}
#[derive(Serialize)]
pub struct ImportSummary {
    pub notes_added: usize,
    pub categories_added: usize,
}
pub fn export_content(db: CalendarState<'_>) -> Result<String> {
    let mut db = db.lock().map_err(|e| e.to_string())?;
    let tx = db.conn.transaction().map_err(|e| e.to_string())?;
    let notes = {
        let mut stmt = tx
            .prepare("SELECT id,title,content,created_at,updated_at FROM notes ORDER BY id")
            .map_err(|e| e.to_string())?;
        let rows = stmt.query_map([], note_row).map_err(|e| e.to_string())?;
        rows.collect::<rusqlite::Result<Vec<_>>>()
            .map_err(|e| e.to_string())?
    };
    let bundle = ContentBundle {
        version: 1,
        notes,
        categories: categories(&tx)?,
    };
    let json = serde_json::to_string_pretty(&bundle).map_err(|e| e.to_string())?;
    tx.commit().map_err(|e| e.to_string())?;
    Ok(json)
}
pub fn import_content(json_data: String, db: CalendarState<'_>) -> Result<ImportSummary> {
    if json_data.len() > 20_000_000 {
        return Err("Content imports are limited to 20 MB".into());
    }
    let bundle: ContentBundle = serde_json::from_str(&json_data).map_err(|e| e.to_string())?;
    if bundle.version != 1 {
        return Err("Unsupported content format version".into());
    }
    for n in &bundle.notes {
        title(&n.title)?;
    }
    for c in &bundle.categories {
        validate_category(c)?;
    }
    let mut db = db.lock().map_err(|e| e.to_string())?;
    let tx = db.conn.transaction().map_err(|e| e.to_string())?;
    let mut result = ImportSummary {
        notes_added: 0,
        categories_added: 0,
    };
    for c in bundle.categories {
        result.categories_added+=tx.execute("INSERT INTO categories(name,color,symbol) SELECT ?1,?2,?3 WHERE NOT EXISTS(SELECT 1 FROM categories WHERE name=?1 AND color=?2 AND symbol=?3)",params![c.name.trim(),c.color,c.symbol]).map_err(|e|e.to_string())?;
    }
    for n in bundle.notes {
        result.notes_added+=tx.execute("INSERT INTO notes(title,content) SELECT ?1,?2 WHERE NOT EXISTS(SELECT 1 FROM notes WHERE title=?1 AND content=?2)",params![n.title.trim(),n.content]).map_err(|e|e.to_string())?;
    }
    tx.commit().map_err(|e| e.to_string())?;
    Ok(result)
}

pub(crate) fn migrate(conn: &mut Connection) -> crate::Result<()> {
    let sql = include_str!("../../migrations/006_notes_library.sql");
    let checksum = crate::hash(sql);
    let existing: Option<String> = conn
        .query_row(
            "SELECT checksum FROM schema_migrations WHERE version=6",
            [],
            |r| r.get(0),
        )
        .optional()?;
    if let Some(existing) = existing {
        if existing != checksum {
            return Err(crate::fail(
                "UNSUPPORTED_SCHEMA",
                "Notes migration checksum mismatch",
            ));
        }
        return Ok(());
    }
    let tx = conn.transaction()?;
    tx.execute_batch(sql)?;
    tx.execute("INSERT INTO schema_migrations(version,name,checksum,mode) VALUES(6,'notes_library',?1,'apply')", [checksum])?;
    tx.commit()?;
    Ok(())
}
