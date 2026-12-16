import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  LOCAL_ADMIN_COOKIE,
  PANEL_USER_COOKIE,
  verifyLocalAdminToken,
  verifyPanelUserToken,
} from "@/lib/admin-auth";
import {
  createClient,
  createServiceRoleClient,
  isSupabaseServerConfigured,
} from "@/lib/supabase/server";

export interface AdminSessionContext {
  mode: "local" | "supabase" | "panel_user";
  role: "admin" | "viewer";
  isPrimaryAdmin: boolean;
  email: string;
  userId: string | null;
  supabase: SupabaseClient;
}

export type AdminSessionResult =
  | { ok: true; session: AdminSessionContext }
  | { ok: false; status: number; error: string };

/**
 * Resolves the current admin or assigned panel-user session
 * and returns a Supabase client authorized for panel operations.
 */
export async function getAdminSession(): Promise<AdminSessionResult> {
  const cookieStore = await cookies();
  const localAdmin = await verifyLocalAdminToken(
    cookieStore.get(LOCAL_ADMIN_COOKIE)?.value
  );

  if (localAdmin) {
    if (!isSupabaseServerConfigured()) {
      return {
        ok: false,
        status: 503,
        error:
          "Supabase is not configured yet. Add NEXT_PUBLIC_SUPABASE_URL and keys to .env.",
      };
    }

    const supabase = process.env.SUPABASE_SERVICE_ROLE_KEY
      ? createServiceRoleClient()
      : await createClient();

    return {
      ok: true,
      session: {
        mode: "local",
        role: "admin",
        isPrimaryAdmin: true,
        email: localAdmin.email,
        userId: null,
        supabase,
      },
    };
  }

  // Check assigned sub-user session
  const panelUser = await verifyPanelUserToken(
    cookieStore.get(PANEL_USER_COOKIE)?.value
  );

  if (panelUser) {
    if (!isSupabaseServerConfigured()) {
      return {
        ok: false,
        status: 503,
        error: "Supabase is not configured.",
      };
    }

    const supabase = process.env.SUPABASE_SERVICE_ROLE_KEY
      ? createServiceRoleClient()
      : await createClient();

    // Ensure the sub-user has not been removed by the primary admin
    const { data: userRow, error: lookupError } = await supabase
      .from("panel_users")
      .select("user_id, role")
      .eq("user_id", panelUser.userId)
      .maybeSingle();

    if (lookupError || !userRow) {
      return { ok: false, status: 401, error: "User access revoked or invalid" };
    }

    return {
      ok: true,
      session: {
        mode: "panel_user",
        role: "viewer",
        isPrimaryAdmin: false,
        email: userRow.user_id,
        userId: userRow.user_id,
        supabase,
      },
    };
  }

  if (!isSupabaseServerConfigured()) {
    return {
      ok: false,
      status: 503,
      error: "Supabase is not configured.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, status: 401, error: "Unauthorized" };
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
    return {
      ok: false,
      status: 403,
      error: "Forbidden: account is not an admin",
    };
  }

  return {
    ok: true,
    session: {
      mode: "supabase",
      role: "admin",
      isPrimaryAdmin: true,
      email: user.email ?? "admin",
      userId: user.id,
      supabase,
    },
  };
}
