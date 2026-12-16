import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-session";
import { hasTextInput, sanitizeTokens } from "@/lib/input-tokens";

export async function GET(request: NextRequest) {
  const auth = await getAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { supabase, email } = auth.session;
  const q = request.nextUrl.searchParams.get("q")?.trim() ?? "";
  const recordHistory =
    request.nextUrl.searchParams.get("record") === "1";

  let queryBuilder = supabase
    .from("input_logs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);

  if (q) {
    queryBuilder = queryBuilder.ilike("plain_text", `%${q}%`);
  }

  const { data, error } = await queryBuilder;

  if (error) {
    return NextResponse.json(
      { error: error.message, code: error.code },
      { status: 500 }
    );
  }

  const rows = (data ?? []).filter((row) => {
    const tokens = sanitizeTokens(row.tokens);
    if (tokens.length > 0) {
      return hasTextInput(tokens);
    }
    return typeof row.plain_text === "string" && row.plain_text.trim().length > 0;
  });

  if (q && recordHistory) {
    await supabase.from("admin_search_history").insert({
      query: q,
      searched_by: email,
      result_count: rows.length,
    });
  }

  return NextResponse.json({
    logs: rows,
    isPrimaryAdmin: auth.session.isPrimaryAdmin,
  });
}

export async function DELETE(request: NextRequest) {
  const auth = await getAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  if (!auth.session.isPrimaryAdmin) {
    return NextResponse.json(
      { error: "Forbidden: only the primary admin can remove captured data" },
      { status: 403 }
    );
  }

  const { supabase } = auth.session;
  const id = request.nextUrl.searchParams.get("id")?.trim();
  const clearAll = request.nextUrl.searchParams.get("all") === "true";

  if (clearAll) {
    const { error } = await supabase
      .from("input_logs")
      .delete()
      .neq("id", "00000000-0000-0000-0000-000000000000");

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }

  if (!id) {
    return NextResponse.json({ error: "Missing log id" }, { status: 400 });
  }

  const { error } = await supabase.from("input_logs").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
