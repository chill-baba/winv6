"use client";

import React, { useState } from "react";
import { Plus, Trash2, Code2, List } from "lucide-react";

interface JsonMetadataEditorProps {
  value: Record<string, unknown>;
  onChange: (next: Record<string, unknown>) => void;
}

export function JsonMetadataEditor({ value, onChange }: JsonMetadataEditorProps) {
  const [mode, setMode] = useState<"kv" | "raw">("kv");
  const [rawText, setRawText] = useState<string>(() => JSON.stringify(value ?? {}, null, 2));
  const [rawError, setRawError] = useState<string | null>(null);
  const [newKey, setNewKey] = useState("");
  const [newVal, setNewVal] = useState("");

  const entries = Object.entries(value ?? {});

  const parseSmartValue = (input: string): unknown => {
    const trimmed = input.trim();
    if (trimmed === "true") return true;
    if (trimmed === "false") return false;
    if (trimmed !== "" && !Number.isNaN(Number(trimmed))) return Number(trimmed);
    if (
      (trimmed.startsWith("{") && trimmed.endsWith("}")) ||
      (trimmed.startsWith("[") && trimmed.endsWith("]"))
    ) {
      try {
        return JSON.parse(trimmed);
      } catch {
        return input;
      }
    }
    return input;
  };

  const handleSwitchMode = (nextMode: "kv" | "raw") => {
    if (nextMode === "raw") {
      setRawText(JSON.stringify(value ?? {}, null, 2));
      setRawError(null);
    }
    setMode(nextMode);
  };

  const handleRawChange = (text: string) => {
    setRawText(text);
    try {
      const parsed = JSON.parse(text);
      if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
        setRawError("Metadata must be a JSON object (e.g. {\"key\": \"value\"})");
        return;
      }
      setRawError(null);
      onChange(parsed as Record<string, unknown>);
    } catch {
      setRawError("Invalid JSON syntax");
    }
  };

  const handleAddPair = () => {
    const key = newKey.trim();
    if (!key) return;
    onChange({ ...(value ?? {}), [key]: parseSmartValue(newVal) });
    setNewKey("");
    setNewVal("");
  };

  const handleUpdateValue = (key: string, val: string) => {
    onChange({ ...(value ?? {}), [key]: parseSmartValue(val) });
  };

  const handleRemoveKey = (key: string) => {
    const next = { ...(value ?? {}) };
    delete next[key];
    onChange(next);
  };

  return (
    <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/40 p-3">
      <div className="mb-2.5 flex items-center justify-between">
        <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
          {entries.length} {entries.length === 1 ? "property" : "properties"}
        </span>
        <div className="inline-flex rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-0.5">
          <button
            type="button"
            onClick={() => handleSwitchMode("kv")}
            className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium transition-colors ${
              mode === "kv"
                ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
            }`}
          >
            <List className="h-3 w-3" />
            Key-Value
          </button>
          <button
            type="button"
            onClick={() => handleSwitchMode("raw")}
            className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium transition-colors ${
              mode === "raw"
                ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
            }`}
          >
            <Code2 className="h-3 w-3" />
            Raw JSON
          </button>
        </div>
      </div>

      {mode === "kv" ? (
        <div className="space-y-2">
          {entries.map(([k, v]) => (
            <div key={k} className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={k}
                className="w-1/3 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-800/70 px-2.5 py-1.5 font-mono text-xs text-zinc-700 dark:text-zinc-300"
              />
              <input
                type="text"
                value={typeof v === "object" ? JSON.stringify(v) : String(v ?? "")}
                onChange={(e) => handleUpdateValue(k, e.target.value)}
                className="flex-1 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => handleRemoveKey(k)}
                className="rounded-md p-1.5 text-zinc-400 hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-600"
                aria-label={`Remove ${k}`}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}

          <div className="flex items-center gap-2 pt-1">
            <input
              type="text"
              value={newKey}
              onChange={(e) => setNewKey(e.target.value)}
              placeholder="key (e.g. author)"
              className="w-1/3 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-2.5 py-1.5 font-mono text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none"
            />
            <input
              type="text"
              value={newVal}
              onChange={(e) => setNewVal(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddPair();
                }
              }}
              placeholder="value (e.g. Jane Doe)"
              className="flex-1 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleAddPair}
              className="inline-flex items-center gap-1 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-1.5">
          <textarea
            rows={6}
            value={rawText}
            onChange={(e) => handleRawChange(e.target.value)}
            className="w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-2.5 font-mono text-xs text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
          />
          {rawError && <p className="text-xs text-red-500">{rawError}</p>}
        </div>
      )}
    </div>
  );
}
