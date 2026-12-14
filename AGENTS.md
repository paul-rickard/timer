# Timer: agent notes

Expo SDK 58 app (iOS via EAS/TestFlight + web) backed by Supabase. See README.md.

- Expo changes every SDK. Check versioned docs (https://docs.expo.dev/versions/v58.0.0/) before using Expo APIs, and install native deps with `npx expo install`.
- Routes live in `src/app/`; everything else in `src/components`, `src/lib`, `src/hooks`.
- All data access goes through `src/lib/api.ts` (TanStack Query). Admins can read every row, so "my" queries must filter by `user_id`.
- Schema changes go in a new file under `supabase/migrations/`. Extend `supabase/tests/rls.sql` and run `npm run test:db`.
- Before finishing: `npm run typecheck && npm run lint && npm test`.
