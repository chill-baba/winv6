"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Copy,
  History,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  User,
  UserPlus,
  X,
  AlertTriangle,
  Shield,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  buildPlainTextFromTokens,
  hasTextInput,
  type InputLogRecord,
  type InputToken,
  type PanelUserRecord,
  type SearchHistoryRecord,
} from "@/lib/input-tokens";

interface InputAdminPanelProps {
  userEmail: string;
  isPrimaryAdmin: boolean;
}

function formatDateTimeParts(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return { date: "--", time: "--" };
  }
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();

  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  const sec = String(d.getSeconds()).padStart(2, "0");

  const offsetMin = -d.getTimezoneOffset();
  const sign = offsetMin >= 0 ? "+" : "-";
  const absH = Math.floor(Math.abs(offsetMin) / 60);
  const absM = Math.abs(offsetMin) % 60;
  const gmt =
    absM === 0
      ? `GMT${sign}${absH}`
      : `GMT${sign}${absH}:${String(absM).padStart(2, "0")}`;

  return {
    date: `${dd}-${mm}-${yyyy}`,
    time: `${hh}:${min}:${sec} ${gmt}`,
  };
}

type IndicatorTokenType = Exclude<InputToken["type"], "text" | "space">;

const INDICATOR_CONFIG: Record<
  IndicatorTokenType,
  { color: string; label: string }
> = {
  shift: {
    color: "bg-amber-400",
    label: "shift",
  },
  click: {
    color: "bg-sky-400",
    label: "click",
  },
  enter: {
    color: "bg-emerald-400",
    label: "enter",
  },
  backspace: {
    color: "bg-rose-400",
    label: "backspace",
  },
};

function TokenBadge({
  token,
  isPrimaryAdmin,
}: {
  token: InputToken;
  isPrimaryAdmin: boolean;
}) {
  if (token.type === "text") {
    return (
      <span className="font-mono text-sm text-zinc-100 whitespace-pre-wrap break-all">
        {token.value}
      </span>
    );
  }

  if (token.type === "space") {
    return (
      <span className="font-mono text-sm text-zinc-100 whitespace-pre"> </span>
    );
  }

  if (!isPrimaryAdmin) {
    if (token.type === "enter") {
      return <span className="basis-full h-0" aria-hidden="true" />;
    }
    return null;
  }

  const config = INDICATOR_CONFIG[token.type];
  const label = token.value || config.label;

  return (
    <span
      tabIndex={0}
      aria-label={label}
      className="group relative inline-flex items-center mx-1 align-middle focus:outline-none"
    >
      <span
        className={`inline-block h-2 w-3 rounded-[3px] ${config.color} cursor-default transition-transform duration-150 group-hover:scale-125 group-focus-within:scale-125`}
      />
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 z-20 whitespace-nowrap rounded-md border border-zinc-700 bg-zinc-900 px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-100 shadow-lg opacity-0 scale-95 transition-all duration-150 group-hover:opacity-100 group-hover:scale-100 group-focus-within:opacity-100 group-focus-within:scale-100"
      >
        {label}
      </span>
    </span>
  );
}

