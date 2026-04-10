import { NextRequest, NextResponse } from "next/server"
import { verifySessionToken, SESSION_COOKIE } from "@/lib/auth/session"

const PUBLIC_PATHS = ["/login", "/api/auth"]

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl

  // Allow public paths, Next.js internals, and static assets
  if (
    PUBLIC_PATHS.some((p) => pathname.startsWith(p)) ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon") ||
    pathname === "/robots.txt"
  ) {
    return NextResponse.next()
  }

  const token = req.cookies.get(SESSION_COOKIE)?.value
  const session = token ? await verifySessionToken(token) : null

  if (!session) {
    const url = req.nextUrl.clone()
    url.pathname = "/login"
    url.searchParams.set("next", pathname)
    return NextResponse.redirect(url)
  }

  // Gate admin-only routes. Note: /assets/new and /assets/:id/edit are
  // allowed for kiểm kê viên (mod) too; per-row ownership is enforced
  // inside the server actions.
  const adminOnly = [
    "/users",
    "/campaigns/new",
  ]
  const isAdminOnly = adminOnly.some((p) => pathname.startsWith(p))
  if (isAdminOnly && session.role !== "admin") {
    const url = req.nextUrl.clone()
    url.pathname = "/dashboard"
    return NextResponse.redirect(url)
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    // Match everything except Next internals, static, and img api (handled in-route)
    "/((?!_next/static|_next/image|favicon.ico).*)",
  ],
}
