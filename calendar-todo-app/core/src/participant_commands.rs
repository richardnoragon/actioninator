type CalendarState<'a> = &'a std::sync::Mutex<crate::Database>;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
type Result<T> = std::result::Result<T, String>;
#[derive(Debug, Deserialize, Serialize)]
pub struct Participant {
    pub id: Option<i64>,
    pub name: String,
    pub email: Option<String>,
    pub avatar_location: Option<String>,
    pub created_at: Option<String>,
    pub updated_at: Option<String>,
}
fn row(r: &rusqlite::Row<'_>) -> rusqlite::Result<Participant> {
    Ok(Participant {
        id: r.get(0)?,
        name: r.get(1)?,
        email: r.get(2)?,
        avatar_location: r.get(3)?,
        created_at: r.get(4)?,
        updated_at: r.get(5)?,
    })
}
fn list(conn: &Connection, event: Option<i64>) -> Result<Vec<Participant>> {
    let mut stmt=conn.prepare("SELECT id,name,email,avatar_location,created_at,updated_at FROM participants WHERE ?1 IS NULL OR EXISTS(SELECT 1 FROM event_participants WHERE participant_id=participants.id AND event_id=?1) ORDER BY name,id").map_err(|e|e.to_string())?;
    let rows = stmt.query_map([event], row).map_err(|e| e.to_string())?;
    rows.collect::<rusqlite::Result<_>>()
        .map_err(|e| e.to_string())
}
fn validate(p: &Participant) -> Result<()> {
    if p.name.trim().is_empty() {
        return Err("Participant name is required".into());
    }
    Ok(())
}
pub fn get_participants(db: CalendarState<'_>) -> Result<Vec<Participant>> {
    list(&db.lock().map_err(|e| e.to_string())?.conn, None)
}
pub fn get_event_participants(event_id: i64, db: CalendarState<'_>) -> Result<Vec<Participant>> {
    list(&db.lock().map_err(|e| e.to_string())?.conn, Some(event_id))
}
pub fn create_participant(participant: Participant, db: CalendarState<'_>) -> Result<i64> {
    validate(&participant)?;
    let db = db.lock().map_err(|e| e.to_string())?;
    db.conn
        .execute(
            "INSERT INTO participants(name,email,avatar_location) VALUES(?1,NULLIF(?2,''),?3)",
            params![
                participant.name.trim(),
                participant.email,
                participant.avatar_location
            ],
        )
        .map_err(|e| e.to_string())?;
    Ok(db.conn.last_insert_rowid())
}
pub fn update_participant(participant: Participant, db: CalendarState<'_>) -> Result<()> {
    validate(&participant)?;
    let db = db.lock().map_err(|e| e.to_string())?;
    let n = db
        .conn
        .execute(
            "UPDATE participants SET name=?1,email=NULLIF(?2,''),avatar_location=?3 WHERE id=?4",
            params![
                participant.name.trim(),
                participant.email,
                participant.avatar_location,
                participant.id.ok_or("Participant ID is required")?
            ],
        )
        .map_err(|e| e.to_string())?;
    if n == 0 {
        return Err("Participant no longer exists".into());
    }
    Ok(())
}
pub fn delete_participant(id: i64, db: CalendarState<'_>) -> Result<()> {
    db.lock()
        .map_err(|e| e.to_string())?
        .conn
        .execute("DELETE FROM participants WHERE id=?", [id])
        .map_err(|e| e.to_string())?;
    Ok(())
}
pub fn add_participant_to_event(
    event_id: i64,
    participant_id: i64,
    db: CalendarState<'_>,
) -> Result<()> {
    db.lock().map_err(|e|e.to_string())?.conn.execute("INSERT INTO event_participants(event_id,participant_id) VALUES(?1,?2) ON CONFLICT DO NOTHING",params![event_id,participant_id]).map_err(|e|e.to_string())?;
    Ok(())
}
pub fn remove_participant_from_event(
    event_id: i64,
    participant_id: i64,
    db: CalendarState<'_>,
) -> Result<()> {
    db.lock()
        .map_err(|e| e.to_string())?
        .conn
        .execute(
            "DELETE FROM event_participants WHERE event_id=?1 AND participant_id=?2",
            params![event_id, participant_id],
        )
        .map_err(|e| e.to_string())?;
    Ok(())
}
#[derive(Deserialize, Serialize)]
struct CsvParticipant {
    name: String,
    #[serde(default)]
    email: Option<String>,
    #[serde(default)]
    avatar_location: Option<String>,
}
pub fn export_participants_csv(db: CalendarState<'_>) -> Result<String> {
    let db = db.lock().map_err(|e| e.to_string())?;
    let mut writer = csv::WriterBuilder::new()
        .has_headers(false)
        .from_writer(vec![]);
    writer
        .write_record(["name", "email", "avatar_location"])
        .map_err(|e| e.to_string())?;
    for p in list(&db.conn, None)? {
        writer
            .serialize(CsvParticipant {
                name: p.name,
                email: p.email,
                avatar_location: p.avatar_location,
            })
            .map_err(|e| e.to_string())?;
    }
    String::from_utf8(writer.into_inner().map_err(|e| e.to_string())?).map_err(|e| e.to_string())
}
pub fn import_participants_csv(csv_data: String, db: CalendarState<'_>) -> Result<()> {
    if csv_data.len() > 5_000_000 {
        return Err("CSV imports are limited to 5 MB".into());
    }
    let mut reader = csv::Reader::from_reader(csv_data.as_bytes());
    let values = reader
        .deserialize::<CsvParticipant>()
        .collect::<std::result::Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;
    if values.iter().any(|p| p.name.trim().is_empty()) {
        return Err("Participant name is required".into());
    }
    let mut db = db.lock().map_err(|e| e.to_string())?;
    let tx = db.conn.transaction().map_err(|e| e.to_string())?;
    for p in values {
        tx.execute("INSERT INTO participants(name,email,avatar_location) SELECT ?1,NULLIF(?2,''),?3 WHERE NOT EXISTS(SELECT 1 FROM participants WHERE name=?1 AND email IS NULLIF(?2,'') AND avatar_location IS ?3)",params![p.name.trim(),p.email,p.avatar_location]).map_err(|e|e.to_string())?;
    }
    tx.commit().map_err(|e| e.to_string())
}
