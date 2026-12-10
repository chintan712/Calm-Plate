// POST /api/estimate: the one AI call. Returns items for the user to review; nothing is saved yet.
import { jsonError, currentUserId } from "@/lib/auth";
import { cacheKey, estimateFood, type AiResult } from "@/lib/ai";
import { bumpAiUsage, getCachedEstimate, getProfile, putCachedEstimate, refundAiUsage } from "@/lib/data";
import { EstimateSchema } from "@/lib/validate";

export const maxDuration = 30; // seconds; photos can take a little longer

const DAILY_LIMIT = Number(process.env.AI_DAILY_LIMIT || 25);

export async function POST(req: Request) {
  const userId = await currentUserId();
  if (!userId) return jsonError("Please sign in again.", 401);

  const parsed = EstimateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(parsed.error.issues[0]?.message ?? "Invalid request", 400);
  const { text, images } = parsed.data;

  const profile = await getProfile(userId);
  const diet = profile?.diet ?? "veg";

  // 1) Free path: same text-only description seen before → reuse the answer.
  const key = images.length === 0 ? cacheKey(text, diet) : null;
  if (key) {
    const hit = (await getCachedEstimate(key)) as AiResult | null;
    if (hit) return Response.json({ ...hit, source: "cache" });
  }

  // 2) Budget check before spending anything.
  const used = await bumpAiUsage(userId);
  if (used > DAILY_LIMIT) {
    return jsonError(`You've used today's ${DAILY_LIMIT} smart estimates. You can still add food manually.`, 429);
  }

  // 3) Ask Claude.
  try {
    const result = await estimateFood(text, images, diet);
    const safe: AiResult = {
      note: clean(result.note).slice(0, 240),
      items: result.items.slice(0, 20).map((i) => ({
        name: clean(i.name).slice(0, 80) || "Food item",
        portion: clean(i.portion).slice(0, 120),
        kcal: clamp(i.kcal, 4000),
        protein: clamp(i.protein, 400),
        carbs: clamp(i.carbs, 600),
        fat: clamp(i.fat, 400),
        fiber: clamp(i.fiber, 150),
      })),
    };
    if (key && safe.items.length) await putCachedEstimate(key, safe);
    return Response.json({ ...safe, source: "ai", remaining: Math.max(0, DAILY_LIMIT - used) });
  } catch (err) {
    console.error("estimate failed", err);
    await refundAiUsage(userId).catch(() => {});
    return jsonError("Couldn't estimate that right now. Try again, or add it manually.", 502);
  }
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
const clamp = (v: number, max: number) => Math.round(Math.min(Math.max(Number(v) || 0, 0), max) * 10) / 10;
