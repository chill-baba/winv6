import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-session";
import { isSupabaseServerConfigured } from "@/lib/supabase/server";

export async function GET() {
  const supabaseConfigured = isSupabaseServerConfigured();
  const auth = await getAdminSession();

  if (!auth.ok) {
    return NextResponse.json(
      {
        ok: false,
        supabaseConfigured,
        dbConnected: false,
        error: auth.error,
        timestamp: new Date().toISOString(),
      },
      { status: auth.status }
    );
  }

  const { error: dbError } = await auth.session.supabase
    .from("items")
    .select("id")
    .limit(1);

  return NextResponse.json({
    ok: !dbError,
    supabaseConfigured,
    dbConnected: !dbError,
    dbError: dbError?.message ?? null,
    authMode: auth.session.mode,
    user: { id: auth.session.userId, email: auth.session.email },
    timestamp: new Date().toISOString(),
  });
}
