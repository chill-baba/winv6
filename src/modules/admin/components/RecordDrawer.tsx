"use client";

import React, { useEffect, useState } from "react";
import { X, Loader2, Eye, Pencil, Sparkles } from "lucide-react";
import type { AdminColumnConfig, AdminRecord, AdminTableConfig } from "../types";
import { renderMarkdownToHtml } from "../utils/markdown";
import { slugify } from "../utils/export";
import { MediaUploader } from "./MediaUploader";
import { JsonMetadataEditor } from "./JsonMetadataEditor";

interface RecordDrawerProps {
  open: boolean;
  table: AdminTableConfig;
  record: AdminRecord | null;
  saving: boolean;
  onClose: () => void;
  onSave: (payload: Record<string, unknown>, existingId?: string) => Promise<void>;
}

export function RecordDrawer({
  open,
  table,
  record,
  saving,
  onClose,
  onSave,
}: RecordDrawerProps) {
  const [formState, setFormState] = useState<Record<string, unknown>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [markdownTab, setMarkdownTab] = useState<Record<string, "write" | "preview">>({});

  const editableColumns = table.columns.filter((c) => c.editable !== false);

  useEffect(() => {
    if (!open) return;
    const initial: Record<string, unknown> = {};
    for (const col of editableColumns) {
      if (record && record[col.key] !== undefined && record[col.key] !== null) {
        initial[col.key] = record[col.key];
      } else if (col.defaultValue !== undefined) {
        initial[col.key] =
          typeof col.defaultValue === "object"
            ? JSON.parse(JSON.stringify(col.defaultValue))
            : col.defaultValue;
      } else {
        initial[col.key] = col.type === "json" ? {} : col.type === "number" ? 0 : "";
      }
    }
    setFormState(initial);
    setErrors({});
    setMarkdownTab({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, record, table.name]);

  if (!open) return null;

  const setField = (col: AdminColumnConfig, value: unknown) => {
    setFormState((prev) => {
      const next = { ...prev, [col.key]: value };
      // Auto-generate slug on create if another column references this column
      if (!record) {
        for (const candidate of editableColumns) {
          if (candidate.type === "slug" && candidate.slugFrom === col.key) {
            const currentSlug = String(prev[candidate.key] ?? "");
            const expectedPrevSlug = slugify(String(prev[col.key] ?? ""));
            if (!currentSlug || currentSlug === expectedPrevSlug) {
              next[candidate.key] = slugify(String(value ?? ""));
            }
          }
        }
      }
      return next;
    });

    if (errors[col.key]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[col.key];
        return next;
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};

    for (const col of editableColumns) {
      const val = formState[col.key];
      if (col.required) {
        if (val === undefined || val === null || String(val).trim() === "") {
          nextErrors[col.key] = `${col.label} is required`;
        }
      }
      if (col.type === "slug" && val) {
        if (!/^[a-z0-9-_]+$/.test(String(val))) {
          nextErrors[col.key] = "Use lowercase letters, numbers, hyphens, or underscores";
        }
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    await onSave(formState, record?.id);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-2xl flex-col border-l border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              {record ? `Edit ${table.singularLabel}` : `Create ${table.singularLabel}`}
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Table: <span className="font-mono">{table.name}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-700 dark:hover:text-zinc-200"
            aria-label="Close drawer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
            {editableColumns.map((col) => {
              const val = formState[col.key];
              const err = errors[col.key];

              return (
                <div key={col.key} className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor={`field-${col.key}`}
                      className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                    >
                      {col.label}
                      {col.required && <span className="ml-1 text-red-500">*</span>}
                    </label>

                    {col.type === "slug" && col.slugFrom && (
                      <button
                        type="button"
                        onClick={() =>
                          setField(col, slugify(String(formState[col.slugFrom!] ?? "")))
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                      >
                        <Sparkles className="h-3 w-3" />
                        Generate from {col.slugFrom}
                      </button>
                    )}

                    {col.type === "markdown" && (
                      <div className="inline-flex rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-0.5">
                        <button
                          type="button"
                          onClick={() =>
                            setMarkdownTab((prev) => ({ ...prev, [col.key]: "write" }))
                          }
                          className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium ${
                            (markdownTab[col.key] ?? "write") === "write"
                              ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs"
                              : "text-zinc-500"
                          }`}
                        >
                          <Pencil className="h-3 w-3" />
                          Write
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setMarkdownTab((prev) => ({ ...prev, [col.key]: "preview" }))
                          }
                          className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium ${
                            markdownTab[col.key] === "preview"
                              ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs"
                              : "text-zinc-500"
                          }`}
                        >
                          <Eye className="h-3 w-3" />
                          Preview
                        </button>
                      </div>
                    )}
                  </div>

                  {col.type === "select" ? (
                    <select
                      id={`field-${col.key}`}
                      value={String(val ?? "")}
                      onChange={(e) => setField(col, e.target.value)}
                      className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
                    >
                      {(col.options ?? []).map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  ) : col.type === "markdown" ? (
                    (markdownTab[col.key] ?? "write") === "write" ? (
                      <textarea
                        id={`field-${col.key}`}
                        rows={8}
                        value={String(val ?? "")}
                        onChange={(e) => setField(col, e.target.value)}
                        placeholder={col.placeholder}
                        className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2 font-mono text-xs leading-relaxed text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
                      />
                    ) : (
                      <div
                        className="min-h-[190px] rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/40 p-4 text-sm text-zinc-800 dark:text-zinc-200"
                        dangerouslySetInnerHTML={{
                          __html: renderMarkdownToHtml(String(val ?? "")),
                        }}
                      />
                    )
                  ) : col.type === "textarea" ? (
                    <textarea
                      id={`field-${col.key}`}
                      rows={4}
                      value={String(val ?? "")}
                      onChange={(e) => setField(col, e.target.value)}
                      placeholder={col.placeholder}
                      className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
                    />
                  ) : col.type === "image" ? (
                    <MediaUploader
                      value={String(val ?? "")}
                      onChange={(url) => setField(col, url)}
                      placeholder={col.placeholder}
                    />
                  ) : col.type === "json" ? (
                    <JsonMetadataEditor
                      value={(val as Record<string, unknown>) ?? {}}
                      onChange={(next) => setField(col, next)}
                    />
                  ) : col.type === "number" ? (
                    <input
                      id={`field-${col.key}`}
                      type="number"
                      value={Number(val ?? 0)}
                      onChange={(e) => setField(col, Number(e.target.value))}
                      className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
                    />
                  ) : col.type === "boolean" ? (
                    <label className="inline-flex items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300">
                      <input
                        type="checkbox"
                        checked={Boolean(val)}
                        onChange={(e) => setField(col, e.target.checked)}
                        className="h-4 w-4 rounded border-zinc-300 dark:border-zinc-700"
                      />
                      Enabled
                    </label>
                  ) : (
                    <input
                      id={`field-${col.key}`}
                      type="text"
                      value={String(val ?? "")}
                      onChange={(e) => setField(col, e.target.value)}
                      placeholder={col.placeholder}
                      className={`w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none ${
                        col.type === "slug" ? "font-mono text-xs" : ""
                      }`}
                    />
                  )}

                  {col.helperText && !err && (
                    <p className="text-[11px] text-zinc-400">{col.helperText}</p>
                  )}
                  {err && <p className="text-xs text-red-500">{err}</p>}
                </div>
              );
            })}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2.5 border-t border-zinc-200 dark:border-zinc-800 px-6 py-4">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-2 text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 dark:bg-zinc-100 px-4 py-2 text-sm font-medium text-white dark:text-zinc-900 hover:opacity-90 disabled:opacity-50"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {record ? "Save Changes" : `Create ${table.singularLabel}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
