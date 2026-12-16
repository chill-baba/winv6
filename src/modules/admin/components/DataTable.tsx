"use client";

import React, { useMemo, useState } from "react";
import {
  Search,
  Plus,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Trash2,
  Download,
  CheckSquare,
  Archive,
  Globe,
  Loader2,
} from "lucide-react";
import type { AdminColumnConfig, AdminRecord, AdminTableConfig } from "../types";
import { exportRecordsAsCsv, exportRecordsAsJson } from "../utils/export";

interface DataTableProps {
  table: AdminTableConfig;
  records: AdminRecord[];
  loading: boolean;
  onCreate: () => void;
  onEdit: (record: AdminRecord) => void;
  onDelete: (record: AdminRecord) => void;
  onBulkStatusChange: (ids: string[], status: string) => Promise<void>;
  onBulkDelete: (ids: string[]) => void;
}

const BADGE_STYLES: Record<string, string> = {
  success:
    "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-900",
  warning:
    "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900",
  danger:
    "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-900",
  info:
    "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-900",
  neutral:
    "bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700",
};

export function DataTable({
  table,
  records,
  loading,
  onCreate,
  onEdit,
  onDelete,
  onBulkStatusChange,
  onBulkDelete,
}: DataTableProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [sortCol, setSortCol] = useState<string>(table.defaultSort.column);
  const [sortAsc, setSortAsc] = useState<boolean>(table.defaultSort.ascending);
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const pageSize = 10;

  const visibleColumns = useMemo(
    () => table.columns.filter((c) => c.showInTable !== false),
    [table.columns]
  );

  const statusCol = table.columns.find((c) => c.key === table.statusField);
  const categoryCol = table.columns.find((c) => c.key === table.categoryField);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records
      .filter((row) => {
        if (statusFilter !== "all" && table.statusField) {
          if (String(row[table.statusField] ?? "") !== statusFilter) return false;
        }
        if (categoryFilter !== "all" && table.categoryField) {
          if (String(row[table.categoryField] ?? "") !== categoryFilter) return false;
        }
        if (q) {
          const matches = table.searchFields.some((field) =>
            String(row[field] ?? "").toLowerCase().includes(q)
          );
          if (!matches) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const av = a[sortCol];
        const bv = b[sortCol];
        if (av === bv) return 0;
        if (av === null || av === undefined) return 1;
        if (bv === null || bv === undefined) return -1;
        if (typeof av === "number" && typeof bv === "number") {
          return sortAsc ? av - bv : bv - av;
        }
        return sortAsc
          ? String(av).localeCompare(String(bv))
          : String(bv).localeCompare(String(av));
      });
  }, [records, search, statusFilter, categoryFilter, sortCol, sortAsc, table]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const allOnPageSelected =
    paginated.length > 0 && paginated.every((r) => selectedIds.has(r.id));

  const toggleSelectAllPage = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allOnPageSelected) {
        paginated.forEach((r) => next.delete(r.id));
      } else {
        paginated.forEach((r) => next.add(r.id));
      }
      return next;
    });
  };

  const toggleRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSort = (colKey: string) => {
    if (sortCol === colKey) {
      setSortAsc((prev) => !prev);
    } else {
      setSortCol(colKey);
      setSortAsc(true);
    }
  };

  const renderCell = (col: AdminColumnConfig, row: AdminRecord) => {
    const val = row[col.key];
    if (col.type === "select") {
      const opt = col.options?.find((o) => o.value === String(val));
      const tone = opt?.badgeTone ?? "neutral";
      return (
        <span
          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${
            BADGE_STYLES[tone] ?? BADGE_STYLES.neutral
          }`}
        >
          {opt?.label ?? String(val ?? "—")}
        </span>
      );
    }
    if (col.type === "date" && val) {
      return (
        <span className="text-xs text-zinc-500 dark:text-zinc-400">
          {new Date(String(val)).toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
            year: "numeric",
          })}
        </span>
      );
    }
    if (col.type === "slug") {
      return (
        <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
          /{String(val ?? "")}
        </span>
      );
    }
    return (
      <span className="font-medium text-zinc-900 dark:text-zinc-100">
        {String(val ?? "—")}
      </span>
    );
  };

  const selectedArray = Array.from(selectedIds);
  const exportTarget =
    selectedArray.length > 0
      ? records.filter((r) => selectedIds.has(r.id))
      : filtered;

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            {table.label}
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            {table.description}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => exportRecordsAsCsv(exportTarget, table.name)}
            disabled={exportTarget.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => exportRecordsAsJson(exportTarget, table.name)}
            disabled={exportTarget.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            JSON
          </button>
          <button
            type="button"
            onClick={onCreate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 px-3.5 py-2 text-xs font-medium text-white dark:text-zinc-900 hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" />
            New {table.singularLabel}
          </button>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col gap-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={`Search ${table.label.toLowerCase()}...`}
            className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 pl-9 pr-3 py-1.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-zinc-900 dark:focus:border-zinc-400 focus:bg-white dark:focus:bg-zinc-950 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {statusCol?.options && (
            <div className="inline-flex rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-0.5">
              <button
                type="button"
                onClick={() => {
                  setStatusFilter("all");
                  setPage(1);
                }}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  statusFilter === "all"
                    ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs"
                    : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
                }`}
              >
                All
              </button>
              {statusCol.options.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setStatusFilter(opt.value);
                    setPage(1);
                  }}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    statusFilter === opt.value
                      ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs"
                      : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {categoryCol?.options && (
            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 focus:outline-none"
            >
              <option value="all">All Categories</option>
              {categoryCol.options.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Bulk Actions Bar */}
      {selectedArray.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/60 dark:bg-indigo-950/30 px-4 py-2.5">
          <div className="flex items-center gap-2 text-xs font-medium text-indigo-900 dark:text-indigo-200">
            <CheckSquare className="h-4 w-4" />
            {selectedArray.length} selected
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {table.statusField && (
              <>
                <button
                  type="button"
                  onClick={async () => {
                    await onBulkStatusChange(selectedArray, "published");
                    setSelectedIds(new Set());
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-zinc-900 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                >
                  <Globe className="h-3 w-3" />
                  Publish
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await onBulkStatusChange(selectedArray, "archived");
                    setSelectedIds(new Set());
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <Archive className="h-3 w-3" />
                  Archive
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                onBulkDelete(selectedArray);
                setSelectedIds(new Set());
              }}
              className="inline-flex items-center gap-1 rounded-md bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-700"
            >
              <Trash2 className="h-3 w-3" />
              Delete Selected
            </button>
          </div>
        </div>
      )}

      {/* Table Container */}
      <div className="overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                <th className="w-10 px-4 py-3">
                  <input
                    type="checkbox"
                    checked={allOnPageSelected}
                    onChange={toggleSelectAllPage}
                    aria-label="Select all rows on page"
                    className="h-3.5 w-3.5 rounded border-zinc-300 dark:border-zinc-700"
                  />
                </th>
                {visibleColumns.map((col) => (
                  <th key={col.key} className="px-4 py-3 whitespace-nowrap">
                    {col.sortable ? (
                      <button
                        type="button"
                        onClick={() => handleSort(col.key)}
                        className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100"
                      >
                        {col.label}
                        <ArrowUpDown className="h-3 w-3 opacity-60" />
                      </button>
                    ) : (
                      col.label
                    )}
                  </th>
                ))}
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {loading ? (
                <tr>
                  <td
                    colSpan={visibleColumns.length + 2}
                    className="px-4 py-12 text-center text-sm text-zinc-500"
                  >
                    <div className="inline-flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Loading {table.label.toLowerCase()}...
                    </div>
                  </td>
                </tr>
              ) : paginated.length === 0 ? (
                <tr>
                  <td
                    colSpan={visibleColumns.length + 2}
                    className="px-4 py-12 text-center text-sm text-zinc-500 dark:text-zinc-400"
                  >
                    No {table.label.toLowerCase()} found. Click{" "}
                    <span className="font-medium text-zinc-900 dark:text-zinc-100">
                      New {table.singularLabel}
                    </span>{" "}
                    to create one.
                  </td>
                </tr>
              ) : (
                paginated.map((row) => (
                  <tr
                    key={row.id}
                    className="transition-colors hover:bg-zinc-50/80 dark:hover:bg-zinc-900/40"
                  >
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(row.id)}
                        onChange={() => toggleRow(row.id)}
                        aria-label={`Select row ${row.id}`}
                        className="h-3.5 w-3.5 rounded border-zinc-300 dark:border-zinc-700"
                      />
                    </td>
                    {visibleColumns.map((col) => (
                      <td key={col.key} className="px-4 py-3 max-w-[260px] truncate">
                        {renderCell(col, row)}
                      </td>
                    ))}
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEdit(row)}
                          className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100"
                          aria-label="Edit record"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(row)}
                          className="rounded-md p-1.5 text-zinc-500 hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-600"
                          aria-label="Delete record"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between border-t border-zinc-200 dark:border-zinc-800 px-4 py-3 text-xs text-zinc-500 dark:text-zinc-400">
          <span>
            Showing{" "}
            <strong className="font-medium text-zinc-900 dark:text-zinc-100">
              {filtered.length === 0 ? 0 : (safePage - 1) * pageSize + 1}
            </strong>
            –
            <strong className="font-medium text-zinc-900 dark:text-zinc-100">
              {Math.min(safePage * pageSize, filtered.length)}
            </strong>{" "}
            of{" "}
            <strong className="font-medium text-zinc-900 dark:text-zinc-100">
              {filtered.length}
            </strong>
          </span>

          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-md border border-zinc-200 dark:border-zinc-800 p-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40"
              aria-label="Previous page"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="px-2 font-medium text-zinc-700 dark:text-zinc-300">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-md border border-zinc-200 dark:border-zinc-800 p-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40"
              aria-label="Next page"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
