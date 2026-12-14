# ⏱️ Timer

A playful time-tracking app for work tasks. It runs on **iPhone** (distributed via TestFlight) and in any **web browser**, from one Expo + Supabase codebase.

- **One tap does it all.** Tap a task tile to start it. Tap another to switch (the first one stops automatically). Tap the running one, or **Stop**, to pause.
- **Your day, in colour.** A live ring and timeline show where the time went. Tap any entry to fix its times, change its task or add a note, or use **＋ Add time** for things you forgot to track.
- **Submit the day.** 🚀 shows a summary and fires confetti, then locks the day. Your 🔥 streak counts consecutive working days you've submitted.
- **Team view (admins).** See everyone's totals and submission status by day or week, then **Export CSV**.

<p>
  <img src="docs/screenshots/03-today-running.png" width="200" />
  <img src="docs/screenshots/06-celebration.png" width="200" />
  <img src="docs/screenshots/07-history.png" width="200" />
  <img src="docs/screenshots/09-team.png" width="200" />
</p>

Timers live in the database (`started_at`), so they keep running if you close the app or switch devices.

## Tech

| | |
|---|---|
| App | Expo SDK 58, React Native, TypeScript, expo-router |
| Data | Supabase (Postgres + Row Level Security, email one-time-code auth), TanStack Query |
| Fun bits | Reanimated, react-native-svg, expo-haptics, confetti |
| Distribution | EAS Build → TestFlight (iOS); `expo export` → any static host (web) |

```
src/app/            screens (expo-router): (tabs)/index · history · team, entry/[id], day/[date], sign-in
src/components/     TaskTile, TimerHero, DayRing, Timeline, SubmitBar, Celebration…
src/lib/            supabase client, data hooks (api.ts), time math, CSV
supabase/           SQL migration + RLS tests
```

## 1. Set up Supabase (once)

See [`supabase/README.md`](supabase/README.md) for the full steps. In short:

1. Run each file in `supabase/migrations/` (in filename order) in the Supabase **SQL Editor**.
2. Under **Authentication → URL Configuration**, set the Site URL to your web app URL and add it to Redirect URLs. On the built-in email sender the email contains a sign-in link (web). For 6-digit codes, which the iPhone app needs, set up custom SMTP, then add `{{ .Token }}` to the **Magic Link** and **Confirm sign up** templates.
3. Sign in once in the app, then make yourself admin:
   `update profiles set is_admin = true where email = 'you@company.com';`
4. Roles and their task types are seeded by the migrations (12 roles, 195 tasks). Tweak them in **Table Editor → task_types / roles**. Everyone picks their role on first sign-in. See `supabase/README.md`.

## 2. Run locally

```bash
cp .env.example .env   # add your Supabase URL + anon/publishable key
npm install
npm run web            # opens in the browser
npm start              # scan the QR code with Expo Go on your phone
```

Checks:

```bash
npm run typecheck && npm run lint && npm test
npm run test:db        # migration + RLS tests on a throwaway local Postgres (needs Postgres installed)
```

## 3. Ship to TestFlight

You need an [Apple Developer account](https://developer.apple.com/programs/) ($99/yr) and a free [Expo account](https://expo.dev/signup). You don't need a Mac: EAS builds in the cloud.

1. Set a unique bundle id in `app.json` → `expo.ios.bundleIdentifier` (currently `com.paulrickard.timer`).
2. Add the Supabase values as EAS environment variables (plain-text/visible is fine, since the anon key is public):
   ```bash
   npx eas-cli@latest login
   npx eas-cli@latest init
   npx eas-cli@latest env:create --name EXPO_PUBLIC_SUPABASE_URL --value https://xxxx.supabase.co --environment production --visibility plaintext
   npx eas-cli@latest env:create --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value <anon-key> --environment production --visibility plaintext
   ```
3. Build and upload:
   ```bash
   npx eas-cli@latest build -p ios --profile production
   npx eas-cli@latest submit -p ios --latest
   ```
   EAS walks you through signing in to Apple and creates the certificates and the App Store Connect app for you.
4. In [App Store Connect](https://appstoreconnect.apple.com) → your app → **TestFlight**, add testers by email:
   - **Internal**: up to 100 people on your Apple team, available immediately.
   - **External**: up to 10,000, after a light one-off Beta App Review.

   Testers install the TestFlight app and accept the invite.

For later updates, run `build` and `submit` again (the build number auto-increments). JS-only changes can also go out instantly with `eas update`.

## 4. Web version (optional)

Live at **https://chuckious-tes-timer.expo.app** (EAS Hosting). To redeploy: `npx expo export -p web && npx eas-cli@latest deploy --prod`.


```bash
npm run build:web   # outputs dist/
```

Deploy `dist/` to any static host (Netlify, Vercel, Cloudflare Pages, or `npx eas-cli deploy`). Configure the host to serve `index.html` for unknown paths (SPA fallback). The web version is handy for Android and desktop users.

## Notes

- **Who can sign up?** By default anyone with the app can create an account. To make it invite-only, turn off **Authentication → Sign In / Providers → Allow new users to sign up**, then add people under **Authentication → Users → Add user**.
- **Unlocking a submitted day:** delete that row from the `timesheets` table in Supabase.
- **Free tier:** Supabase's built-in email sender is rate-limited (a few emails per hour). For more than a handful of testers, add custom SMTP under **Authentication → Emails**, e.g. Resend or Postmark free tiers. Free projects pause after a week of inactivity.
