// Runs before every page request (see /proxy.ts): keeps the login session fresh
// and sends signed-out visitors to /login.
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_PATHS = ["/", "/login", "/auth"];

export async function updateSession(request: NextRequest) {
  // Only our own pages may change data. A request from another website (for example a page
  // trying to post food or sign someone out behind their back) is refused.
  if (!["GET", "HEAD", "OPTIONS"].includes(request.method)) {
    const origin = request.headers.get("origin");
    let originHost = "";
    try {
      originHost = origin ? new URL(origin).host : "";
    } catch {
      originHost = "invalid";
    }
    const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? request.nextUrl.host;
    if (originHost && originHost !== host && originHost !== request.nextUrl.host) {
      return NextResponse.json({ error: "Request blocked." }, { status: 403 });
    }
  }

  // If Supabase doesn't recognise our callback address it falls back to the Site URL ("/"),
  // with the sign-in code attached. Forward any such code to /auth/callback so it isn't lost.
  const params = request.nextUrl.searchParams;
  if (!request.nextUrl.pathname.startsWith("/auth/")) {
    if (params.has("code") || params.has("token_hash")) {
      const url = request.nextUrl.clone();
      url.pathname = "/auth/callback";
      return NextResponse.redirect(url);
    }
    if (params.has("error_code")) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.search = `?error=${encodeURIComponent(params.get("error_code")!)}`;
      return NextResponse.redirect(url);
    }
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });

  // getClaims() verifies the JWT and refreshes it if needed. Don't put code between
  // createServerClient and this call.
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);

  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC_PATHS.some((p) => path === p || path.startsWith(p + "/"));

  if (!signedIn && !isPublic && !path.startsWith("/api")) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }
  return response;
}
