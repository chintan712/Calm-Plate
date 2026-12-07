// Google sends the user back here (via Supabase) with a one-time ?code=...
// We swap it for a session cookie, then continue into the app.
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const next = searchParams.get("next");
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/today";
  const fail = (reason: string) => NextResponse.redirect(`${origin}/login?error=${encodeURIComponent(reason)}`);

  const code = searchParams.get("code");
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${safeNext}`);
    console.error("exchangeCodeForSession failed:", error.code, error.message);
    // Usually the sign-in was started in a different browser or tab session.
    return fail("other_browser");
  }

  // Cancelled at Google, or another problem reported by Supabase (?error=...&error_code=...).
  return fail(searchParams.get("error_code") ?? searchParams.get("error") ?? "missing");
}
