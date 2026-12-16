import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-session";
import { adminConfig } from "@/modules/admin/admin.config";
import { logAdminAction } from "@/modules/admin/utils/audit";

const ALLOWED_TABLES = new Set([
  ...adminConfig.tables.map((t) => t.name),
  adminConfig.auditLogs.table,
  "leads",
  "site_settings",
]);

function validateTable(table: string | null): string | null {
  if (!table || !ALLOWED_TABLES.has(table)) return null;
  return table;
}

export async function GET(request: NextRequest) {
  const auth = await getAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = request.nextUrl;
  const table = validateTable(searchParams.get("table"));
  if (!table) {
    return NextResponse.json({ error: "Invalid or disallowed table" }, { status: 400 });
  }

  const orderBy = searchParams.get("orderBy") || "created_at";
  const ascending = searchParams.get("ascending") === "true";
  const limitParam = Number(searchParams.get("limit") || "200");
  const limit = Number.isFinite(limitParam) && limitParam > 0 ? Math.min(limitParam, 500) : 200;

  const { data, error } = await auth.session.supabase
    .from(table)
    .select("*")
    .order(orderBy, { ascending })
    .limit(limit);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ data: data ?? [] });
}

export async function POST(request: NextRequest) {
  const auth = await getAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let body: { table?: string; payload?: Record<string, unknown>; summary?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const table = validateTable(body.table ?? null);
  if (!table || !body.payload || typeof body.payload !== "object") {
    return NextResponse.json({ error: "Invalid table or payload" }, { status: 400 });
  }

  const { data, error } = await auth.session.supabase
    .from(table)
    .insert(body.payload)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await logAdminAction(auth.session.supabase, {
    actorId: auth.session.userId,
    actorEmail: auth.session.email,
    action: "create",
    tableName: table,
    recordId: (data as { id?: string } | null)?.id ?? null,
    summary: body.summary || `Created record in ${table}`,
  });

  return NextResponse.json({ data }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  const auth = await getAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let body: {
    table?: string;
    id?: string;
    ids?: string[];
    payload?: Record<string, unknown>;
    summary?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const table = validateTable(body.table ?? null);
  if (!table || !body.payload || typeof body.payload !== "object") {
    return NextResponse.json({ error: "Invalid table or payload" }, { status: 400 });
  }

  if (Array.isArray(body.ids) && body.ids.length > 0) {
    const { error } = await auth.session.supabase
      .from(table)
      .update(body.payload)
      .in("id", body.ids);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    await logAdminAction(auth.session.supabase, {
      actorId: auth.session.userId,
      actorEmail: auth.session.email,
      action: "bulk_update",
      tableName: table,
      summary: body.summary || `Bulk updated ${body.ids.length} records in ${table}`,
      details: { ids: body.ids, payload: body.payload },
    });

    return NextResponse.json({ ok: true });
  }

  if (!body.id) {
    return NextResponse.json({ error: "Missing record id or ids" }, { status: 400 });
  }

  const { data, error } = await auth.session.supabase
    .from(table)
    .update(body.payload)
    .eq("id", body.id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await logAdminAction(auth.session.supabase, {
    actorId: auth.session.userId,
    actorEmail: auth.session.email,
    action: "update",
    tableName: table,
    recordId: body.id,
    summary: body.summary || `Updated record ${body.id} in ${table}`,
  });

  return NextResponse.json({ data });
}

export async function DELETE(request: NextRequest) {
  const auth = await getAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let body: { table?: string; id?: string; ids?: string[]; summary?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const table = validateTable(body.table ?? null);
  if (!table) {
    return NextResponse.json({ error: "Invalid table" }, { status: 400 });
  }

  if (Array.isArray(body.ids) && body.ids.length > 0) {
    const { error } = await auth.session.supabase
      .from(table)
      .delete()
      .in("id", body.ids);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    await logAdminAction(auth.session.supabase, {
      actorId: auth.session.userId,
      actorEmail: auth.session.email,
      action: "bulk_delete",
      tableName: table,
      summary: body.summary || `Bulk deleted ${body.ids.length} records from ${table}`,
      details: { ids: body.ids },
    });

    return NextResponse.json({ ok: true });
  }

  if (!body.id) {
    return NextResponse.json({ error: "Missing record id or ids" }, { status: 400 });
  }

  const { error } = await auth.session.supabase
    .from(table)
    .delete()
    .eq("id", body.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await logAdminAction(auth.session.supabase, {
    actorId: auth.session.userId,
    actorEmail: auth.session.email,
    action: "delete",
    tableName: table,
    recordId: body.id,
    summary: body.summary || `Deleted record ${body.id} from ${table}`,
  });

  return NextResponse.json({ ok: true });
}
