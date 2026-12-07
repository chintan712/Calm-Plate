import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";

/** The signed-in user's id, or null. getClaims() verifies the session token. */
export async function currentUserId(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return (data?.claims?.sub as string | undefined) ?? null;
}

/** For pages: send signed-out visitors to /login. */
export async function requireUserId(): Promise<string> {
  const id = await currentUserId();
  if (!id) redirect("/login");
  return id;
}

/** For API routes: a consistent JSON error helper. */
export function jsonError(message: string, status: number) {
  return Response.json({ error: message }, { status });
}
