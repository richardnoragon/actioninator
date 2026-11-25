//! Fictional developer-test data, explicitly requested by the testing image only.
use super::*;
use chrono::{Duration as Days, Utc};

impl Database {
    /// Seeds an empty profile atomically. Never merges into an existing library.
    /// Returns false on subsequent launches or if any user content already exists.
    pub fn seed_sample_data(&mut self) -> Result<bool> {
        let tx = self.conn.transaction()?;
        let occupied: i64 = tx.query_row(
            "SELECT (SELECT count(*) FROM tasks)+(SELECT count(*) FROM projects)+(SELECT count(*) FROM events)+(SELECT count(*) FROM notes)+(SELECT count(*) FROM categories)+(SELECT count(*) FROM participants)+(SELECT count(*) FROM time_tracking)+(SELECT count(*) FROM reminders)+(SELECT count(*) FROM holiday_feeds)+(SELECT count(*) FROM settings WHERE key='developer_sample_data')",
            [], |r| r.get(0))?;
        if occupied != 0 {
            return Ok(false);
        }
        let today = Utc::now().date_naive();
        let date = |offset| (today + Days::days(offset)).format("%Y-%m-%d").to_string();
        let mut boards = Vec::new();
        for name in [
            "Website launch — sample",
            "Team onboarding — sample",
            "Office move — sample",
        ] {
            apply(&tx, &json!({"type":"create_project","name":name}))?;
            boards.push(tx.query_row("SELECT max(id) FROM task_boards", [], |r| {
                r.get::<_, i64>(0)
            })?);
        }
        let titles = [
            "Review accessibility",
            "Draft release notes",
            "Fix mobile navigation",
            "Approve launch checklist",
            "Test interface themes",
            "Verify settings export/import",
            "Prepare welcome guide",
            "Schedule introduction sessions",
            "Review onboarding feedback",
            "Set up a demo workspace",
            "Confirm equipment checklist",
            "Complete security orientation",
            "Compare office layouts",
            "Book moving day",
            "Label storage boxes",
            "Verify network connections",
            "Unassigned follow-up",
            "Task without a due date",
        ];
        let mut tasks = Vec::new();
        for (i, title) in titles.iter().enumerate() {
            let mut action = json!({"type":"create_task","title":format!("{title} [sample]"),"description":"Fictional test data. Safe to edit or delete. Try changing status, project membership, priority, and due date.","priority":i%5+1,"due_date":if i==17 {None} else {Some(date(i as i64%12-3))}});
            if i < 16 {
                action["board_id"] = json!(boards[i / 6]);
            }
            apply(&tx, &action)?;
            let id: i64 = tx.query_row("SELECT max(id) FROM tasks", [], |r| r.get(0))?;
            tasks.push(id);
            if i < 16 {
                apply(
                    &tx,
                    &json!({"type":"status","task_id":id,"board_id":boards[i/6],"status":STATUSES[i%3]}),
                )?;
            }
        }
        // One task is completed in Website and still in progress in Onboarding.
        apply(
            &tx,
            &json!({"type":"status","task_id":tasks[0],"board_id":boards[0],"status":"COMPLETED"}),
        )?;
        apply(
            &tx,
            &json!({"type":"add_membership","task_id":tasks[0],"source_board_id":boards[0],"board_id":boards[1],"choice":"new","name":"Review","status":"IN_PROGRESS"}),
        )?;
        for (name, color) in [
            ("Work — sample", "#3788d8"),
            ("Personal — sample", "#388e3c"),
            ("Testing — sample", "#a855f7"),
        ] {
            tx.execute(
                "INSERT INTO categories(name,color) VALUES(?1,?2)",
                params![name, color],
            )?;
        }
        let category: i64 = tx.query_row("SELECT min(id) FROM categories", [], |r| r.get(0))?;
        for (i, title) in [
            "Project kickoff [sample]",
            "Design review [sample]",
            "Developer test session [sample]",
            "Launch day [sample]",
        ]
        .iter()
        .enumerate()
        {
            tx.execute("INSERT INTO events(title,description,start_time,end_time,is_all_day,location,category_id) VALUES(?1,?2,?3,?4,?5,?6,?7)", params![title,"Fictional event for calendar, search, notes and participant testing.",format!("{}T10:00:00Z",date(i as i64)),format!("{}T11:00:00Z",date(i as i64)),i==3,"Demo meeting room",category])?;
        }
        let event: i64 = tx.query_row("SELECT min(id) FROM events", [], |r| r.get(0))?;
        for (name, email) in [
            ("Alex Example", "alex@example.invalid"),
            ("Sam Example", "sam@example.invalid"),
        ] {
            tx.execute(
                "INSERT INTO participants(name,email) VALUES(?1,?2)",
                params![name, email],
            )?;
            let participant = tx.last_insert_rowid();
            tx.execute(
                "INSERT INTO event_participants(event_id,participant_id) VALUES(?1,?2)",
                params![event, participant],
            )?;
        }
        for content in ["# Developer testing guide\n\nThis library contains fictional sample data.\n\n- Switch between boards, list and calendar.\n- Open Tools → Interface and test themes, table columns, sorting and settings transfer.\n- Compare Review accessibility in Website launch and Team onboarding.\n- Close and relaunch to check persistence.\n\nNo external services or real contact details are used.", "# Launch checklist\n\n- [x] Prepare demo data\n- [ ] Test keyboard navigation\n- [ ] Verify light and dark dialogs", "# Meeting notes\n\nSample linked note. Edit this text and search for it in Library or Search."] {
            tx.execute("INSERT INTO notes(title,content,permissions) VALUES(substr(?1,3,instr(?1,char(10))-3),?1,'EDIT')",[content])?;
            let note = tx.last_insert_rowid();
            tx.execute("INSERT INTO task_notes(task_id,note_id) VALUES(?1,?2)",params![tasks[0],note])?;
            tx.execute("INSERT INTO event_notes(event_id,note_id) VALUES(?1,?2)",params![event,note])?;
        }
        tx.execute("INSERT INTO time_tracking(item_type,item_id,start_time,end_time,duration_seconds,timer_type) VALUES('TASK',?1,?2,?3,1500,'MANUAL')", params![tasks[0],format!("{}T08:00:00Z",date(0)),format!("{}T08:25:00Z",date(0))])?;
        tx.execute(
            "INSERT INTO settings(key,value) VALUES('developer_sample_data','v1')",
            [],
        )?;
        tx.execute("UPDATE task_boards SET revision=revision+1", [])?;
        validate(&tx)?;
        check_integrity(&tx)?;
        tx.commit()?;
        Ok(true)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn seeds_complete_library_once_and_survives_restart() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("sample.db");
        let mut db = Database::open(&path).unwrap();
        assert!(db.seed_sample_data().unwrap());
        let snapshot = db.snapshot().unwrap();
        assert_eq!(snapshot["tasks"].as_array().unwrap().len(), 18);
        assert_eq!(snapshot["boards"].as_array().unwrap().len(), 4);
        assert!(!db.seed_sample_data().unwrap());
        check_integrity(&db.conn).unwrap();
        assert_eq!(
            db.conn
                .query_row("SELECT count(*) FROM events", [], |r| r.get::<_, i64>(0))
                .unwrap(),
            4
        );
        assert_eq!(
            db.conn
                .query_row("SELECT count(*) FROM notes", [], |r| r.get::<_, i64>(0))
                .unwrap(),
            3
        );
        drop(db);
        let mut reopened = Database::open(path).unwrap();
        assert!(!reopened.seed_sample_data().unwrap());
        assert_eq!(snapshot, reopened.snapshot().unwrap());
    }
    #[test]
    fn refuses_to_seed_existing_content() {
        let mut db = Database::open(":memory:").unwrap();
        db.conn
            .execute("INSERT INTO notes(content) VALUES('Keep my note')", [])
            .unwrap();
        assert!(!db.seed_sample_data().unwrap());
        assert_eq!(db.snapshot().unwrap()["tasks"].as_array().unwrap().len(), 0);
    }
}
