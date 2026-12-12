// POST /api/estimate: returns one item per dish line (plus dishes seen in photos) for the user
// to review; nothing is saved yet. Each line is answered by the cheapest source that knows it:
//   1) the user's own saved foods, from Redis (no database call, no AI: "2 rotis" = 2 x their roti)
//   2) the shared cache of earlier answers for the same line (Redis, then Postgres)
//   3) Claude, given the user's matching saved foods so its numbers agree with theirs
// The profile (for the diet) is only read when steps 2 or 3 are needed.
import { jsonError, currentUserId } from "@/lib/auth";
import { estimateFood, lineCacheKey, type AiResult } from "@/lib/ai";
import { bumpAiUsage, getCachedEstimates, getFoodsByKeys, getHotFoods, getProfile, putCachedEstimate, refundAiUsage } from "@/lib/data";
import { dishLines, indexFoods, lineFoodKeys, relevantFoods, resolveLine, sumNutrients, type DishItem } from "@/lib/foods";
import type { Diet } from "@/lib/nutrition";
import { EstimateSchema, IngredientSchema, type Ingredient } from "@/lib/validate";

export const maxDuration = 30; // seconds; photos can take a little longer

const DAILY_LIMIT = Number(process.env.AI_DAILY_LIMIT || 25);
const MAX_ITEMS = 20;

export async function POST(req: Request) {
  const userId = await currentUserId();
  if (!userId) return jsonError("Please sign in again.", 401);

  const parsed = EstimateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(parsed.error.issues[0]?.message ?? "Invalid request", 400);
  const { text, images } = parsed.data;

  const lines = dishLines(text);
  const trace = { foods: "", db: 0, fromMine: 0, fromCache: 0, ai: false };

  // 1) The user's own foods: their most used ones come from Redis.
  const hot = await getHotFoods(userId);
  trace.foods = hot.from;
  if (hot.from === "db") trace.db++;
  let foods = hot.foods;
  let index = indexFoods(foods);
  const slots: (DishItem | null)[] = lines.map((l) => resolveLine(l, index));
  let pending = lines.map((line, i) => ({ line, i })).filter((p) => !slots[p.i]);

  // Only users with more foods than Redis holds: look up just the missing names in Postgres.
  if (pending.length && !hot.complete) {
    const known = new Set(foods.map((f) => f.key));
    const missing = [...new Set(pending.flatMap((p) => lineFoodKeys(p.line)))].filter((k) => !known.has(k));
    if (missing.length) {
      trace.db++;
      const extra = await getFoodsByKeys(userId, missing);
      if (extra.length) {
        foods = [...foods, ...extra];
        index = indexFoods(foods);
        for (const p of pending) slots[p.i] = resolveLine(p.line, index);
        pending = pending.filter((p) => !slots[p.i]);
      }
    }
  }
  trace.fromMine = lines.length - pending.length;

  // Everything below needs the diet; a meal made only of the user's own foods never gets here.
  let diet: Diet = "veg";
  if (pending.length || images.length) {
    trace.db++;
    diet = (await getProfile(userId))?.diet ?? "veg";
  }

  // 2) Shared cache, for text-only requests (with photos, Claude must see the lines to avoid counting a dish twice).
  if (!images.length && pending.length) {
    const keys = pending.map((p) => lineCacheKey(p.line, diet));
    const { hits, dbQueried } = await getCachedEstimates(keys);
    if (dbQueried) trace.db++;
    const before = pending.length;
    pending = pending.filter((p, n) => {
      const hit = toItem(hits.get(keys[n]) as AiResult["items"][number] | undefined);
      if (hit) slots[p.i] = hit;
      return !hit;
    });
    trace.fromCache = before - pending.length;
  }

  // 3) Claude, only for what is left.
  let note = "";
  const extras: DishItem[] = [];
  let usedAi = false;
  let remaining: number | undefined;
  if (pending.length || images.length) {
    trace.db++;
    const used = await bumpAiUsage(userId);
    if (used > DAILY_LIMIT) {
      await refundAiUsage(userId).catch(() => {});
      return jsonError(`You've used today's ${DAILY_LIMIT} smart estimates. You can still add food manually.`, 429);
    }
    remaining = Math.max(0, DAILY_LIMIT - used);
    const mine = relevantFoods(pending.map((p) => p.line).join("\n"), foods);
    try {
      const result = await estimateFood(pending.map((p) => p.line), images, diet, mine);
      usedAi = true;
      trace.ai = true;
      note = clean(result.note).slice(0, 240);
      const cacheable = !images.length && !mine.length; // answers shaped by one user's values stay theirs
      for (const raw of result.items) {
        const item = toItem(raw);
        if (!item) continue;
        const target = Number.isInteger(raw.dish) ? pending[raw.dish - 1] : undefined;
        if (target && !slots[target.i]) {
          slots[target.i] = item;
          if (cacheable) trace.db++;
          if (cacheable) await putCachedEstimate(lineCacheKey(target.line, diet), { name: item.name, portion: item.portion, ingredients: item.ingredients });
        } else {
          extras.push(item);
        }
      }
    } catch (err) {
      console.error("estimate failed", err);
      await refundAiUsage(userId).catch(() => {});
      return jsonError("Couldn't estimate that right now. Try again, or add it manually.", 502);
    }
  }

  const items = [...slots.filter((s): s is DishItem => s !== null), ...extras].slice(0, MAX_ITEMS);
  const mineCount = items.filter((i) => i.mine).length;
  // Development only: shows where each estimate came from. No food text is logged.
  if (process.env.NODE_ENV !== "production") {
    console.log(
      `[estimate] ${lines.length} dish line(s): ${trace.fromMine} from your foods, ${trace.fromCache} from shared cache` +
        ` | foods: ${trace.foods} | db queries: ${trace.db} | ai: ${trace.ai ? "yes" : "no"}`,
    );
  }
  return Response.json({ items, note, mine: mineCount, source: usedAi ? "ai" : "cache", remaining });
}

/** A checked, cleaned item from Claude or the cache. Totals are always the sum of the ingredients. */
function toItem(raw: Pick<AiResult["items"][number], "name" | "portion" | "ingredients"> | undefined): DishItem | null {
  if (!raw || !Array.isArray(raw.ingredients)) return null;
  const ingredients: Ingredient[] = raw.ingredients
    .slice(0, 15)
    .map((i) => IngredientSchema.safeParse({ ...i, food: clean(String(i?.food ?? "")).toLowerCase() }))
    .flatMap((r) => (r.success ? [r.data] : []));
  if (!ingredients.length) return null;
  return {
    name: clean(raw.name).slice(0, 80) || "Food item",
    portion: clean(raw.portion).slice(0, 120),
    ...sumNutrients(ingredients),
    ingredients,
  };
}

// No long dashes in the UI: em dashes (\u2014) between words become commas, en dashes (\u2013) in ranges become hyphens.
const noDash = (s: string) => s.replace(/\s+[\u2014\u2013]\s+/g, ", ").replace(/[\u2014\u2013]/g, "-");
// Even if a prompt-injection attempt got through, no links, emails or markup ever reach the screen or the cache.
const clean = (s: string) =>
  noDash(String(s ?? ""))
    .replace(/https?:\/\/\S+|www\.\S+/gi, "")
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "")
    .replace(/[<>{}`]/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
