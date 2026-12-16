# ⏱️ Timer

A playful time-tracking app for work tasks. It runs on **iPhone** (distributed via TestFlight) and in any **web browser**, from one Expo + Supabase codebase.

- **One tap does it all.** Tap a task tile to start it. Tap another to switch (the first one stops automatically). Tap the running one, or **Stop**, to pause.
- **Keep it?** When a timer stops (or you switch tasks), a sheet asks whether to keep the time. **Keep it** is the default; under a minute it says "That was quick" and leads with **Delete it**, so mis-taps are easy to clear.
- **One sheet for the details.** Keeping it opens the entry sheet: task (a dropdown), start/end times, project chips for project work, and a note with recent notes and `#` suggestions. The same sheet opens when you tap a timeline entry, use **＋ Add time**, or tap a tile on a past day.
- **Your day, in colour.** A live ring and timeline show where the time went.
- **Saves itself.** Every tap goes straight to the server. There's nothing to submit. Your 🔥 streak counts consecutive working days with time logged.
- **Fix the past.** Use ‹ › (or tap a day in History) to go back. The app turns spooky 👻 while you edit a past day; **Back to today** returns you.
- **Midnight stops the clock.** A timer running at midnight stops at 00:00.
- **Closed the app with a timer running?** The app sends a heartbeat every minute. If the browser was closed or you were signed out, you'll be asked when you actually stopped before anything is saved. (iPhone apps can't heartbeat in the background, so there it asks after 3 hours away, or if a timer was left running past midnight.)
- **Supervisors.** In History, add the email of the person you report to. They get a **My team** tab showing you and everyone below them (A reports to B, B reports to C: C sees A and B). It's read-only, works before they've signed up, and you can remove it any time.
- **Download my time.** History has a CSV download of your own entries for this week, last week, this month or last month (share sheet on iPhone).
- **Sign in with a PIN.** Confirm your email once, then use email + a 4–6 digit PIN. 5 wrong tries pauses sign-in for 15 minutes; 10 clears the PIN (sign in by email to choose a new one). Change it under **History → Change PIN**.
- **Projects (#tags).** Type `#SYD5-Fitout` in any note to tag time to a shared project: the first use creates it, and everyone gets it as a suggestion. The entry sheet always shows "Which project?" chips, whatever the task: yours first (recent use counts most), then popular in your role, then popular across all roles (by people in the last 15 days). Typing `#` suggests in the same order, or offers a new project. The **Projects** tab totals tagged time by project and role (7/30/90 days) over the entries you can already see. Admins can archive and merge projects there.
- **Feedback.** History → **Send feedback** lets anyone suggest a feature (💡) or report a bug (🐞), and see when it's marked done.
- **Feedback inbox (admins).** Team → **Feedback inbox** lists everyone's ideas and bugs with who sent them, to mark done or delete.
- **Team view (admins).** See everyone's totals by day or week as an org chart, who's tracking right now, then **Export CSV** (with a "Reports to" column).

<p>
  <img src="docs/screenshots/03-today-running.png" width="200" />
  <img src="docs/screenshots/past-day-spooky.png" width="200" />
  <img src="docs/screenshots/welcome-back.png" width="200" />
  <img src="docs/screenshots/07-history.png" width="200" />
  <img src="docs/screenshots/09-team.png" width="200" />
</p>

Timers live in the database (`started_at`), so they keep running if you close the app or switch devices.

## Tech

| | |
|---|---|
| App | Expo SDK 58, React Native, TypeScript, expo-router |
| Data | Supabase (Postgres + Row Level Security, email link once, then email + PIN via the `pin-login` Edge Function), TanStack Query |
| Fun bits | Reanimated, react-native-svg, expo-haptics, confetti |
| Distribution | EAS Build → TestFlight (iOS); `expo export` → any static host (web) |

```
src/app/            screens (expo-router): (tabs)/index · history · team, entry/[id], day/[date], sign-in
src/components/     TaskTile, TimerHero, PastDayHero, DayRing, Timeline, TimerGuardian…
src/lib/            supabase client, data hooks (api.ts), time math, CSV
supabase/           SQL migration + RLS tests
```

## 1. Set up Supabase (once)

See [`supabase/README.md`](supabase/README.md) for the full steps. In short:

1. Run each file in `supabase/migrations/` (in filename order) in the Supabase **SQL Editor**.
2. Under **Authentication → URL Configuration**, set the Site URL to your web app URL and add it to Redirect URLs. On the built-in email sender the email contains a sign-in link (web). For 6-digit codes, which the iPhone app needs, set up custom SMTP, then add `{{ .Token }}` to the **Magic Link** and **Confirm sign up** templates.
   **PIN sign-in:** people confirm their email once (that link above), then choose a 4–6 digit PIN and sign in with email + PIN from then on, on any device, with no email sent. This keeps you well under the built-in sender's hourly limit. The PIN is checked by the `pin-login` Edge Function (`supabase/functions/pin-login`, deployed with JWT verification off). Forgot PIN? "Email me a sign-in link" on the sign-in screen, then choose a new one.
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

**Current setup (done):** the App Store Connect app is **APAC TES Timer** (Apple ID `6847848188`, saved in `eas.json`). The distribution certificate and App Store provisioning profile (team C2U4LC7U3J, valid to Dec 2027) and an App Store Connect API key are stored on EAS, so new versions build and upload without any Apple sign-in:

```bash
npx eas-cli@latest build -p ios --profile production --auto-submit --non-interactive
```

The build number auto-increments. The app is not listed on the App Store: TestFlight builds are only reachable by invited testers. Before the certificate expires in Dec 2027, create a new one (Apple Developer → Certificates) and upload it with `eas credentials`.

## 4. Web version (optional)

Live at **https://apac-tes-timer.expo.app** (EAS Hosting). To redeploy: `npx expo export -p web && npx eas-cli@latest deploy --prod`.


```bash
npm run build:web   # outputs dist/
```

Deploy `dist/` to any static host (Netlify, Vercel, Cloudflare Pages, or `npx eas-cli deploy`). Configure the host to serve `index.html` for unknown paths (SPA fallback). The web version is handy for Android and desktop users.

## Notes

- **Who can sign up?** By default anyone with the app can create an account. To make it invite-only, turn off **Authentication → Sign In / Providers → Allow new users to sign up**, then add people under **Authentication → Users → Add user**.
- **Free tier:** Supabase's built-in email sender is rate-limited (a few emails per hour). For more than a handful of testers, add custom SMTP under **Authentication → Emails**, e.g. Resend or Postmark free tiers. Free projects pause after a week of inactivity.
