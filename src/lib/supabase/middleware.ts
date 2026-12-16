import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  LOCAL_ADMIN_COOKIE,
  PANEL_USER_COOKIE,
  verifyLocalAdminToken,
  verifyPanelUserToken,
} from "@/lib/admin-auth";

/**
 * Refreshes Supabase Auth session cookies and protects /admin & /api/admin routes.
 */
export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  const pathname = request.nextUrl.pathname;
  if (pathname === "/api/admin/local-login") {
    return supabaseResponse;
  }

  const isLoginRoute = pathname === "/admin/login";
  const isAdminPage = pathname.startsWith("/admin") && !isLoginRoute;
  const isAdminApi = pathname.startsWith("/api/admin");

  const localAdmin = await verifyLocalAdminToken(
    request.cookies.get(LOCAL_ADMIN_COOKIE)?.value
  );
  const panelUser = !localAdmin
    ? await verifyPanelUserToken(request.cookies.get(PANEL_USER_COOKIE)?.value)
    : null;
  if (localAdmin || panelUser) {
    if (isLoginRoute) {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = "/admin";
      return NextResponse.redirect(redirectUrl);
    }
    return supabaseResponse;
  }

  // If Supabase is not configured yet, allow /admin/login to render
  // and redirect other /admin routes to /admin/login.
  if (!url || !anonKey) {
    if (isAdminApi) {
      return NextResponse.json(
        { error: "Supabase environment variables are not configured." },
        { status: 503 }
      );
    }
    if (isAdminPage) {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = "/admin/login";
      return NextResponse.redirect(redirectUrl);
    }
    return supabaseResponse;
  }

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user && isAdminApi) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!user && isAdminPage) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/admin/login";
    redirectUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(redirectUrl);
  }

  if (user && isLoginRoute) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/admin";
    return NextResponse.redirect(redirectUrl);
  }

  return supabaseResponse;
}
