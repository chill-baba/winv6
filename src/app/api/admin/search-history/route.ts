import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-session";

export async function GET() {
  const auth = await getAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  if (!auth.session.isPrimaryAdmin) {
    return NextResponse.json(
      { error: "Forbidden: only the primary admin can view search history" },
      { status: 403 }
    );
  }

  const { supabase } = auth.session;
  const { data, error } = await supabase
    .from("admin_search_history")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    return NextResponse.json(
      { error: error.message, code: error.code },
      { status: 500 }
    );
  }

  return NextResponse.json({ history: data ?? [] });
}

export async function DELETE(request: NextRequest) {
  const auth = await getAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  if (!auth.session.isPrimaryAdmin) {
    return NextResponse.json(
      { error: "Forbidden: only the primary admin can remove search history" },
      { status: 403 }
    );
  }

  const { supabase } = auth.session;
  const id = request.nextUrl.searchParams.get("id")?.trim();
  const clearAll = request.nextUrl.searchParams.get("all") === "true";

  if (clearAll) {
    const { error } = await supabase
      .from("admin_search_history")
      .delete()
      .neq("id", "00000000-0000-0000-0000-000000000000");

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }

  if (!id) {
    return NextResponse.json({ error: "Missing history id" }, { status: 400 });
  }

  const { error } = await supabase
    .from("admin_search_history")
    .delete()
    .eq("id", id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
