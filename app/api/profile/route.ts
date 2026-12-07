// PUT /api/profile — create or update goals and body details.
import { currentUserId, jsonError } from "@/lib/auth";
import { saveProfile, saveWeight } from "@/lib/data";
import { safeTimeZone, todayIn } from "@/lib/dates";
import { ProfileSchema } from "@/lib/validate";

export async function PUT(req: Request) {
  const userId = await currentUserId();
  if (!userId) return jsonError("Please sign in again.", 401);

  const parsed = ProfileSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(parsed.error.issues[0]?.message ?? "Please check the form", 400);
  const p = parsed.data;

  // A target weight only makes sense in the direction of the goal.
  let target = p.goal === "maintain" ? null : p.targetWeightKg;
  if (target != null && ((p.goal === "gain" && target <= p.weightKg) || (p.goal === "lose" && target >= p.weightKg))) {
    return jsonError(
      p.goal === "gain" ? "Target weight should be above your current weight." : "Target weight should be below your current weight.",
      400,
    );
  }

  const timezone = safeTimeZone(p.timezone);
  await saveProfile(
    userId,
    {
      name: p.name || null,
      sex: p.sex,
      age: p.age,
      heightCm: p.heightCm,
      activity: p.activity,
      goal: p.goal,
      targetWeightKg: target,
      pace: p.pace,
      diet: p.diet,
      timezone,
    },
    p.weightKg,
  );
  // The weight entered here also counts as today's weigh-in.
  await saveWeight(userId, todayIn(timezone), p.weightKg);
  return Response.json({ ok: true });
}
