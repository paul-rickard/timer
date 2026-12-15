export type Role = {
  id: string;
  name: string;
  sort_order: number;
  active: boolean;
};

export type TaskType = {
  id: string;
  role_id: string | null;
  name: string;
  /** Definition: what time belongs in this task. One item per line. */
  description: string;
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
  /** Last heartbeat from an open app while this timer ran. */
  last_seen_at?: string;
};

export type Profile = {
  id: string;
  email: string | null;
  display_name: string | null;
  is_admin: boolean;
  role_id: string | null;
  /** Lower-case email of the person this user reports to. */
  supervisor_email: string | null;
};

export type FeedbackKind = 'idea' | 'bug';

export type Feedback = {
  id: string;
  user_id: string;
  kind: FeedbackKind;
  message: string;
  /** Where it was sent from, e.g. "ios · v1.0.0". */
  context: string | null;
  status: 'new' | 'done';
  created_at: string;
  /** Sender, joined in for admins. */
  profile?: Pick<Profile, 'display_name' | 'email'> | null;
};
