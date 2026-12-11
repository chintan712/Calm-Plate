// DELETE /api/foods?key=roti&unit=piece: forget one of the user's saved foods (e.g. a wrong value)
import { currentUserId, jsonError } from "@/lib/auth";
import { deleteUserFood } from "@/lib/data";
import { FoodRefSchema } from "@/lib/validate";

export async function DELETE(req: Request) {
  const userId = await currentUserId();
  if (!userId) return jsonError("Please sign in again.", 401);

  const params = new URL(req.url).searchParams;
  const parsed = FoodRefSchema.safeParse({ key: params.get("key"), unit: params.get("unit") });
  if (!parsed.success) return jsonError("Invalid food", 400);
  await deleteUserFood(userId, parsed.data.key, parsed.data.unit);
  return Response.json({ ok: true });
}
