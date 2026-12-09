import { NextResponse, type NextRequest } from "next/server";

/**
 * Edge-level route gate: bounces cookie-less visitors away from protected areas.
 * This is only a fast pre-check — real session validation, role checks and permissions
 * are enforced server-side in layouts and in every API handler.
 */
export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const hasSession = req.cookies.has("kx_session");
  if ((pathname.startsWith("/dashboard") || pathname.startsWith("/admin")) && !hasSession) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/dashboard/:path*", "/admin/:path*"] };
