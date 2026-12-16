import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import Link from "next/link";
import {
  createClient,
  createServiceRoleClient,
  isSupabaseServerConfigured,
} from "@/lib/supabase/server";
import {
  LOCAL_ADMIN_COOKIE,
  PANEL_USER_COOKIE,
  verifyLocalAdminToken,
  verifyPanelUserToken,
} from "@/lib/admin-auth";
import { InputAdminPanel } from "@/modules/admin/components/InputAdminPanel";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const cookieStore = await cookies();

  // 1. Primary Local Admin
  const localAdmin = await verifyLocalAdminToken(
    cookieStore.get(LOCAL_ADMIN_COOKIE)?.value
  );
  if (localAdmin) {
    return (
      <InputAdminPanel userEmail={localAdmin.email} isPrimaryAdmin={true} />
    );
  }

  // 2. Assigned Sub-User (created by Primary Admin)
  const panelUser = await verifyPanelUserToken(
    cookieStore.get(PANEL_USER_COOKIE)?.value
  );
  if (panelUser && isSupabaseServerConfigured()) {
    const supabase = process.env.SUPABASE_SERVICE_ROLE_KEY
      ? createServiceRoleClient()
      : await createClient();
    const { data: userRow } = await supabase
      .from("panel_users")
      .select("user_id")
      .eq("user_id", panelUser.userId)
      .maybeSingle();

    if (userRow) {
      return (
        <InputAdminPanel userEmail={userRow.user_id} isPrimaryAdmin={false} />
      );
    }
  }

  if (!isSupabaseServerConfigured()) {
    redirect("/admin/login");
  }

  // 3. Supabase Auth Admin
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/admin/login");
  }

  const jwtRole = (user.app_metadata as Record<string, unknown> | undefined)?.role;
  let isAdmin = jwtRole === "admin" || jwtRole === "superadmin";

  if (!isAdmin) {
    const { data: adminRow } = await supabase
      .from("admin_users")
      .select("user_id")
      .eq("user_id", user.id)
      .maybeSingle();
    isAdmin = Boolean(adminRow);
  }

  if (!isAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-950 p-4">
        <div className="max-w-md rounded-xl border border-zinc-800 bg-zinc-950 p-6 shadow-xs space-y-4">
          <h1 className="text-lg font-semibold text-zinc-100">
            Admin Access Required
          </h1>
          <p className="text-sm text-zinc-400">
            Signed in as <span className="font-mono font-medium">{user.email}</span>,
            but this account is not listed in{" "}
            <span className="font-mono">public.admin_users</span>.
          </p>
          <div className="flex items-center gap-3 pt-1">
            <Link
              href="/admin"
              className="rounded-lg bg-zinc-100 px-3.5 py-2 text-xs font-medium text-zinc-900"
            >
              Retry
            </Link>
            <Link
              href="/"
              className="text-xs font-medium text-zinc-400 hover:text-zinc-100"
            >
              Back to site
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <InputAdminPanel
      userEmail={user.email ?? "admin"}
      isPrimaryAdmin={true}
    />
  );
}
