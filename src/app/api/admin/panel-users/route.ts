import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-session";
import { hashPanelPassword } from "@/lib/admin-auth";

export async function GET() {
  const auth = await getAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  if (!auth.session.isPrimaryAdmin) {
    return NextResponse.json(
      { error: "Forbidden: only the primary admin can manage users" },
      { status: 403 }
    );
  }

  const { supabase } = auth.session;
  const { data, error } = await supabase
    .from("panel_users")
    .select("id, user_id, role, created_by, created_at")
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json(
      { error: error.message, code: error.code },
      { status: 500 }
    );
  }

  return NextResponse.json({ users: data ?? [] });
}

export async function POST(request: NextRequest) {
  const auth = await getAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  if (!auth.session.isPrimaryAdmin) {
    return NextResponse.json(
      { error: "Forbidden: only the primary admin can add users" },
      { status: 403 }
    );
  }

  let body: { userId?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const userId = (body.userId ?? "").trim();
  const password = body.password ?? "";

  if (userId.length < 2 || userId.length > 64) {
    return NextResponse.json(
      { error: "User ID must be between 2 and 64 characters" },
      { status: 400 }
    );
  }

  if (password.length < 4) {
    return NextResponse.json(
      { error: "Password must be at least 4 characters" },
      { status: 400 }
    );
  }

  if (
    process.env.ADMIN_EMAIL &&
    userId.toLowerCase() === process.env.ADMIN_EMAIL.trim().toLowerCase()
  ) {
    return NextResponse.json(
      { error: "Cannot use the primary admin email as a sub-user ID" },
      { status: 400 }
    );
  }

  const passwordHash = await hashPanelPassword(password);
  const { supabase, email } = auth.session;

  const { data, error } = await supabase
    .from("panel_users")
    .insert({
      user_id: userId,
      password_hash: passwordHash,
      role: "viewer",
      created_by: email,
    })
    .select("id, user_id, role, created_by, created_at")
    .single();

  if (error) {
    if (error.code === "23505") {
      return NextResponse.json(
        { error: `User ID "${userId}" already exists` },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: error.message, code: error.code },
      { status: 500 }
    );
  }

  return NextResponse.json({ user: data }, { status: 201 });
}

export async function DELETE(request: NextRequest) {
  const auth = await getAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  if (!auth.session.isPrimaryAdmin) {
    return NextResponse.json(
      { error: "Forbidden: only the primary admin can remove users" },
      { status: 403 }
    );
  }

  const id = request.nextUrl.searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json({ error: "Missing user id" }, { status: 400 });
  }

  const { supabase } = auth.session;
  const { error } = await supabase.from("panel_users").delete().eq("id", id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
