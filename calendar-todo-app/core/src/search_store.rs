//! Search indexes are transactionally maintained by source-table triggers.
use crate::Database;
use rusqlite::{params_from_iter, types::Value, Connection, OptionalExtension};
use serde::Serialize;
type Result<T> = std::result::Result<T, String>;
const INDEX: &str = "native_search_index";
const SOURCES: [(&str, &str, &str, &str, &str, &str, &str); 3] = [
    (
        "tasks",
        "TASK",
        "title",
        "description",
        "due_date",
        "category_id",
        "status",
    ),
    (
        "events",
        "EVENT",
        "title",
        "description",
        "start_time",
        "category_id",
        "NULL",
    ),
    (
        "notes",
        "NOTE",
        "title",
        "content",
        "created_at",
        "NULL",
        "NULL",
    ),
];
fn text_ref(prefix: &str, expression: &str) -> String {
    match expression {
        "NULL" => "NULL".into(),
        "substr(content,1,80)" => format!("substr({prefix}content,1,80)"),
        _ => format!("{prefix}{expression}"),
    }
}
fn source_select(source: (&str, &str, &str, &str, &str, &str, &str), prefix: &str) -> String {
    let (table, kind, title, desc, date, category, status) = source;
    let priority = if table == "notes" {
        "NULL".into()
    } else {
        format!("{prefix}priority")
    };
    format!(
        "{},coalesce({},''),'{kind}',{prefix}id,{},{},{priority},{}",
        text_ref(prefix, title),
        text_ref(prefix, desc),
        text_ref(prefix, date),
        text_ref(prefix, category),
        text_ref(prefix, status)
    )
}
pub fn initialize(conn: &Connection) -> Result<()> {
    let exists: bool = conn
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE name=?1)",
            [INDEX],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
    if let Err(error) = tx.execute_batch("CREATE VIRTUAL TABLE IF NOT EXISTS native_search_index USING fts5(title,description,entity_type UNINDEXED,entity_id UNINDEXED,date UNINDEXED,category_id UNINDEXED,priority UNINDEXED,status UNINDEXED,tokenize='unicode61 remove_diacritics 2');") {
        if error.to_string().contains("no such module: fts5") { return Ok(()); }
        return Err(error.to_string());
    }
    let trigger_count: i64 = tx
        .query_row(
            "SELECT count(*) FROM sqlite_master WHERE type='trigger' AND name GLOB 'native_fts_*'",
            [],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    for (table, kind, title, desc, date, cat, status) in SOURCES {
        let values = source_select((table, kind, title, desc, date, cat, status), "NEW.");
        tx.execute_batch(&format!("CREATE TRIGGER IF NOT EXISTS native_fts_{table}_insert AFTER INSERT ON {table} BEGIN INSERT INTO {INDEX} VALUES({values}); END;
          CREATE TRIGGER IF NOT EXISTS native_fts_{table}_update AFTER UPDATE ON {table} BEGIN DELETE FROM {INDEX} WHERE entity_type='{kind}' AND entity_id=OLD.id; INSERT INTO {INDEX} VALUES({values}); END;
          CREATE TRIGGER IF NOT EXISTS native_fts_{table}_delete AFTER DELETE ON {table} BEGIN DELETE FROM {INDEX} WHERE entity_type='{kind}' AND entity_id=OLD.id; END;")).map_err(|e|e.to_string())?;
    }
    if !exists || trigger_count != 9 {
        rebuild(&tx)?;
    }
    tx.commit().map_err(|e| e.to_string())
}
fn rebuild(conn: &Connection) -> Result<()> {
    conn.execute(&format!("DELETE FROM {INDEX}"), [])
        .map_err(|e| e.to_string())?;
    for (table, kind, title, desc, date, cat, status) in SOURCES {
        conn.execute(
            &format!(
                "INSERT INTO {INDEX} SELECT {} FROM {table}",
                source_select((table, kind, title, desc, date, cat, status), "")
            ),
            [],
        )
        .map_err(|e| e.to_string())?;
    }
    Ok(())
}
#[derive(Debug, Serialize)]
pub struct SearchResult {
    pub id: i64,
    pub title: String,
    pub description: Option<String>,
    pub item_type: String,
    pub date: Option<String>,
    pub category_id: Option<i64>,
    pub priority: Option<i32>,
    pub status: Option<String>,
}
#[derive(Default)]
pub struct SearchFilter {
    pub kind: Option<String>,
    pub start: Option<String>,
    pub end: Option<String>,
    pub category: Option<i64>,
    pub status: Option<String>,
    pub priority: Option<i32>,
    pub limit: Option<u32>,
    pub offset: Option<u32>,
}
impl Database {
    pub fn rebuild_search(&self) -> Result<()> {
        let tx = self
            .conn
            .unchecked_transaction()
            .map_err(|e| e.to_string())?;
        rebuild(&tx)?;
        tx.commit().map_err(|e| e.to_string())
    }
    pub fn search_extended(&self, query: &str, filter: SearchFilter) -> Result<Vec<SearchResult>> {
        if query.len() > 1024 {
            return Err("Search text is limited to 1024 bytes".into());
        }
        let tokens: Vec<_> = query
            .split(|c: char| !c.is_alphanumeric())
            .filter(|s| !s.is_empty())
            .collect();
        if tokens.is_empty() {
            return Ok(vec![]);
        }
        let indexed: bool = self
            .conn
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE name=?1)",
                [INDEX],
                |r| r.get(0),
            )
            .map_err(|e| e.to_string())?;
        let mut args: Vec<Value> = vec![];
        let mut predicates = vec![];
        let source = if indexed {
            args.push(Value::Text(
                tokens
                    .iter()
                    .map(|s| format!("\"{s}\"*"))
                    .collect::<Vec<_>>()
                    .join(" AND "),
            ));
            predicates.push(format!("{INDEX} MATCH ?"));
            INDEX.to_string()
        } else {
            for token in tokens {
                predicates
                    .push("(title LIKE ? ESCAPE '\\' OR description LIKE ? ESCAPE '\\')".into());
                let value = Value::Text(format!("%{token}%"));
                args.push(value.clone());
                args.push(value);
            }
            let selects: Vec<String> = SOURCES.iter().map(|(table,kind,title,desc,date,cat,status)|format!("SELECT {} AS title,coalesce({desc},'') AS description,'{kind}' AS entity_type,id AS entity_id,{date} AS date,{cat} AS category_id,{} AS priority,{status} AS status FROM {table}", title,if *table=="notes"{"NULL"}else{"priority"})).collect();
            format!("({})", selects.join(" UNION ALL "))
        };
        for (field, value) in [
            ("entity_type", filter.kind.map(Value::Text)),
            ("category_id", filter.category.map(Value::Integer)),
            (
                "status",
                filter
                    .status
                    .map(|s| Value::Text(if s == "TODO" { "PENDING".into() } else { s })),
            ),
            (
                "priority",
                filter.priority.map(|n| Value::Integer(n.into())),
            ),
        ] {
            if let Some(value) = value {
                predicates.push(format!("{field} = ?"));
                args.push(value);
            }
        }
        for (value, operator) in [(filter.start, ">="), (filter.end, "<=")] {
            if let Some(value) = value.filter(|v| !v.is_empty()) {
                // Date filters include the entire selected day and use SQLite's instant parser.
                let valid: Option<f64> = self
                    .conn
                    .query_row("SELECT julianday(?)", [&value], |r| r.get(0))
                    .map_err(|e| e.to_string())?;
                if valid.is_none() {
                    return Err("Invalid search date".into());
                }
                predicates.push(if value.len() == 10 {
                    format!("date(date) {operator} date(?)")
                } else {
                    format!("julianday(date) {operator} julianday(?)")
                });
                args.push(Value::Text(value));
            }
        }
        let order = if indexed {
            "bm25(native_search_index,8.0,1.0),entity_type,CAST(entity_id AS INTEGER)"
        } else {
            "entity_type,entity_id"
        };
        args.push(Value::Integer(
            filter.limit.unwrap_or(200).clamp(1, 200).into(),
        ));
        args.push(Value::Integer(filter.offset.unwrap_or(0).into()));
        let sql=format!("SELECT CAST(entity_id AS INTEGER),title,substr(description,1,500),entity_type,date,category_id,priority,status FROM {source} WHERE {} ORDER BY {order} LIMIT ? OFFSET ?",predicates.join(" AND "));
        let mut stmt = self.conn.prepare(&sql).map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params_from_iter(args), |r| {
                Ok(SearchResult {
                    id: r.get(0)?,
                    title: r.get(1)?,
                    description: r.get(2)?,
                    item_type: r.get(3)?,
                    date: r.get(4)?,
                    category_id: r.get(5)?,
                    priority: r.get(6)?,
                    status: r.get(7)?,
                })
            })
            .map_err(|e| e.to_string())?;
        rows.collect::<rusqlite::Result<Vec<_>>>()
            .map_err(|e| e.to_string())
    }
}

