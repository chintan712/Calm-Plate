# Calm Plate

A calm, goal-based food tracker. Describe a meal or add up to 6 photos → Claude estimates
calories and macros → you adjust portions → it's saved to your day. Works for **gaining,
losing or maintaining** weight.

**Stack:** Next.js 16 (App Router) on Vercel · Supabase for Google sign-in and the Postgres
database · Anthropic API (only for food estimates). Everything runs on free plans, and there
are no passwords or emails to send, so no SMTP setup is needed.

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
3. **Google sign-in** (one time):
   - In Supabase → **Authentication → Sign In / Providers → Google**, copy the **Callback URL**
     shown there (`https://YOUR-PROJECT.supabase.co/auth/v1/callback`).
   - At console.cloud.google.com: create a project, set up the **OAuth consent screen**
     (External, app name "Calm Plate", your support email), then **Create credentials →
     OAuth client ID → Web application**. Under **Authorized redirect URIs** paste the
     Supabase callback URL. Copy the **Client ID** and **Client secret**.
   - Back in Supabase, turn Google **on** and paste the Client ID and secret. Save.
   - Turn the **Email** provider **off** so accounts can only be created with Google.
   - In Google's consent screen, **Publish** the app (move it out of "Testing"), otherwise
     only listed test users can sign in. Basic sign-in (name and email) needs no review.
4. **Anthropic:** create an API key at console.anthropic.com.
5. `cp .env.example .env.local` and fill in the values.
6. **Create tables:** paste `db/schema.sql` into Supabase → **SQL Editor** → Run
   (or run `node --env-file=.env.local scripts/setup-db.mjs`).
7. `npm run dev` → http://localhost:3000

## Deploy to Vercel
1. Push this folder to a GitHub repo.
2. vercel.com → Add New Project → import the repo (framework auto-detected).
3. Add the same environment variables from `.env.local`.
4. Deploy, then add `https://YOUR-APP.vercel.app/auth/callback` to Supabase redirect URLs and
   set the Site URL to your Vercel URL.

**Free-plan note:** Supabase pauses a free project after about a week with no activity.
You get a warning email first; opening the project in the dashboard keeps it awake, and a
paused project can be resumed from the dashboard with no data lost.

Google blocks sign-in inside some apps' built-in browsers (for example when a link is opened
from Instagram). If that happens, open the site in Safari or Chrome.

## Project map
```
proxy.ts                  Runs before each page: refreshes login, guards private pages
app/
  page.tsx                Landing page
  login/                  Google sign-in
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
