# Supabase setup

## Apply the schema

**Option A: dashboard (easiest).** Open **SQL Editor → New query**, then paste and **Run** each file in `migrations/` in filename order.

**Option B: CLI.**
```bash
npx supabase login
npx supabase link --project-ref <your-project-ref>
npx supabase db push
```

This creates:

| Table | Purpose |
|---|---|
| `profiles` | One per user (auto-created on sign-up). `role_id` is the role they picked. `supervisor_email` is who they report to. `is_admin` unlocks the full Team tab. |
| `roles` | The 12 role types users choose from. |
| `task_types` | The preconfigured tasks shown as tiles, one list per role (`role_id`), each with a `description` shown in the app. |
| `time_entries` | Each block of tracked time. Only one may be running (`ended_at is null`) per user. `last_seen_at` is the running timer's latest heartbeat. |
| `projects` | Shared #tags (`slug` lower-case, `name` as first typed). Created automatically the first time a note uses the tag. `archived` hides it from suggestions; `merged_into` points a duplicate at the real one. |
| `entry_projects` | Which entries carry which project. Kept in step with notes by a trigger, so nothing writes it directly. |
| `feedback` | Ideas and bug reports sent from the app (`kind` idea/bug, `message`, `context` = platform and version, `status` new/done). |
| `timesheets` | Legacy (from when days were submitted). No longer used. |

It also creates these RPCs: `switch_task`, `stop_task(p_at)` (stop now or at a given time, clamped to now), `heartbeat` (an open app is still watching the running timer), `project_suggestions()` (per-project counts for ranking the stop sheet: never notes or names) and `merge_projects(from, into)` (admins).

Row Level Security rules:
- Users only see their own data.
- Users can add, edit and delete their own entries on any day.
- Supervisors can read (not change) the profiles and entries of everyone below them. The chain follows `supervisor_email` → the supervisor's sign-in email, and only the person reporting can set it.
- Users can set their own role, but can't make themselves admin.
- Roles and task types are read-only from the app.
- Admins can read everything.
- Everyone signed in can see the list of project names and the people/hours counts behind the suggestions. Project **totals** follow entry visibility: your own, your reports' if you're a supervisor, everyone's for admins. Only admins archive or merge projects.
- Anyone signed in can send feedback and see what they sent. Only admins see everyone's, mark it done or delete it. Nobody can edit a message after sending.

## PIN sign-in

After the first emailed sign-in, everyone chooses a 4–6 digit PIN (existing users are asked once, next time they open the app).

- PINs are bcrypt hashes in `private.pins`, which the API can't read at all.
- `set_pin(p_pin)` / `has_pin()`: signed-in users, own PIN only. Weak PINs (repeats, runs like 1234) are refused.
- `check_pin(p_email, p_pin)`: service role only, called by the `pin-login` Edge Function. 5 wrong in a row locks for 15 minutes; 10 wrong deletes the PIN. Unknown emails and accounts without a PIN look the same as a wrong PIN.
- On a correct PIN the function makes a one-time magic-link token (no email is sent) and the app exchanges it for a normal session.
- Redeploy the function from `functions/pin-login/index.ts` with **Verify JWT off** (callers aren't signed in yet).
- To clear someone's PIN by hand (they then sign in by email and choose a new one): `delete from private.pins where user_id = '…';`

## Email one-time codes (optional, needs custom SMTP)

**Authentication → Emails → Magic Link** template: make sure the body includes the code, e.g.

```html
<h2>Your Timer sign-in code</h2>
<p style="font-size:28px;letter-spacing:6px"><b>{{ .Token }}</b></p>
```

## Make someone an admin

```sql
update public.profiles set is_admin = true where email = 'you@company.com';
```

## Managing roles and task types

The role and task lists come from `seed/roles.mjs`, which is the source of truth. It holds the roles, each role's tasks and definitions, and the emoji/colour rules. `npm run seed:roles` regenerates `migrations/20261214000300_roles.sql` from it.

- **Small tweaks** (rename a task, fix a definition, reorder, hide): use **Table Editor → task_types** (`name`, `description`, `emoji`, `color`, `sort_order`, `active`) or **roles**.
- **New role or task:** insert a row in `roles` or `task_types` (set `role_id`). Or add it to `seed/roles.mjs` and write a new migration with just the inserts.
- Set `active = false` to hide a task without breaking old entries. Don't delete task types that have been used.
- `project_based` (true/false) marks project work: those tasks show "Which project?" chips when the timer stops. It was set by name (project, construction, deployment, capacity, liquid cooling, MOP review, lifecycle planning, pre-sales, installation, commissioning). Flip it per task in the Table Editor. New tasks default to false.
- People pick their role on first sign-in and can change it from **History → Change role**. Time already logged keeps its original task.

## Tests

`tests/run.sh` spins up a throwaway local Postgres, applies a tiny stand-in for Supabase's `auth` schema (`tests/supabase_shim.sql`), runs the migration, then runs `tests/rls.sql`. That file checks:
- switching, stopping (incl. at a given time) and heartbeats
- that past days stay editable
- the supervisor chain: who can see whom, read-only, and that loops don't hang
- that users can't see each other's data
- that admins can see everything
- that roles are seeded, users can set only their own role, and roles are read-only
