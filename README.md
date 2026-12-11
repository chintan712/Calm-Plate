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
- **Your own foods first:** every food you log is saved per unit ("roti" per piece, "milk" per
  cup) in `user_foods`. Type one dish per line; a line made only of foods you've logged before
  ("2 rotis", "a cup of milk, 2 slices bread") is worked out from your values with no AI call.
  Edit or remove saved foods under Settings, My foods.
- **Shared cache:** each text dish line is hashed; "2 rotis with ghee" is only ever paid for once.
- **Fast lookups:** each user's food list is cached in Upstash Redis (optional, free tier). Without
  it, the app reads the same list from Postgres.
- **Daily cap** per user (`AI_DAILY_LIMIT`, default 25).
- Photos are shrunk to 1024 px JPEG in the browser before upload.
- Uses the cheapest model (`claude-haiku-5-5`) with structured output. For more accurate
  estimates at a higher cost, set `ANTHROPIC_MODEL` to a larger model such as `claude-sonnet-5-5`.

## How estimates stay accurate
- Claude lists each part of a dish with its amount (e.g. 2 piece roti, 1 tsp ghee) and the
  server adds up the totals, so the sums are always exact.
- It works out grams first, uses standard composition values (IFCT 2017, USDA) and a built-in
  reference table of common home foods, and checks kcal against 4 x protein + 4 x carbs + 9 x fat.
- Your own saved values for a food always win over its general estimate.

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
5. **Upstash Redis (optional, free):** at upstash.com create a Redis database, open its
   **REST API** section and copy `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.
   (Adding Upstash through Vercel's Marketplace sets `KV_REST_API_URL` and `KV_REST_API_TOKEN`
   instead; both work.) Skip this and the app simply reads from Postgres.
6. Create `.env.local` with `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
   `DATABASE_URL`, `ANTHROPIC_API_KEY` and, if you set up Upstash, its two values.
7. **Create tables:** paste `db/schema.sql` into Supabase → **SQL Editor** → Run
   (or run `node --env-file=.env.local scripts/setup-db.mjs`). Safe to run again after an
   update: it only adds what's missing.
8. `npm run dev` → http://localhost:3000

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

## Security

**Built into the code**
- **Sign-in:** Google only, through Supabase. Every page and API route checks the session.
- **Your data stays yours:** every database query is filtered by the signed-in user's id, and
  Row Level Security blocks Supabase's public API from the tables entirely.
- **Input checks:** every request body is validated with Zod; SQL always uses parameters, so
  SQL injection isn't possible.
- **Prompt injection:** user text is fenced off as data and the AI is told never to follow
  instructions inside it. Its answer must match a fixed JSON shape, numbers are clamped, and
  links, emails and markup are stripped before anything is shown or cached. React also
  escapes all text, so AI output can never run as code.
- **Abuse limits:** 25 AI estimates per user per day (failed calls don't count), 150 logged
  items per day, 500 characters of text and 6 photos per estimate.
- **Cross-site requests (CSRF):** data-changing requests from other websites are refused.
- **Browser headers:** no framing by other sites, no MIME sniffing, HTTPS enforced, unused
  device features (camera, microphone, location) switched off.
- **Secrets:** only in `.env.local` (never committed) and Vercel's environment variables.

**Account settings worth turning on**
- Anthropic console: set a **monthly spend limit**.
- GitHub: enable **Dependabot alerts** (Settings, Code security).
- Vercel: **Firewall** tab, turn on Bot protection; use **Attack Challenge Mode** if you're
  ever flooded with traffic.
- Supabase: keep only the Google provider enabled.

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
    estimate/             The ONLY AI call (your foods → cache → daily cap → Claude)
    entries/              Save / delete food items, learn your foods
    foods/                Remove one of your saved foods
    profile/              Save goals
    weight/               Save a weigh-in
components/               UI pieces (client components are marked "use client")
lib/
  drafts.ts               Keeps unsaved text, photos and form changes through tab switches
  nutrition.ts            Calorie & macro targets (Mifflin-St Jeor), on-target bands
  insights.ts             Day score, coaching text, snack ideas, streaks, badges
  plan.ts                 Meal-plan templates and portion scaling
  ai.ts                   Anthropic call, reference values, cache key
  foods.ts                Your food list: reading dish lines, per-unit maths
  redis.ts                Optional Upstash Redis cache (REST)
  data.ts                 All SQL queries (always scoped to the user)
  validate.ts             Zod schemas for every request body
  db.ts                   Postgres connection (Supabase pooler, via postgres.js)
  dates.ts, meals.ts, auth.ts, supabase/
db/schema.sql             Tables
```

Estimates are approximate and not medical advice.
