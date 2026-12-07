# Calm Plate

A calm, goal-based food tracker. Describe a meal or add up to 6 photos → Claude estimates
calories and macros → you adjust portions → it's saved to your day. Works for **gaining,
losing or maintaining** weight.

**Stack:** Next.js 16 (App Router) on Vercel · Supabase for both login (email magic link,
optional Google) and the Postgres database · Anthropic API (only for food estimates).
Everything runs on free plans.

## How AI credits are kept low
- **One** AI call type: `/api/estimate`. Targets, totals, day score, coaching tips, streaks,
  badges and meal plans are all plain server code (`lib/`), free to run.
- **Cache:** text-only descriptions are hashed; "2 rotis and dal" is only ever paid for once.
- **Daily cap** per user (`AI_DAILY_LIMIT`, default 25).
- Photos are shrunk to 1024 px JPEG in the browser before upload.
- Uses the cheapest model (`claude-haiku-5-5`) with structured output, max 1,000 tokens.

## Setup (≈15 minutes)

1. **Install** (Node 22+): `npm install`
2. **Supabase:** create a project at supabase.com (save the database password it asks for).
   - Project Settings → API → copy the **URL** and **anon** key.
   - Click **Connect** (top of the dashboard) → **Transaction pooler** → copy the connection
     string (port 6543) and put your database password into it. That's `DATABASE_URL`.
   - In **Authentication → URL Configuration** set:
     - Site URL: `http://localhost:3000` (later your Vercel URL)
     - Redirect URLs: `http://localhost:3000/auth/callback`, `https://YOUR-APP.vercel.app/auth/callback`
3. **Anthropic:** create an API key at console.anthropic.com.
4. `cp .env.example .env.local` and fill in the values.
5. **Create tables:** paste `db/schema.sql` into Supabase → **SQL Editor** → Run
   (or run `node --env-file=.env.local scripts/setup-db.mjs`).
6. `npm run dev` → http://localhost:3000

### Optional: Google sign-in
Supabase → Authentication → Providers → Google (add your Google OAuth client), then set
`NEXT_PUBLIC_GOOGLE_AUTH=1`.

## Deploy to Vercel
1. Push this folder to a GitHub repo.
2. vercel.com → Add New Project → import the repo (framework auto-detected).
3. Add the same environment variables from `.env.local`.
4. Deploy, then add `https://YOUR-APP.vercel.app/auth/callback` to Supabase redirect URLs and
   set the Site URL to your Vercel URL.

**Free-plan note:** Supabase pauses a free project after about a week with no activity.
You get a warning email first; opening the project in the dashboard keeps it awake, and a
paused project can be resumed from the dashboard with no data lost.

Supabase's built-in email sender is rate-limited (a few emails per hour). For real users,
connect a free SMTP provider (e.g. Resend) under Authentication → Emails → SMTP settings.

## Project map
```
proxy.ts                  Runs before each page: refreshes login, guards private pages
app/
  page.tsx                Landing page
  login/                  Magic-link sign-in
  auth/callback|signout   Finish sign-in / sign out
  onboarding/             First-time goal setup
  (app)/                  Signed-in area (shared nav)
    today/                Ring, macros, day score, add food, log, weigh-in
    progress/             30-day chart, weight trend, streaks, milestones
    plan/                 Meal plan scaled to your calories and diet
    settings/             Edit goals, sign out
  api/
    estimate/             The ONLY AI call (cache → daily cap → Claude)
    entries/              Save / delete food items
    profile/              Save goals
    weight/               Save a weigh-in
components/               UI pieces (client components are marked "use client")
lib/
  nutrition.ts            Calorie & macro targets (Mifflin-St Jeor), on-target bands
  insights.ts             Day score, coaching text, snack ideas, streaks, badges
  plan.ts                 Meal-plan templates and portion scaling
  ai.ts                   Anthropic call + cache key
  data.ts                 All SQL queries (always scoped to the user)
  validate.ts             Zod schemas for every request body
  db.ts                   Postgres connection (Supabase pooler, via postgres.js)
  dates.ts, meals.ts, auth.ts, supabase/
db/schema.sql             Tables
```

Estimates are approximate and not medical advice.
