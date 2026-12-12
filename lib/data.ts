// All database reads/writes live here, so pages and API routes stay small.
// Every query is scoped by user_id, so a user can only ever touch their own rows.
import { num, sql } from "./db";
import type { Unit, UserFood } from "./foods";
import type { Profile, Totals } from "./nutrition";
import { cacheGet, cacheGetFresh, cacheGetMany, cacheSet } from "./redis";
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
    insert into food_entries (user_id, day, meal, source, name, portion, kcal, protein_g, carbs_g, fat_g, fiber_g, ingredients)
    select ${userId}, ${day}::date, ${meal}, ${source}, t.*
    from unnest(
      ${items.map((i) => i.name)}::text[], ${items.map((i) => i.portion)}::text[],
      ${items.map((i) => i.kcal)}::numeric[], ${items.map((i) => i.protein)}::numeric[],
      ${items.map((i) => i.carbs)}::numeric[], ${items.map((i) => i.fat)}::numeric[],
      ${items.map((i) => i.fiber)}::numeric[],
      ${items.map((i) => (i.ingredients?.length ? JSON.stringify(i.ingredients) : null))}::jsonb[]
    ) as t(name, portion, kcal, protein_g, carbs_g, fat_g, fiber_g, ingredients)`;
}

/* ---------- each user's own food list (per unit): Redis first, Postgres keeps everything ---------- */
//
// Postgres (user_foods) is the permanent copy. Redis holds each user's most used foods (up to
// HOT_FOODS), written on every save, so a repeat dish needs no database call and no AI call.
// Every read restarts the expiry, so foods logged often stay in Redis.

const MAX_FOODS = 1000; // per user in Postgres; the least used are dropped beyond this
const HOT_FOODS = 300; // per user in Redis, most used first
const FOODS_TTL = 60 * 60 * 24 * 7; // seconds since the last read or save
const foodsCacheKey = (userId: string) => `calmplate:foods:v2:${userId}`;
const foodId = (f: Pick<UserFood, "key" | "unit">) => `${f.key}|${f.unit}`;

/** complete: Redis has every food the user has, so a food missing here is unknown (no need to ask Postgres). */
export type HotFoods = { complete: boolean; foods: UserFood[] };

const toFood = (r: Record<string, string>): UserFood => ({
  key: r.food_key,
  name: r.name,
  unit: r.unit as Unit,
  kcal: num(r.kcal),
  protein: num(r.protein_g),
  carbs: num(r.carbs_g),
  fat: num(r.fat_g),
  fiber: num(r.fiber_g),
  uses: num(r.uses),
});

/** The user's most used foods. From Redis when it has them, else from Postgres (then saved to Redis). */
export async function getHotFoods(userId: string): Promise<HotFoods & { from: "redis" | "db" }> {
  const cached = await cacheGetFresh<HotFoods>(foodsCacheKey(userId), FOODS_TTL);
  if (cached && Array.isArray(cached.foods)) return { ...cached, from: "redis" };
  const rows = await sql<Record<string, string>>`
    select food_key, name, unit, kcal, protein_g, carbs_g, fat_g, fiber_g, uses from user_foods
    where user_id = ${userId} order by uses desc, updated_at desc limit ${HOT_FOODS + 1}`;
  const hot: HotFoods = { complete: rows.length <= HOT_FOODS, foods: rows.slice(0, HOT_FOODS).map(toFood) };
  await cacheSet(foodsCacheKey(userId), hot, FOODS_TTL);
  return { ...hot, from: "db" };
}

/** Specific foods from Postgres: only for users with more foods than Redis holds. */
export async function getFoodsByKeys(userId: string, keys: string[]): Promise<UserFood[]> {
  if (!keys.length) return [];
  const rows = await sql<Record<string, string>>`
    select food_key, name, unit, kcal, protein_g, carbs_g, fat_g, fiber_g, uses from user_foods
    where user_id = ${userId} and food_key = any(${keys}::text[])`;
  return rows.map(toFood);
}

/** Every saved food, A to Z, for the Settings list. */
export async function getAllUserFoods(userId: string): Promise<UserFood[]> {
  const rows = await sql<Record<string, string>>`
    select food_key, name, unit, kcal, protein_g, carbs_g, fat_g, fiber_g, uses from user_foods
    where user_id = ${userId} order by name, unit limit ${MAX_FOODS}`;
  return rows.map(toFood);
}

/** Changes the user's Redis copy in place. If Redis has no copy, nothing to do: the next read loads it. */
async function updateHotFoods(userId: string, change: (foods: Map<string, UserFood>) => void) {
  const cached = await cacheGet<HotFoods>(foodsCacheKey(userId));
  if (!cached || !Array.isArray(cached.foods)) return;
  const map = new Map(cached.foods.map((f) => [foodId(f), f]));
  change(map);
  const foods = [...map.values()].sort((a, b) => (b.uses ?? 0) - (a.uses ?? 0));
  await cacheSet(foodsCacheKey(userId), { complete: cached.complete && foods.length <= HOT_FOODS, foods: foods.slice(0, HOT_FOODS) }, FOODS_TTL);
}

/** Learns from a saved meal: the latest values for a food and unit replace the older ones, in Postgres and Redis. */
export async function saveUserFoods(userId: string, list: UserFood[]) {
  // One row per food and unit (the last one wins), or the upsert would touch a row twice.
  const foods = [...new Map(list.map((f) => [foodId(f), f])).values()];
  if (!foods.length) return;
  const saved = await sql<Record<string, string>>`
    insert into user_foods (user_id, food_key, name, unit, kcal, protein_g, carbs_g, fat_g, fiber_g)
    select ${userId}, t.*
    from unnest(
      ${foods.map((f) => f.key)}::text[], ${foods.map((f) => f.name)}::text[], ${foods.map((f) => f.unit)}::text[],
      ${foods.map((f) => f.kcal)}::numeric[], ${foods.map((f) => f.protein)}::numeric[],
      ${foods.map((f) => f.carbs)}::numeric[], ${foods.map((f) => f.fat)}::numeric[],
      ${foods.map((f) => f.fiber)}::numeric[]
    ) as t(food_key, name, unit, kcal, protein_g, carbs_g, fat_g, fiber_g)
    on conflict (user_id, food_key, unit) do update set
      name = excluded.name, kcal = excluded.kcal, protein_g = excluded.protein_g, carbs_g = excluded.carbs_g,
      fat_g = excluded.fat_g, fiber_g = excluded.fiber_g, uses = user_foods.uses + 1, updated_at = now()
    returning food_key, name, unit, kcal, protein_g, carbs_g, fat_g, fiber_g, uses`;
  await sql`
    delete from user_foods where user_id = ${userId} and id in (
      select id from user_foods where user_id = ${userId} order by uses desc, updated_at desc offset ${MAX_FOODS})`;
  await updateHotFoods(userId, (map) => {
    for (const f of saved.map(toFood)) map.set(foodId(f), f);
  });
}

export async function deleteUserFood(userId: string, key: string, unit: string) {
  await sql`delete from user_foods where user_id = ${userId} and food_key = ${key} and unit = ${unit}`;
  await updateHotFoods(userId, (map) => void map.delete(foodId({ key, unit: unit as Unit })));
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

// Shared answers for a text dish line: Redis first, Postgres as the lasting copy.
const LINE_TTL = 60 * 60 * 24 * 30; // seconds
const lineRedisKey = (key: string) => `calmplate:line:${key}`;

/** Cached answers for several lines: key → result. dbQueried says whether Postgres had to be asked. */
export async function getCachedEstimates(keys: string[]): Promise<{ hits: Map<string, unknown>; dbQueried: boolean }> {
  const hits = new Map<string, unknown>();
  if (!keys.length) return { hits, dbQueried: false };
  const fromRedis = await cacheGetMany<unknown>(keys.map(lineRedisKey));
  keys.forEach((k, i) => fromRedis[i] != null && hits.set(k, fromRedis[i]));
  const missing = keys.filter((k) => !hits.has(k));
  if (!missing.length) return { hits, dbQueried: false };
  const rows = await sql<{ key: string; result: unknown }>`
    update ai_cache set hits = hits + 1 where key = any(${missing}::text[]) returning key, result`;
  for (const r of rows) {
    hits.set(r.key, r.result);
    await cacheSet(lineRedisKey(r.key), r.result, LINE_TTL); // next time, straight from Redis
  }
  return { hits, dbQueried: true };
}

export async function putCachedEstimate(key: string, result: unknown) {
  // Pass the object itself: the driver encodes it as JSON (stringifying first would double-encode it).
  await sql`insert into ai_cache (key, result) values (${key}, ${result}::jsonb) on conflict (key) do nothing`;
  await cacheSet(lineRedisKey(key), result, LINE_TTL);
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
