import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

const LOCAL_ROUTES = [
  "/admin",
  "/items",
  "/p",
  "/about",
  "/contact",
  "/api/admin",
  "/api/capture",
  "/api/health",
  "/api/leads",
  "/api/proxy",
  "/_next",
];

function isLocalAppPath(pathname: string): boolean {
  if (pathname === "/") return true;
  return LOCAL_ROUTES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const referer = request.headers.get("referer") || "";

  if (
    !isLocalAppPath(pathname) &&
    (referer.includes("/api/proxy") ||
      pathname.startsWith("/api/") ||
      pathname.startsWith("/resources/") ||
      pathname.startsWith("/amp/") ||
      pathname.startsWith("/web/v2/") ||
      pathname.startsWith("/app/"))
  ) {
    const proxyUrl = new URL(`/api/proxy${pathname}${search}`, request.url);
    return NextResponse.rewrite(proxyUrl);
  }

  return await updateSession(request);
}

export const config = {
  matcher: [
    /*
     * Run on /admin/* and /api/admin/* plus standard pages,
     * excluding Next.js internals and static assets.
     */
    "/((?!_next/static|_next/image|favicon.ico).*)",
  ],
};
