import type { SupabaseClient } from "@supabase/supabase-js";
import { adminConfig } from "../admin.config";
import type { AuditLogEntry } from "../types";

export async function logAdminAction(
  supabase: SupabaseClient,
  params: {
    actorId: string | null;
    actorEmail: string;
    action: AuditLogEntry["action"];
    tableName: string;
    recordId?: string | null;
    summary: string;
    details?: Record<string, unknown>;
  }
): Promise<void> {
  if (!adminConfig.auditLogs.enabled) return;

  try {
    await supabase.from(adminConfig.auditLogs.table).insert({
      actor_id: params.actorId,
      actor_email: params.actorEmail,
      action: params.action,
      table_name: params.tableName,
      record_id: params.recordId ?? null,
      summary: params.summary,
      details: params.details ?? {},
    });
  } catch {
    // Non-fatal: don't block primary CRUD if audit log table isn't created yet
  }
}
