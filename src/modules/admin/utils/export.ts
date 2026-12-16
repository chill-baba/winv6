import type { AdminRecord } from "../types";

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportRecordsAsJson(records: AdminRecord[], tableName: string) {
  const payload = JSON.stringify(records, null, 2);
  const blob = new Blob([payload], { type: "application/json;charset=utf-8;" });
  triggerDownload(blob, `${tableName}-export-${new Date().toISOString().slice(0, 10)}.json`);
}

function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const str = typeof value === "object" ? JSON.stringify(value) : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportRecordsAsCsv(records: AdminRecord[], tableName: string) {
  if (records.length === 0) return;

  const headers = Array.from(
    records.reduce<Set<string>>((set, row) => {
      Object.keys(row).forEach((k) => set.add(k));
      return set;
    }, new Set())
  );

  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...records.map((row) => headers.map((h) => escapeCsvCell(row[h])).join(",")),
  ];

  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  triggerDownload(blob, `${tableName}-export-${new Date().toISOString().slice(0, 10)}.csv`);
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}
