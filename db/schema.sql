-- Calm Plate: database schema (Supabase Postgres)
-- Run once: paste into Supabase → SQL Editor → Run   (or: node --env-file=.env.local scripts/setup-db.mjs)
-- user_id is the Supabase Auth user id (a uuid). These tables live in the "public" schema
-- and are only reached by the app's server (never directly from the browser).

create table if not exists profiles (
  user_id           uuid primary key,
  name              text,
  sex               text not null check (sex in ('female', 'male')),
  age               int  not null check (age between 13 and 100),
  height_cm         numeric(5,1) not null check (height_cm between 120 and 230),
  start_weight_kg   numeric(5,1) not null check (start_weight_kg between 25 and 300),
  activity          numeric(4,3) not null default 1.375,
  goal              text not null check (goal in ('gain', 'lose', 'maintain')),
  target_weight_kg  numeric(5,1),
  pace              text not null default 'steady' check (pace in ('gentle', 'steady', 'faster')),
  diet              text not null default 'veg' check (diet in ('veg', 'nonveg', 'vegan')),
  timezone          text not null default 'UTC',
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create table if not exists food_entries (
  id          bigint generated always as identity primary key,
  user_id     uuid not null,
  day         date not null,                -- the user's local calendar day
  meal        text not null check (meal in ('breakfast', 'snack_am', 'lunch', 'snack_pm', 'dinner', 'other')),
  name        text not null,
  portion     text not null default '',
  kcal        numeric(7,1) not null check (kcal >= 0),
  protein_g   numeric(6,1) not null default 0,
  carbs_g     numeric(6,1) not null default 0,
  fat_g       numeric(6,1) not null default 0,
  fiber_g     numeric(6,1) not null default 0,
  source      text not null default 'ai' check (source in ('ai', 'cache', 'manual')),
  created_at  timestamptz not null default now()
);
create index if not exists food_entries_user_day on food_entries (user_id, day);
-- What each logged dish was made of: [{ food, qty, unit, kcal, protein, carbs, fat, fiber }].
alter table food_entries add column if not exists ingredients jsonb;

-- Each user's own foods, per 1 unit ("roti" per piece, "milk" per cup), learned from what they log.
-- A new dish made only of known foods is worked out from these, with no AI call.
-- Up to 1000 per user; the app also caches this list in Redis (Upstash) when configured.
create table if not exists user_foods (
  id          bigint generated always as identity primary key,
  user_id     uuid not null,
  food_key    text not null,                -- normalised name used for matching, e.g. "roti"
  name        text not null,                -- shown to the user
  unit        text not null check (unit in ('piece', 'cup', 'glass', 'bowl', 'plate', 'slice', 'tsp', 'tbsp', 'g', 'ml', 'serving')),
  kcal        numeric(9,3) not null check (kcal >= 0),   -- all values are for 1 unit
  protein_g   numeric(9,3) not null default 0,
  carbs_g     numeric(9,3) not null default 0,
  fat_g       numeric(9,3) not null default 0,
  fiber_g     numeric(9,3) not null default 0,
  uses        int not null default 1,
  updated_at  timestamptz not null default now(),
  unique (user_id, food_key, unit)
);

create table if not exists weight_logs (
  user_id    uuid not null,
  day        date not null,
  weight_kg  numeric(5,1) not null check (weight_kg between 25 and 300),
  primary key (user_id, day)
);

-- Text-only estimates are cached per dish line so "2 rotis with ghee" is only paid for once, for everyone.
create table if not exists ai_cache (
  key         text primary key,             -- sha256 of the normalised dish line
  result      jsonb not null,
  hits        int not null default 0,
  created_at  timestamptz not null default now()
);

-- Per-user daily counter so one person can't burn through your credits.
create table if not exists ai_usage (
  user_id  uuid not null,
  day      date not null,
  calls    int not null default 0,
  primary key (user_id, day)
);

-- The app talks to these tables only from its server, with the database password.
-- Turn on Row Level Security with no policies so Supabase's public Data API
-- (which uses the anon key that is visible in the browser) can't read or write them.
alter table profiles     enable row level security;
alter table food_entries enable row level security;
alter table weight_logs  enable row level security;
alter table ai_cache     enable row level security;
alter table ai_usage     enable row level security;
alter table user_foods   enable row level security;
