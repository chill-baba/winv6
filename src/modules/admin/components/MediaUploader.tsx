"use client";

import React, { useRef, useState } from "react";
import { UploadCloud, X, Loader2, Image as ImageIcon } from "lucide-react";
import { adminConfig } from "../admin.config";
import { useToast } from "./ToastProvider";

interface MediaUploaderProps {
  value: string;
  onChange: (url: string) => void;
  placeholder?: string;
}

export function MediaUploader({
  value,
  onChange,
  placeholder = "https://...",
}: MediaUploaderProps) {
  const { toast } = useToast();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);

  const handleFile = async (file: File) => {
    if (!adminConfig.storage.enabled) {
      toast({ type: "error", title: "Storage is disabled in admin.config.ts" });
      return;
    }

    const maxBytes = adminConfig.storage.maxFileSizeMB * 1024 * 1024;
    if (file.size > maxBytes) {
      toast({
        type: "error",
        title: `File exceeds ${adminConfig.storage.maxFileSizeMB}MB limit`,
      });
      return;
    }

    if (
      adminConfig.storage.acceptedTypes.length > 0 &&
      !adminConfig.storage.acceptedTypes.includes(file.type)
    ) {
      toast({
        type: "error",
        title: "Unsupported file type",
        description: `Allowed: ${adminConfig.storage.acceptedTypes.join(", ")}`,
      });
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/admin/upload", {
        method: "POST",
        body: formData,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.publicUrl) {
        throw new Error(json.error || "Upload failed");
      }

      onChange(json.publicUrl);
      toast({ type: "success", title: "Image uploaded to Supabase Storage" });
    } catch (err) {
      toast({
        type: "error",
        title: "Upload failed",
        description: err instanceof Error ? err.message : "Check bucket permissions in schema.sql",
      });
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-2">
        <input
          type="url"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-zinc-900 dark:focus:border-zinc-400 focus:outline-none"
        />
        {value && (
          <button
            type="button"
            onClick={() => onChange("")}
            className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-2 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            aria-label="Clear image URL"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {adminConfig.storage.enabled && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const file = e.dataTransfer.files?.[0];
            if (file) void handleFile(file);
          }}
          onClick={() => inputRef.current?.click()}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed px-4 py-4 text-center transition-colors ${
            dragging
              ? "border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/20"
              : "border-zinc-300 dark:border-zinc-700 hover:border-zinc-400 dark:hover:border-zinc-600 bg-zinc-50/50 dark:bg-zinc-900/40"
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept={adminConfig.storage.acceptedTypes.join(",")}
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleFile(file);
              e.target.value = "";
            }}
          />
          {uploading ? (
            <div className="flex items-center gap-2 text-xs text-zinc-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Uploading to {adminConfig.storage.bucket}...
            </div>
          ) : (
            <div className="flex flex-col items-center gap-1">
              <UploadCloud className="h-5 w-5 text-zinc-400" />
              <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Drop an image here or click to browse
              </p>
              <p className="text-[11px] text-zinc-400">
                Max {adminConfig.storage.maxFileSizeMB}MB · Stored in{" "}
                <span className="font-mono">{adminConfig.storage.bucket}</span>
              </p>
            </div>
          )}
        </div>
      )}

      {value && (
        <div className="relative overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-2">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={value}
              alt="Preview"
              className="h-14 w-14 rounded-md object-cover border border-zinc-200 dark:border-zinc-800"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = "none";
              }}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                <ImageIcon className="h-3.5 w-3.5 text-zinc-400" />
                Image Preview
              </div>
              <p className="truncate font-mono text-[11px] text-zinc-500">{value}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