export function InputAdminPanel({
  userEmail,
  isPrimaryAdmin,
}: InputAdminPanelProps) {
  const router = useRouter();
  const [logs, setLogs] = useState<InputLogRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [schemaMissing, setSchemaMissing] = useState(false);

  // Top-right User Management modal
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [panelUsers, setPanelUsers] = useState<PanelUserRecord[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [newUserId, setNewUserId] = useState("");
  const [newUserPassword, setNewUserPassword] = useState("");
  const [userFormError, setUserFormError] = useState<string | null>(null);
  const [creatingUser, setCreatingUser] = useState(false);

  // Admin-only Search History modal
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [searchHistory, setSearchHistory] = useState<SearchHistoryRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const realtimeDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchQueryRef = useRef<string>("");
  const fetchSeqRef = useRef<number>(0);

  useEffect(() => {
    searchQueryRef.current = searchQuery;
  }, [searchQuery]);

  const fetchLogs = useCallback(async (q: string, record = false) => {
    const seq = ++fetchSeqRef.current;
    setErrorMsg(null);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (record && q.trim()) params.set("record", "1");

      const res = await fetch(`/api/admin/input-logs?${params.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();

      if (seq !== fetchSeqRef.current) return;

      if (!res.ok) {
        if (
          data.code === "42P01" ||
          data.code === "PGRST205" ||
          String(data.error || "").includes("input_logs")
        ) {
          setSchemaMissing(true);
        }
        throw new Error(data.error || "Failed to load logs");
      }

      setSchemaMissing(false);
      const validLogs = (data.logs ?? []).filter((row: InputLogRecord) => {
        const tokens = Array.isArray(row.tokens) ? row.tokens : [];
        if (tokens.length > 0) {
          return hasTextInput(tokens);
        }
        return typeof row.plain_text === "string" && row.plain_text.trim().length > 0;
      });
      setLogs(validLogs);
    } catch (err) {
      if (seq === fetchSeqRef.current) {
        setErrorMsg(err instanceof Error ? err.message : "Failed to load logs");
      }
    } finally {
      if (seq === fetchSeqRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    fetchLogs("", false);
  }, [fetchLogs]);

  // Real-time updates from Supabase when new home screen inputs arrive
  useEffect(() => {
    let channel: ReturnType<ReturnType<typeof createClient>["channel"]> | null =
      null;
    try {
      const supabase = createClient();
      channel = supabase
        .channel("input_logs_realtime")
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "input_logs" },
          () => {
            if (realtimeDebounceRef.current) {
              clearTimeout(realtimeDebounceRef.current);
            }
            realtimeDebounceRef.current = setTimeout(() => {
              fetchLogs(searchQueryRef.current, false);
            }, 350);
          }
        )
        .subscribe();
    } catch {
      // Realtime optional if public client isn't configured
    }

    return () => {
      if (realtimeDebounceRef.current) {
        clearTimeout(realtimeDebounceRef.current);
        realtimeDebounceRef.current = null;
      }
      if (channel) {
        try {
          const supabase = createClient();
          supabase.removeChannel(channel);
        } catch {
          // ignore
        }
      }
    };
  }, [fetchLogs]);

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => {
      fetchLogs(value, Boolean(value.trim()));
    }, 500);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    fetchLogs(searchQuery, Boolean(searchQuery.trim()));
  };

  const handleCopyRow = async (row: InputLogRecord) => {
    const textToCopy =
      buildPlainTextFromTokens(row.tokens ?? []) || row.plain_text || "";
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopiedId(row.id);
      setTimeout(() => {
        setCopiedId((prev) => (prev === row.id ? null : prev));
      }, 1500);
    } catch {
      setErrorMsg("Clipboard permission denied");
    }
  };

  const handleDeleteRow = async (id: string) => {
    if (!isPrimaryAdmin) return;
    const res = await fetch(`/api/admin/input-logs?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setLogs((prev) => prev.filter((row) => row.id !== id));
    } else {
      const data = await res.json().catch(() => ({}));
      setErrorMsg(data.error || "Failed to delete row");
    }
  };

  const loadPanelUsers = useCallback(async () => {
    if (!isPrimaryAdmin) return;
    setUsersLoading(true);
    setUserFormError(null);
    try {
      const res = await fetch("/api/admin/panel-users", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load users");
      setPanelUsers(data.users ?? []);
    } catch (err) {
      setUserFormError(
        err instanceof Error ? err.message : "Failed to load users"
      );
    } finally {
      setUsersLoading(false);
    }
  }, [isPrimaryAdmin]);

  const openUserModal = () => {
    setUserModalOpen(true);
    if (isPrimaryAdmin) {
      loadPanelUsers();
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isPrimaryAdmin) return;
    setCreatingUser(true);
    setUserFormError(null);
    try {
      const res = await fetch("/api/admin/panel-users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: newUserId.trim(),
          password: newUserPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to add user");
      setPanelUsers((prev) => [data.user, ...prev]);
      setNewUserId("");
      setNewUserPassword("");
    } catch (err) {
      setUserFormError(
        err instanceof Error ? err.message : "Failed to add user"
      );
    } finally {
      setCreatingUser(false);
    }
  };

  const handleRemoveUser = async (id: string) => {
    if (!isPrimaryAdmin) return;
    const res = await fetch(
      `/api/admin/panel-users?id=${encodeURIComponent(id)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setPanelUsers((prev) => prev.filter((u) => u.id !== id));
    }
  };

  const openHistoryModal = async () => {
    if (!isPrimaryAdmin) return;
    setHistoryModalOpen(true);
    setHistoryLoading(true);
    try {
      const res = await fetch("/api/admin/search-history", {
        cache: "no-store",
      });
      const data = await res.json();
      if (res.ok) {
        setSearchHistory(data.history ?? []);
      }
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleClearSearchHistory = async () => {
    if (!isPrimaryAdmin) return;
    const res = await fetch("/api/admin/search-history?all=true", {
      method: "DELETE",
    });
    if (res.ok) {
      setSearchHistory([]);
    }
  };

  const handleSignOut = async () => {
    await fetch("/api/admin/local-login", { method: "DELETE" });
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
    } catch {
      // ignore if supabase client not configured
    }
    router.push("/admin/login");
    router.refresh();
  };

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100 p-4 sm:p-6">
      <div className="mx-auto max-w-6xl rounded-3xl border border-zinc-800/90 bg-[#0d0d10] p-4 sm:p-6 shadow-2xl">
        {/* Top Bar matching wireframe */}
        <header className="flex flex-wrap items-center justify-between gap-4 pb-6">
          <div className="flex flex-1 items-center gap-3 sm:gap-4 min-w-[260px]">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900">
              <Shield className="h-5 w-5 text-zinc-200" />
            </div>
            <span className="text-base font-semibold tracking-tight text-zinc-100">
              Admin
            </span>

            <form
              onSubmit={handleSearchSubmit}
              className="relative flex-1 max-w-md ml-1"
            >
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="search"
                className="w-full rounded-xl border border-zinc-700/80 bg-zinc-950/90 py-2 pl-10 pr-8 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-zinc-400 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    fetchLogs("", false);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-200"
                  title="Clear search"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </form>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => fetchLogs(searchQuery, false)}
              className="flex h-9 items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900/80 px-3 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-white transition"
              title="Refresh logs"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            {isPrimaryAdmin && (
              <button
                type="button"
                onClick={openHistoryModal}
                className="flex h-10 items-center gap-1.5 rounded-full border border-zinc-700/80 bg-zinc-900 px-3.5 text-xs font-medium text-zinc-200 hover:border-zinc-500 hover:bg-zinc-800 transition"
                title="Search History (Admin Only)"
              >
                <History className="h-4 w-4" />
                <span className="hidden sm:inline">Search History</span>
              </button>
            )}

            {/* Top-right circular profile/user management button */}
            <button
              type="button"
              onClick={openUserModal}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-zinc-600 bg-zinc-900 text-zinc-100 hover:border-zinc-400 hover:bg-zinc-800 transition"
              title={
                isPrimaryAdmin
                  ? "Manage Users (Assign ID & Password)"
                  : `Signed in as ${userEmail}`
              }
            >
              <User className="h-5 w-5" />
            </button>
          </div>
        </header>

        {/* Schema setup notice if tables haven't been created yet */}
        {schemaMissing && (
          <div className="mb-5 rounded-2xl border border-amber-500/40 bg-amber-950/30 p-4 text-xs text-amber-200 space-y-2">
            <div className="flex items-center gap-2 font-semibold text-amber-300">
              <AlertTriangle className="h-4 w-4" />
              <span>Supabase tables not found yet</span>
            </div>
            <p className="text-amber-200/90">
              Run <code className="font-mono text-amber-100">supabase/input_logs_schema.sql</code> in your Supabase Dashboard SQL Editor to create{" "}
              <code className="font-mono">input_logs</code>,{" "}
              <code className="font-mono">panel_users</code>, and{" "}
              <code className="font-mono">admin_search_history</code>, then click Refresh.
            </p>
          </div>
        )}

        {errorMsg && !schemaMissing && (
          <div className="mb-4 rounded-xl border border-red-500/40 bg-red-950/30 px-4 py-2.5 text-xs text-red-300">
            {errorMsg}
          </div>
        )}

        {/* Captured Data Rows */}
        <div className="space-y-3">
          {loading ? (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950/60 py-14 text-center text-sm text-zinc-500">
              Loading captured inputs from Supabase...
            </div>
          ) : logs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-950/50 py-14 text-center space-y-1.5">
              <p className="text-sm font-medium text-zinc-300">
                No captured input logs yet
              </p>
              <p className="text-xs text-zinc-500">
                Start typing text, numbers, or symbols on the home screen (<code className="font-mono">/</code>) and it will appear here in order.
              </p>
            </div>
          ) : (
            logs.map((row, idx) => {
              const { date, time } = formatDateTimeParts(row.created_at);
              const tokens = Array.isArray(row.tokens) ? row.tokens : [];
              const isCopied = copiedId === row.id;

              return (
                <div
                  key={row.id}
                  className="flex flex-col sm:flex-row sm:items-stretch rounded-2xl border border-zinc-700/80 bg-zinc-950/90 hover:border-zinc-600 transition"
                >
                  {/* Row Index */}
                  <div className="flex items-center justify-between sm:justify-center sm:w-14 shrink-0 px-4 py-2.5 sm:py-3 border-b sm:border-b-0 sm:border-r border-dashed border-zinc-700/80 text-sm font-mono text-zinc-400">
                    <span>{idx + 1}</span>
                    <span className="sm:hidden text-xs text-zinc-500">
                      {date} · {time}
                    </span>
                  </div>

                  {/* Ordered Tokens (Text + Admin-Only Colored Indicators) */}
                  <div className="flex-1 px-4 py-3 flex flex-wrap items-center gap-y-1.5 min-w-0">
                    {tokens.length > 0 ? (
                      tokens.map((tok, tIdx) => (
                        <TokenBadge
                          key={`${row.id}-${tIdx}`}
                          token={tok}
                          isPrimaryAdmin={isPrimaryAdmin}
                        />
                      ))
                    ) : (
                      <span className="font-mono text-sm text-zinc-300">
                        {row.plain_text}
                      </span>
                    )}
                  </div>

                  {/* Date & Time */}
                  <div className="hidden sm:flex flex-col items-center justify-center w-44 shrink-0 px-3 py-3 border-l border-dashed border-zinc-700/80 text-center font-mono text-xs text-zinc-300 leading-relaxed">
                    <span>{date}</span>
                    <span className="text-[11px] text-zinc-400">{time}</span>
                  </div>

                  {/* Copy & Admin-Only Delete */}
                  <div className="flex items-center justify-end sm:justify-center gap-2 px-4 py-2.5 sm:py-3 sm:w-24 shrink-0 border-t sm:border-t-0 sm:border-l border-dashed border-zinc-700/80">
                    <button
                      type="button"
                      onClick={() => handleCopyRow(row)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-600 hover:text-white transition"
                      title="Copy text, numbers & symbols in order"
                    >
                      {isCopied ? (
                        <Check className="h-4 w-4 text-emerald-400" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                    </button>

                    {isPrimaryAdmin && (
                      <button
                        type="button"
                        onClick={() => handleDeleteRow(row.id)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-red-500/60 hover:text-red-400 transition"
                        title="Remove row (Admin Only)"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Top-Right User Management / Account Modal */}
      {userModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-[#111115] p-5 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div>
                <h2 className="text-base font-semibold text-zinc-100">
                  {isPrimaryAdmin ? "User Access Management" : "Account"}
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Signed in as{" "}
                  <span className="font-mono text-zinc-200">{userEmail}</span>{" "}
                  ({isPrimaryAdmin ? "Primary Admin" : "Assigned User"})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUserModalOpen(false)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isPrimaryAdmin && (
              <>
                <form onSubmit={handleCreateUser} className="space-y-3">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>Assign New User (ID & Password)</span>
                  </div>

                  {userFormError && (
                    <div className="rounded-lg border border-red-500/40 bg-red-950/30 px-3 py-2 text-xs text-red-300">
                      {userFormError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      required
                      value={newUserId}
                      onChange={(e) => setNewUserId(e.target.value)}
                      placeholder="User ID (e.g. user01)"
                      className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-zinc-400 focus:outline-none"
                    />
                    <input
                      type="password"
                      required
                      value={newUserPassword}
                      onChange={(e) => setNewUserPassword(e.target.value)}
                      placeholder="Password"
                      className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-zinc-400 focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={creatingUser}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-white disabled:opacity-60 transition"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {creatingUser ? "Adding User..." : "Add User"}
                  </button>
                </form>

                <div className="space-y-2">
                  <div className="text-xs font-medium text-zinc-400">
                    Assigned Users ({panelUsers.length})
                  </div>
                  <div className="max-h-52 overflow-y-auto space-y-2 pr-1">
                    {usersLoading ? (
                      <p className="text-xs text-zinc-500 py-3 text-center">
                        Loading users...
                      </p>
                    ) : panelUsers.length === 0 ? (
                      <p className="text-xs text-zinc-500 py-3 text-center border border-dashed border-zinc-800 rounded-xl">
                        No sub-users assigned yet.
                      </p>
                    ) : (
                      panelUsers.map((u) => (
                        <div
                          key={u.id}
                          className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2"
                        >
                          <div>
                            <div className="font-mono text-sm text-zinc-100">
                              {u.user_id}
                            </div>
                            <div className="text-[11px] text-zinc-500">
                              Added {formatDateTimeParts(u.created_at).date}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveUser(u.id)}
                            className="rounded-lg border border-zinc-800 p-1.5 text-zinc-400 hover:border-red-500/60 hover:text-red-400 transition"
                            title="Remove user"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </>
            )}

            <div className="pt-2 border-t border-zinc-800 flex justify-end">
              <button
                type="button"
                onClick={handleSignOut}
                className="flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800 transition"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Admin-Only Search History Modal */}
      {historyModalOpen && isPrimaryAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-zinc-800 bg-[#111115] p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div>
                <h2 className="text-base font-semibold text-zinc-100">
                  Admin Search History
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Visible only to Primary Admin
                </p>
              </div>
              <div className="flex items-center gap-2">
                {searchHistory.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearSearchHistory}
                    className="rounded-lg border border-zinc-700 px-2.5 py-1 text-xs text-zinc-300 hover:border-red-500/50 hover:text-red-300"
                  >
                    Clear All
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setHistoryModalOpen(false)}
                  className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
              {historyLoading ? (
                <p className="text-xs text-zinc-500 py-6 text-center">
                  Loading search history...
                </p>
              ) : searchHistory.length === 0 ? (
                <p className="text-xs text-zinc-500 py-6 text-center border border-dashed border-zinc-800 rounded-xl">
                  No searches recorded yet.
                </p>
              ) : (
                searchHistory.map((item) => {
                  const { date, time } = formatDateTimeParts(item.created_at);
                  return (
                    <div
                      key={item.id}
                      onClick={() => {
                        setSearchQuery(item.query);
                        fetchLogs(item.query, false);
                        setHistoryModalOpen(false);
                      }}
                      className="cursor-pointer flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 hover:border-zinc-600 transition"
                    >
                      <div>
                        <div className="font-mono text-sm text-zinc-100">
                          {item.query}
                        </div>
                        <div className="text-[11px] text-zinc-500">
                          by {item.searched_by} · {item.result_count} match(es)
                        </div>
                      </div>
                      <div className="text-right font-mono text-[11px] text-zinc-400">
                        <div>{date}</div>
                        <div>{time}</div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
