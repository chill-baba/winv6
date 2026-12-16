"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Database,
  History,
  Globe,
  LogOut,
  Menu,
  X,
  Sun,
  Moon,
  ExternalLink,
  ShieldCheck,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { adminConfig } from "../admin.config";
import type { AdminRecord } from "../types";
import { ToastProvider, useToast } from "./ToastProvider";
import { DataTable } from "./DataTable";
import { RecordDrawer } from "./RecordDrawer";
import { ConfirmDialog } from "./ConfirmDialog";
import { AuditLogsView } from "./AuditLogsView";
import { IframePreviewView } from "./IframePreviewView";

interface AdminShellProps {
  userEmail: string;
  userId: string;
}

type ActiveView =
  | { kind: "table"; tableName: string }
  | { kind: "audit" }
  | { kind: "preview" };

function AdminDashboardInner({ userEmail }: AdminShellProps) {
  const router = useRouter();
  const { toast } = useToast();

  const [view, setView] = useState<ActiveView>({
    kind: "table",
    tableName: adminConfig.tables[0]?.name ?? "items",
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);

  const [records, setRecords] = useState<AdminRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<AdminRecord | null>(null);

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Sync dark mode preference
  useEffect(() => {
    const saved = localStorage.getItem("admin-theme");
    const prefersDark =
      saved === "dark" ||
      (!saved && window.matchMedia("(prefers-color-scheme: dark)").matches);
    setDarkMode(prefersDark);
    document.documentElement.classList.toggle("dark", prefersDark);
  }, []);

  const toggleTheme = () => {
    const next = !darkMode;
    setDarkMode(next);
    localStorage.setItem("admin-theme", next ? "dark" : "light");
    document.documentElement.classList.toggle("dark", next);
  };

  const activeTable =
    view.kind === "table"
      ? adminConfig.tables.find((t) => t.name === view.tableName) ?? adminConfig.tables[0]
      : null;

  const fetchRecords = useCallback(async () => {
    if (!activeTable) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({
        table: activeTable.name,
        orderBy: activeTable.defaultSort.column,
        ascending: String(activeTable.defaultSort.ascending),
      });
      const res = await fetch(`/api/admin/db?${params.toString()}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || "Check RLS policies and schema.sql");
      }
      setRecords((json.data as AdminRecord[]) ?? []);
    } catch (err) {
      toast({
        type: "error",
        title: `Failed to load ${activeTable.label}`,
        description: err instanceof Error ? err.message : "Check RLS policies and schema.sql",
      });
    } finally {
      setLoading(false);
    }
  }, [activeTable, toast]);

  useEffect(() => {
    if (view.kind === "table") {
      void fetchRecords();
    }
  }, [view, fetchRecords]);

  const handleSave = async (payload: Record<string, unknown>, existingId?: string) => {
    if (!activeTable) return;
    setSaving(true);
    try {
      const label = String(payload.title ?? payload.section_key ?? existingId ?? "new record");
      const res = await fetch("/api/admin/db", {
        method: existingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          table: activeTable.name,
          id: existingId,
          payload,
          summary: `${existingId ? "Updated" : "Created"} ${activeTable.singularLabel}: ${label}`,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || "Please verify your inputs");
      }

      toast({
        type: "success",
        title: `${activeTable.singularLabel} ${existingId ? "updated" : "created"}`,
      });

      setDrawerOpen(false);
      setEditingRecord(null);
      await fetchRecords();
    } catch (err) {
      toast({
        type: "error",
        title: "Save failed",
        description: err instanceof Error ? err.message : "Please verify your inputs",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRequest = (record: AdminRecord) => {
    if (!activeTable) return;
    const label = String(record.title ?? record.section_key ?? record.id);
    setConfirmState({
      open: true,
      title: `Delete ${activeTable.singularLabel}?`,
      description: `This will permanently delete "${label}". This action cannot be undone.`,
      onConfirm: async () => {
        setDeleting(true);
        try {
          const res = await fetch("/api/admin/db", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              table: activeTable.name,
              id: record.id,
              summary: `Deleted ${activeTable.singularLabel}: ${label}`,
            }),
          });
          const json = await res.json().catch(() => ({}));
          if (!res.ok) {
            throw new Error(json.error || "Unknown error");
          }

          toast({ type: "success", title: `${activeTable.singularLabel} deleted` });
          setConfirmState(null);
          await fetchRecords();
        } catch (err) {
          toast({
            type: "error",
            title: "Delete failed",
            description: err instanceof Error ? err.message : "Unknown error",
          });
        } finally {
          setDeleting(false);
        }
      },
    });
  };

  const handleBulkStatusChange = async (ids: string[], status: string) => {
    if (!activeTable || !activeTable.statusField || ids.length === 0) return;
    try {
      const res = await fetch("/api/admin/db", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          table: activeTable.name,
          ids,
          payload: { [activeTable.statusField]: status },
          summary: `Updated ${ids.length} ${activeTable.label.toLowerCase()} to "${status}"`,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || "Unknown error");
      }

      toast({
        type: "success",
        title: `Updated ${ids.length} records to ${status}`,
      });
      await fetchRecords();
    } catch (err) {
      toast({
        type: "error",
        title: "Bulk update failed",
        description: err instanceof Error ? err.message : "Unknown error",
      });
    }
  };

  const handleBulkDeleteRequest = (ids: string[]) => {
    if (!activeTable || ids.length === 0) return;
    setConfirmState({
      open: true,
      title: `Delete ${ids.length} ${activeTable.label}?`,
      description: `This will permanently delete ${ids.length} selected records from ${activeTable.name}.`,
      onConfirm: async () => {
        setDeleting(true);
        try {
          const res = await fetch("/api/admin/db", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              table: activeTable.name,
              ids,
              summary: `Bulk deleted ${ids.length} records from ${activeTable.name}`,
            }),
          });
          const json = await res.json().catch(() => ({}));
          if (!res.ok) {
            throw new Error(json.error || "Unknown error");
          }

          toast({ type: "success", title: `Deleted ${ids.length} records` });
          setConfirmState(null);
          await fetchRecords();
        } catch (err) {
          toast({
            type: "error",
            title: "Bulk delete failed",
            description: err instanceof Error ? err.message : "Unknown error",
          });
        } finally {
          setDeleting(false);
        }
      },
    });
  };

  const handleSignOut = async () => {
    await fetch("/api/admin/local-login", { method: "DELETE" }).catch(() => {});
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
    } catch {
      // Ignore if Supabase is not configured yet
    }
    router.push("/admin/login");
    router.refresh();
  };

  const SidebarContent = (
    <div className="flex h-full flex-col justify-between">
      <div className="space-y-6">
        {/* Brand */}
        <div className="flex items-center justify-between px-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-semibold leading-none text-zinc-900 dark:text-zinc-100">
                {adminConfig.siteName}
              </p>
              <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                {adminConfig.brandSubtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-md p-1 text-zinc-400 hover:text-zinc-700 lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation */}
        <div className="space-y-1">
          <p className="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Collections
          </p>
          {adminConfig.tables.map((t) => {
            const active = view.kind === "table" && view.tableName === t.name;
            return (
              <button
                key={t.name}
                type="button"
                onClick={() => {
                  setView({ kind: "table", tableName: t.name });
                  setMobileMenuOpen(false);
                }}
                className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
                  active
                    ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                    : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-zinc-100"
                }`}
              >
                <Database className="h-4 w-4 shrink-0" />
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="space-y-1">
          <p className="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Tools
          </p>
          {adminConfig.iframePreview.enabled && (
            <button
              type="button"
              onClick={() => {
                setView({ kind: "preview" });
                setMobileMenuOpen(false);
              }}
              className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
                view.kind === "preview"
                  ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                  : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-zinc-100"
              }`}
            >
              <Globe className="h-4 w-4 shrink-0" />
              Website Preview (Iframe)
            </button>
          )}
          {adminConfig.auditLogs.enabled && (
            <button
              type="button"
              onClick={() => {
                setView({ kind: "audit" });
                setMobileMenuOpen(false);
              }}
              className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
                view.kind === "audit"
                  ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                  : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-zinc-100"
              }`}
            >
              <History className="h-4 w-4 shrink-0" />
              Audit Logs
            </button>
          )}
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-zinc-100"
          >
            <ExternalLink className="h-4 w-4 shrink-0" />
            View Public Site
          </a>
        </div>
      </div>

      {/* Bottom User & Theme */}
      <div className="space-y-3 border-t border-zinc-200 dark:border-zinc-800 pt-4">
        <div className="flex items-center justify-between px-2">
          <span className="truncate text-xs text-zinc-500 dark:text-zinc-400" title={userEmail}>
            {userEmail}
          </span>
          <button
            type="button"
            onClick={toggleTheme}
            className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-zinc-100"
            aria-label="Toggle theme"
          >
            {darkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
        </div>

        <button
          type="button"
          onClick={() => void handleSignOut()}
          className="flex w-full items-center gap-2 rounded-lg border border-zinc-200 dark:border-zinc-800 px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100">
      {/* Mobile Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 bg-white/90 dark:bg-zinc-950/90 px-4 py-3 backdrop-blur-md lg:hidden">
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-2 text-zinc-700 dark:text-zinc-300"
          aria-label="Open navigation menu"
        >
          <Menu className="h-4 w-4" />
        </button>
        <span className="text-sm font-semibold">{adminConfig.siteName}</span>
        <button
          type="button"
          onClick={toggleTheme}
          className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-2 text-zinc-700 dark:text-zinc-300"
          aria-label="Toggle theme"
        >
          {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </header>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-4">
            {SidebarContent}
          </aside>
        </div>
      )}

      <div className="flex">
        {/* Desktop Sidebar */}
        <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-4 lg:block">
          {SidebarContent}
        </aside>

        {/* Main Content */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-6xl">
            {view.kind === "table" && activeTable && (
              <DataTable
                table={activeTable}
                records={records}
                loading={loading}
                onCreate={() => {
                  setEditingRecord(null);
                  setDrawerOpen(true);
                }}
                onEdit={(rec) => {
                  setEditingRecord(rec);
                  setDrawerOpen(true);
                }}
                onDelete={handleDeleteRequest}
                onBulkStatusChange={handleBulkStatusChange}
                onBulkDelete={handleBulkDeleteRequest}
              />
            )}

            {view.kind === "audit" && <AuditLogsView />}
            {view.kind === "preview" && <IframePreviewView />}
          </div>
        </main>
      </div>

      {/* Create / Edit Drawer */}
      {activeTable && (
        <RecordDrawer
          open={drawerOpen}
          table={activeTable}
          record={editingRecord}
          saving={saving}
          onClose={() => {
            setDrawerOpen(false);
            setEditingRecord(null);
          }}
          onSave={handleSave}
        />
      )}

      {/* Delete Confirmation Modal */}
      {confirmState && (
        <ConfirmDialog
          open={confirmState.open}
          title={confirmState.title}
          description={confirmState.description}
          loading={deleting}
          onConfirm={() => void confirmState.onConfirm()}
          onCancel={() => setConfirmState(null)}
        />
      )}
    </div>
  );
}

export function AdminShell(props: AdminShellProps) {
  return (
    <ToastProvider>
      <AdminDashboardInner {...props} />
    </ToastProvider>
  );
}
