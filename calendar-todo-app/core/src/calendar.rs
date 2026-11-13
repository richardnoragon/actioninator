//! Existing calendar/search entry points share the real database connection.
use super::*;
impl Database {
    pub fn categories(&self) -> Result<Value> {
        rows(&self.conn, "SELECT * FROM categories ORDER BY name,id")
    }
    pub fn calendar_events(&self, start: &str, end: &str) -> Result<Value> {
        let mut stmt=self.conn.prepare("SELECT id,title,description,start_time,end_time,is_all_day,location,priority,category_id,recurring_rule_id FROM events WHERE datetime(start_time)<=datetime(?2) AND datetime(end_time)>=datetime(?1) ORDER BY start_time,id")?;
        let values=stmt.query_map(params![start,end],|r|Ok(json!({"id":r.get::<_,i64>(0)?,"title":r.get::<_,String>(1)?,"description":r.get::<_,Option<String>>(2)?,"start_time":r.get::<_,String>(3)?,"end_time":r.get::<_,String>(4)?,"is_all_day":r.get::<_,bool>(5)?,"location":r.get::<_,Option<String>>(6)?,"priority":r.get::<_,i64>(7)?,"category_id":r.get::<_,Option<i64>>(8)?,"recurring_rule_id":r.get::<_,Option<i64>>(9)?})))?.collect::<std::result::Result<Vec<_>,_>>()?;
        Ok(json!(values))
    }
    pub fn save_event(&self, event: &Value) -> Result<i64> {
        let title = txt(event, "title")?;
        let start = txt(event, "start_time")?;
        let end = txt(event, "end_time")?;
        let valid:bool=self.conn.query_row("SELECT datetime(?1) IS NOT NULL AND datetime(?2) IS NOT NULL AND datetime(?1)<=datetime(?2)",params![start,end],|r|r.get(0))?;
        if !valid {
            return Err(fail("VALIDATION", "Event end must follow a valid start"));
        }
        let id = event["id"].as_i64();
        if let Some(id) = id {
            let changed=self.conn.execute("UPDATE events SET title=?1,description=?2,start_time=?3,end_time=?4,is_all_day=?5,location=?6,priority=?7,category_id=?8,recurring_rule_id=?9 WHERE id=?10",params![title,event["description"].as_str(),start,end,event["is_all_day"].as_bool().unwrap_or(false),event["location"].as_str(),event["priority"].as_i64().unwrap_or(3),event["category_id"].as_i64(),event["recurring_rule_id"].as_i64(),id])?;
            if changed == 0 {
                return Err(fail("NOT_FOUND", "Event not found"));
            }
            Ok(id)
        } else {
            self.conn.execute("INSERT INTO events(title,description,start_time,end_time,is_all_day,location,priority,category_id,recurring_rule_id) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9)",params![title,event["description"].as_str(),start,end,event["is_all_day"].as_bool().unwrap_or(false),event["location"].as_str(),event["priority"].as_i64().unwrap_or(3),event["category_id"].as_i64(),event["recurring_rule_id"].as_i64()])?;
            Ok(self.conn.last_insert_rowid())
        }
    }
    pub fn delete_event(&self, id: i64) -> Result<()> {
        self.conn.execute("DELETE FROM events WHERE id=?1", [id])?;
        Ok(())
    }
    pub fn search_entities(&self, query: &str, kind: Option<&str>) -> Result<Value> {
        if query.len() > 1024 {
            return Err(fail("VALIDATION", "Search text is limited to 1024 bytes"));
        }
        let mut found = Vec::new();
        if kind.is_none() || kind == Some("TASK") {
            found.extend(self.search(query)?.as_array().unwrap().iter().cloned());
        }
        for domain in ["EVENT", "NOTE"] {
            if kind.is_none() || kind == Some(domain) {
                let results = self
                    .search_extended(
                        query,
                        crate::search_store::SearchFilter {
                            kind: Some(domain.into()),
                            ..Default::default()
                        },
                    )
                    .map_err(|e| fail("SEARCH", e))?;
                for result in results {
                    found.push(
                        serde_json::to_value(result).map_err(|e| fail("SEARCH", e.to_string()))?,
                    );
                }
            }
        }
        // Task-specific filtering uses all matches before applying project status.
        // The combined UI result set is bounded; domain filters can refine it.
        if kind.is_none() {
            found.truncate(200);
        }
        Ok(json!(found))
    }
}
