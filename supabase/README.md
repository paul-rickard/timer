# Supabase setup

## Apply the schema

**Option A: dashboard (easiest).** Open **SQL Editor → New query**, paste the contents of `migrations/20261214000000_init.sql`, and click **Run**.

**Option B: CLI.**
```bash
npx supabase login
npx supabase link --project-ref <your-project-ref>
npx supabase db push
```

This creates:

| Table | Purpose |
|---|---|
| `profiles` | One per user (auto-created on sign-up). `is_admin` unlocks the Team tab. |
| `task_types` | The preconfigured tasks shown as tiles. Seeded with 8 examples. |
| `time_entries` | Each block of tracked time. Only one may be running (`ended_at is null`) per user. |
| `timesheets` | A row means that user's day is **submitted and locked**. |

It also creates these RPCs: `switch_task`, `stop_task` and `submit_timesheet`.

Row Level Security rules:
- Users only see their own data.
- Entries on a submitted day can't be inserted, edited or deleted.
- Only `submit_timesheet` can lock a day.
- Users can't make themselves admin.
- Admins can read everything.

## Email one-time codes

**Authentication → Emails → Magic Link** template: make sure the body includes the code, e.g.

```html
<h2>Your Timer sign-in code</h2>
<p style="font-size:28px;letter-spacing:6px"><b>{{ .Token }}</b></p>
```

## Make someone an admin

```sql
update public.profiles set is_admin = true where email = 'you@company.com';
```

## Managing task types

Use **Table Editor → task_types**:
- `name`, `emoji`, `color` (hex like `#FF7675`), `sort_order` (lower comes first).
- Set `active = false` to hide a task without breaking old entries. Don't delete task types that have been used.

## Tests

`tests/run.sh` spins up a throwaway local Postgres, applies a tiny stand-in for Supabase's `auth` schema (`tests/supabase_shim.sql`), runs the migration, then runs `tests/rls.sql`. That file checks:
- switching, stopping and submitting
- that submitted days are locked
- that users can't see each other's data
- that admins can see everything
