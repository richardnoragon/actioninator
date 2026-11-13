export interface Event {
  id?: number;
  original_start_time?: string;
  original_local_date?: string;
  local_start_time?: string;
  local_end_time?: string;
  title: string;
  description?: string;
  start_time?: string;
  end_time?: string;
  is_all_day?: boolean;
  location?: string;
  priority?: number;
  category_id?: number;
  recurring_rule_id?: number;
}
