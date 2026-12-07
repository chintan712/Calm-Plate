// POST /api/entries  — save reviewed items to a day
// DELETE /api/entries?id=123 — remove one item
import { currentUserId, jsonError } from "@/lib/auth";
import { addEntries, deleteEntry } from "@/lib/data";
import { NewEntriesSchema } from "@/lib/validate";

export async function POST(req: Request) {
  const userId = await currentUserId();
  if (!userId) return jsonError("Please sign in again.", 401);

  const parsed = NewEntriesSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(parsed.error.issues[0]?.message ?? "Invalid request", 400);

  const { day, meal, source, items } = parsed.data;
  await addEntries(userId, day, meal, source, items);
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
