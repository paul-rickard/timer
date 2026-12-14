export type TaskType = {
  id: string;
  name: string;
  emoji: string;
  color: string;
  sort_order: number;
  active: boolean;
};

export type TimeEntry = {
  id: string;
  user_id: string;
  task_type_id: string;
  work_date: string; // YYYY-MM-DD (user's local date)
  started_at: string; // ISO timestamp
  ended_at: string | null;
  note: string | null;
};

export type Timesheet = {
  user_id: string;
  work_date: string;
  submitted_at: string;
  total_seconds: number;
};

export type Profile = {
  id: string;
  email: string | null;
  display_name: string | null;
  is_admin: boolean;
};
