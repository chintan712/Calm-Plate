// POST /api/weight — log a weigh-in for a day (one per day; re-logging replaces it).
import { currentUserId, jsonError } from "@/lib/auth";
import { saveWeight } from "@/lib/data";
import { WeightSchema } from "@/lib/validate";

export async function POST(req: Request) {
  const userId = await currentUserId();
  if (!userId) return jsonError("Please sign in again.", 401);

  const parsed = WeightSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(parsed.error.issues[0]?.message ?? "Invalid weight", 400);

  await saveWeight(userId, parsed.data.day, parsed.data.weightKg);
  return Response.json({ ok: true });
}
