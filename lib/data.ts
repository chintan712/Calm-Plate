// All database reads/writes live here, so pages and API routes stay small.
// Every query is scoped by user_id, so a user can only ever touch their own rows.
import { num, sql } from "./db";
import type { Profile, Totals } from "./nutrition";
import type { FoodItem } from "./validate";

type ProfileRow = {
  name: string | null;
  sex: "female" | "male";
  age: number;
  height_cm: string;
  start_weight_kg: string;
  activity: string;
  goal: Profile["goal"];
  target_weight_kg: string | null;
  pace: Profile["pace"];
  diet: Profile["diet"];
  timezone: string;
};

export async function getProfile(userId: string): Promise<Profile | null> {
  const [r] = await sql<ProfileRow>`select * from profiles where user_id = ${userId}`;
  if (!r) return null;
  return {
    name: r.name,
    sex: r.sex,
    age: r.age,
    heightCm: num(r.height_cm),
    startWeightKg: num(r.start_weight_kg),
    activity: num(r.activity),
    goal: r.goal,
    targetWeightKg: r.target_weight_kg == null ? null : num(r.target_weight_kg),
    pace: r.pace,
    diet: r.diet,
    timezone: r.timezone,
  };
}

export async function saveProfile(userId: string, p: Omit<Profile, "startWeightKg">, currentWeightKg: number) {
  // start_weight_kg is set the first time, and reset only when the goal changes,
  // so the journey bar always measures from where this goal began.
  await sql`
    insert into profiles (user_id, name, sex, age, height_cm, start_weight_kg, activity, goal, target_weight_kg, pace, diet, timezone)
    values (${userId}, ${p.name}, ${p.sex}, ${p.age}, ${p.heightCm}, ${currentWeightKg}, ${p.activity}, ${p.goal},
            ${p.targetWeightKg}, ${p.pace}, ${p.diet}, ${p.timezone})
    on conflict (user_id) do update set
      name = excluded.name, sex = excluded.sex, age = excluded.age, height_cm = excluded.height_cm,
      activity = excluded.activity,
      start_weight_kg = case when profiles.goal <> excluded.goal then excluded.start_weight_kg else profiles.start_weight_kg end,
      goal = excluded.goal, target_weight_kg = excluded.target_weight_kg,
      pace = excluded.pace, diet = excluded.diet, timezone = excluded.timezone, updated_at = now()`;
}

export type Entry = FoodItem & { id: number; meal: string; source: string };

export async function getEntries(userId: string, day: string): Promise<Entry[]> {
  const rows = await sql<Record<string, string>>`
    select id, meal, name, portion, kcal, protein_g, carbs_g, fat_g, fiber_g, source
    from food_entries where user_id = ${userId} and day = ${day} order by created_at`;
  return rows.map((r) => ({
    id: num(r.id),
    meal: r.meal,
    name: r.name,
    portion: r.portion,
    source: r.source,
    kcal: num(r.kcal),
    protein: num(r.protein_g),
    carbs: num(r.carbs_g),
    fat: num(r.fat_g),
    fiber: num(r.fiber_g),
  }));
}

export async function addEntries(userId: string, day: string, meal: string, source: string, items: FoodItem[]) {
  // One round trip for any number of items: unnest() turns parallel arrays into rows.
  await sql`
    insert into food_entries (user_id, day, meal, source, name, portion, kcal, protein_g, carbs_g, fat_g, fiber_g)
    select ${userId}, ${day}::date, ${meal}, ${source}, t.*
    from unnest(
      ${items.map((i) => i.name)}::text[], ${items.map((i) => i.portion)}::text[],
      ${items.map((i) => i.kcal)}::numeric[], ${items.map((i) => i.protein)}::numeric[],
      ${items.map((i) => i.carbs)}::numeric[], ${items.map((i) => i.fat)}::numeric[],
      ${items.map((i) => i.fiber)}::numeric[]
    ) as t(name, portion, kcal, protein_g, carbs_g, fat_g, fiber_g)`;
}

export async function countEntries(userId: string, day: string): Promise<number> {
  const [r] = await sql<{ n: string }>`select count(*) as n from food_entries where user_id = ${userId} and day = ${day}`;
  return num(r?.n);
}

export async function deleteEntry(userId: string, id: number) {
  await sql`delete from food_entries where id = ${id} and user_id = ${userId}`;
}

export type DayTotals = Totals & { day: string };

export async function getDailyTotals(userId: string, from: string, to: string): Promise<DayTotals[]> {
  const rows = await sql<Record<string, string>>`
    select to_char(day, 'YYYY-MM-DD') as day, sum(kcal) as kcal, sum(protein_g) as protein,
           sum(carbs_g) as carbs, sum(fat_g) as fat, sum(fiber_g) as fiber
    from food_entries where user_id = ${userId} and day between ${from} and ${to}
    group by day order by day`;
  return rows.map((r) => ({
    day: r.day,
    kcal: num(r.kcal),
    protein: num(r.protein),
    carbs: num(r.carbs),
    fat: num(r.fat),
    fiber: num(r.fiber),
  }));
}

export async function getLoggedDays(userId: string, since: string): Promise<string[]> {
  const rows = await sql<{ day: string }>`
    select distinct to_char(day, 'YYYY-MM-DD') as day from food_entries
    where user_id = ${userId} and day >= ${since}`;
  return rows.map((r) => r.day);
}

export async function getWeights(userId: string, since: string) {
  const rows = await sql<{ day: string; weight_kg: string }>`
    select to_char(day, 'YYYY-MM-DD') as day, weight_kg from weight_logs
    where user_id = ${userId} and day >= ${since} order by day`;
  return rows.map((r) => ({ day: r.day, weightKg: num(r.weight_kg) }));
}

export async function getLatestWeight(userId: string, onOrBefore: string): Promise<{ day: string; weightKg: number } | null> {
  const [r] = await sql<{ day: string; weight_kg: string }>`
    select to_char(day, 'YYYY-MM-DD') as day, weight_kg from weight_logs
    where user_id = ${userId} and day <= ${onOrBefore} order by day desc limit 1`;
  return r ? { day: r.day, weightKg: num(r.weight_kg) } : null;
}

export async function saveWeight(userId: string, day: string, weightKg: number) {
  await sql`
    insert into weight_logs (user_id, day, weight_kg) values (${userId}, ${day}, ${weightKg})
    on conflict (user_id, day) do update set weight_kg = excluded.weight_kg`;
}

/* ---------- AI cost controls ---------- */

export async function getCachedEstimate(key: string): Promise<unknown | null> {
  const [r] = await sql<{ result: unknown }>`
    update ai_cache set hits = hits + 1 where key = ${key} returning result`;
  return r?.result ?? null;
}

export async function putCachedEstimate(key: string, result: unknown) {
  // Pass the object itself: the driver encodes it as JSON (stringifying first would double-encode it).
  await sql`insert into ai_cache (key, result) values (${key}, ${result}::jsonb) on conflict (key) do nothing`;
}

/** Adds one to today's counter and returns the new count (atomic, so parallel requests can't sneak past). */
export async function bumpAiUsage(userId: string): Promise<number> {
  const [r] = await sql<{ calls: number }>`
    insert into ai_usage (user_id, day, calls) values (${userId}, current_date, 1)
    on conflict (user_id, day) do update set calls = ai_usage.calls + 1
    returning calls`;
  return r.calls;
}

/** Gives back one use when the AI call fails, so errors don't eat into the daily limit. */
export async function refundAiUsage(userId: string) {
  await sql`update ai_usage set calls = greatest(calls - 1, 0) where user_id = ${userId} and day = current_date`;
}
