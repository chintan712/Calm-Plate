// POST /api/entries: save reviewed items to a day, and learn the user's foods from them
// DELETE /api/entries?id=123: remove one item
import { currentUserId, jsonError } from "@/lib/auth";
import { addEntries, countEntries, deleteEntry, saveUserFoods } from "@/lib/data";
import { perUnit, type UserFood } from "@/lib/foods";
import { NewEntriesSchema } from "@/lib/validate";

const MAX_ITEMS_PER_DAY = 150; // far more than anyone eats; stops scripts filling the database

export async function POST(req: Request) {
  const userId = await currentUserId();
  if (!userId) return jsonError("Please sign in again.", 401);

  const parsed = NewEntriesSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    console.error("entries rejected:", JSON.stringify(parsed.error.issues.slice(0, 3)));
    return jsonError(`Couldn’t save: ${issue?.path.join(".") || "request"} ${issue?.message ?? "is invalid"}`, 400);
  }

  const { day, meal, source, items } = parsed.data;
  if ((await countEntries(userId, day)) + items.length > MAX_ITEMS_PER_DAY) {
    return jsonError(`That day already has the maximum of ${MAX_ITEMS_PER_DAY} items.`, 429);
  }
  await addEntries(userId, day, meal, source, items);

  // The meal is saved; learning is a bonus. A failure here must not make the user save it twice.
  const learned = items.flatMap((i) => i.ingredients ?? []).map(perUnit).filter((f): f is UserFood => f !== null);
  await saveUserFoods(userId, learned).catch((err) => console.error("saving user foods failed", err));

  return Response.json({ ok: true, added: items.length });
}

export async function DELETE(req: Request) {
  const userId = await currentUserId();
  if (!userId) return jsonError("Please sign in again.", 401);

  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) return jsonError("Invalid id", 400);
  await deleteEntry(userId, id);
  return Response.json({ ok: true });
}
