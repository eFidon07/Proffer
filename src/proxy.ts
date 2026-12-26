import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Sends signed-out visitors to the right sign-in page. This only looks for a session cookie, so it is
 * quick. The API checks the session, the role and the business on every request.
 */
export function proxy(req: NextRequest) {
  // Demo builds have no accounts, and a backend elsewhere keeps its cookie to itself.
  if (!process.env.NEXT_PUBLIC_API_URL?.startsWith("/") || getSessionCookie(req)) return NextResponse.next();
  const { pathname, search } = req.nextUrl;
  const url = new URL(pathname.startsWith("/admin") ? "/admin-login" : "/login", req.url);
  url.searchParams.set("next", pathname + search);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    "/dashboard/:path*", "/quotes/:path*", "/clients/:path*", "/templates/:path*", "/catalogue/:path*", "/brand/:path*",
    "/settings/:path*", "/help/:path*", "/admin/:path*",
  ],
};
