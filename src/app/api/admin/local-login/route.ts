import { NextRequest, NextResponse } from "next/server";
import {
  createLocalAdminToken,
  createPanelUserToken,
  LOCAL_ADMIN_COOKIE,
  PANEL_USER_COOKIE,
  verifyPanelPassword,
} from "@/lib/admin-auth";
import {
  createPublicClient,
  createServiceRoleClient,
  isSupabaseServerConfigured,
} from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  let body: { email?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const identifier = (body.email ?? "").trim();
  const password = body.password ?? "";

  if (!identifier || !password) {
    return NextResponse.json(
      { error: "User ID / Email and password are required" },
      { status: 400 }
    );
  }

  const isHttps =
    request.nextUrl.protocol === "https:" ||
    request.headers.get("x-forwarded-proto") === "https";

  const expectedEmail = process.env.ADMIN_EMAIL?.trim();
  const expectedPassword = process.env.ADMIN_PASSWORD;

  // 1. Primary Admin login
  if (
    expectedEmail &&
    expectedPassword &&
    identifier === expectedEmail &&
    password === expectedPassword
  ) {
    const token = await createLocalAdminToken();
    if (!token) {
      return NextResponse.json(
        { error: "Failed to create session" },
        { status: 500 }
      );
    }

    const response = NextResponse.json({
      ok: true,
      role: "admin",
      email: expectedEmail,
    });
    response.cookies.delete(PANEL_USER_COOKIE);
    response.cookies.set(LOCAL_ADMIN_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return response;
  }

  // 2. Assigned Sub-User login (via public.panel_users)
  if (isSupabaseServerConfigured()) {
    const supabase = process.env.SUPABASE_SERVICE_ROLE_KEY
      ? createServiceRoleClient()
      : createPublicClient();
    const { data: panelUser } = supabase
      ? await supabase
          .from("panel_users")
          .select("user_id, password_hash, role")
          .eq("user_id", identifier)
          .maybeSingle()
      : { data: null };

    if (
      panelUser &&
      (await verifyPanelPassword(password, panelUser.password_hash))
    ) {
      const token = await createPanelUserToken(panelUser.user_id);
      const response = NextResponse.json({
        ok: true,
        role: "viewer",
        email: panelUser.user_id,
      });
      response.cookies.delete(LOCAL_ADMIN_COOKIE);
      response.cookies.set(PANEL_USER_COOKIE, token, {
        httpOnly: true,
        sameSite: "lax",
        secure: isHttps,
        path: "/",
        maxAge: 60 * 60 * 24 * 7,
      });
      return response;
    }
  }

  return NextResponse.json(
    { error: "Invalid User ID / Email or password" },
    { status: 401 }
  );
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.delete(LOCAL_ADMIN_COOKIE);
  response.cookies.delete(PANEL_USER_COOKIE);
  return response;
}