pub(crate) fn migrate(conn: &mut Connection) -> crate::Result<()> {
    let sql = include_str!("../../migrations/008_content_search.sql");
    let checksum = crate::hash(sql);
    let existing: Option<String> = conn
        .query_row(
            "SELECT checksum FROM schema_migrations WHERE version=8",
            [],
            |r| r.get(0),
        )
        .optional()?;
    if let Some(existing) = existing {
        if existing != checksum {
            return Err(crate::fail(
                "UNSUPPORTED_SCHEMA",
                "Search migration checksum mismatch",
            ));
        }
        return Ok(());
    }
    let tx = conn.transaction()?;
    tx.execute_batch(sql)?;
    tx.execute("INSERT INTO schema_migrations(version,name,checksum,mode) VALUES(8,'content_search',?1,'apply')", [checksum])?;
    tx.commit()?;
    Ok(())
}
#[cfg(test)]
mod tests {
    use super::*;
    fn find(db: &Database, q: &str) -> Vec<SearchResult> {
        db.search_extended(q, SearchFilter::default()).unwrap()
    }
    #[test]
    fn index_tracks_writes_rollback_repair_and_fallback() {
        let db = Database::open(std::path::Path::new(":memory:")).unwrap();
        db.conn.execute_batch("INSERT INTO tasks(title,description) VALUES('Café meeting','agenda'); INSERT INTO notes(content) VALUES('meeting notes'); INSERT INTO events(title,start_time,end_time) VALUES('meeting event','2026-01-01','2026-01-02');").unwrap();
        assert_eq!(find(&db, "meeting").len(), 3);
        assert_eq!(find(&db, "cafe").len(), 1);
        assert_eq!(find(&db, "\"meeting\"* ()").len(), 3);
        db.conn
            .execute_batch("BEGIN; UPDATE tasks SET title='removed'; ROLLBACK;")
            .unwrap();
        assert_eq!(find(&db, "cafe").len(), 1);
        db.conn
            .execute_batch("UPDATE tasks SET title='replacement'; DELETE FROM notes;")
            .unwrap();
        assert_eq!(find(&db, "meeting").len(), 1);
        assert_eq!(find(&db, "replacement").len(), 1);
        db.conn.execute_batch(
            "DROP TRIGGER native_fts_tasks_insert; INSERT INTO tasks(title) VALUES('repaired');",
        )
        .unwrap();
        assert!(find(&db, "repaired").is_empty());
        initialize(&db.conn).unwrap();
        assert_eq!(find(&db, "repaired").len(), 1);
        db.rebuild_search().unwrap();
        assert_eq!(find(&db, "replacement").len(), 1);
        db.conn
            .execute_batch("DROP TABLE native_search_index;")
            .unwrap();
        assert_eq!(find(&db, "replacement").len(), 1);
        assert_eq!(find(&db, "meeting").len(), 1);
        initialize(&db.conn).unwrap();
        assert_eq!(find(&db, "replacement").len(), 1);
    }
    #[test]
    fn filters_ranking_and_large_result_bounds() {
        let db = Database::open(std::path::Path::new(":memory:")).unwrap();
        db.conn.execute_batch("INSERT INTO categories(name) VALUES('Work'); INSERT INTO tasks(title,description,due_date,category_id,priority) VALUES('target','other','2026-01-01T22:00:00Z',1,2),('other','target','2026-01-02T00:00:00Z',1,3); WITH RECURSIVE n(x) AS (VALUES(1) UNION ALL SELECT x+1 FROM n WHERE x<5000) INSERT INTO tasks(title) SELECT 'bulk '||x FROM n;").unwrap();
        assert_eq!(find(&db, "target")[0].title, "target");
        let result = db
            .search_extended(
                "target",
                SearchFilter {
                    kind: Some("TASK".into()),
                    start: Some("2026-01-01".into()),
                    end: Some("2026-01-01".into()),
                    category: Some(1),
                    priority: Some(2),
                    status: Some("TODO".into()),
                    ..Default::default()
                },
            )
            .unwrap();
        assert_eq!(result.len(), 1);
        assert_eq!(find(&db, "bulk").len(), 200);
        let second = db
            .search_extended(
                "bulk",
                SearchFilter {
                    offset: Some(200),
                    limit: Some(200),
                    ..Default::default()
                },
            )
            .unwrap();
        assert!(find(&db, "bulk")
            .iter()
            .all(|r| !second.iter().any(|s| s.id == r.id)));
        assert!(db
            .search_extended(
                "target",
                SearchFilter {
                    start: Some("invalid".into()),
                    ..Default::default()
                }
            )
            .is_err());
        assert!(db
            .search_extended(&"a".repeat(1025), SearchFilter::default())
            .is_err());
        let plan:String=db.conn.query_row("EXPLAIN QUERY PLAN SELECT rowid FROM native_search_index WHERE native_search_index MATCH 'bulk'",[],|r|r.get(3)).unwrap();
        assert!(plan.contains("VIRTUAL TABLE INDEX"), "{plan}");
    }
}
