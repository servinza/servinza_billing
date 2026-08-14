import { NextRequest, NextResponse } from "next/server";
import { verifySessionToken, SESSION_COOKIE_NAME } from "@/lib/session";
import { sessionExists } from "@/lib/sessions";

// Paths that must stay reachable WITHOUT being logged in.
const PUBLIC_PATHS = ["/login", "/signup", "/verify", "/forgot-password", "/reset-password"];
const PUBLIC_API_PREFIXES = ["/api/auth/"];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  const isPublicPage = PUBLIC_PATHS.some(
    (p) => pathname === p || pathname.startsWith(p + "/")
  );
  const isPublicApi = PUBLIC_API_PREFIXES.some((p) => pathname.startsWith(p));

  if (isPublicPage || isPublicApi) {
    return NextResponse.next();
  }

  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);

  // Missing sid = an old session from before this multi-session system
  // (sid was never saved back then) — treat it as invalid right away so
  // every old login has to log in again and gets tracked properly.
  // If sid exists but no row is found, it's also revoked (manually
  // removed / cut off by the 4-session limit).
  const sessionRevoked = !!session && (!session.sid || !(await sessionExists(session.sid)));

  if (!session || sessionRevoked) {
    if (pathname.startsWith("/api/")) {
      const res = NextResponse.json({ error: "Login required." }, { status: 401 });
      if (sessionRevoked) res.cookies.set(SESSION_COOKIE_NAME, "", { path: "/", maxAge: 0 });
      return res;
    }
    const loginUrl = new URL("/login", req.url);
    loginUrl.searchParams.set("next", pathname);
    const res = NextResponse.redirect(loginUrl);
    if (sessionRevoked) res.cookies.set(SESSION_COOKIE_NAME, "", { path: "/", maxAge: 0 });
    return res;
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    // Everything except Next internals and static files.
    "/((?!_next/static|_next/image|favicon.ico|duhs-logo.png).*)",
  ],
};
