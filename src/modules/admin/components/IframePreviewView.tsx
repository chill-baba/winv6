"use client";

import React, { useState } from "react";
import {
  Globe,
  RefreshCw,
  ExternalLink,
  Monitor,
  Tablet,
  Smartphone,
  Info,
} from "lucide-react";
import { adminConfig } from "../admin.config";

export function IframePreviewView() {
  const [urlInput, setUrlInput] = useState(adminConfig.iframePreview.defaultUrl);
  const [activeUrl, setActiveUrl] = useState(adminConfig.iframePreview.defaultUrl);
  const [viewport, setViewport] = useState<"desktop" | "tablet" | "mobile">("desktop");
  const [reloadKey, setReloadKey] = useState(0);

  const handleLoadUrl = (e: React.FormEvent) => {
    e.preventDefault();
    let normalized = urlInput.trim();
    if (!normalized) return;
    if (
      !normalized.startsWith("/") &&
      !normalized.startsWith("http://") &&
      !normalized.startsWith("https://")
    ) {
      normalized = `https://${normalized}`;
    }
    setUrlInput(normalized);
    setActiveUrl(normalized);
    setReloadKey((k) => k + 1);
  };

  const widthClass =
    viewport === "desktop"
      ? "w-full"
      : viewport === "tablet"
      ? "w-[768px] max-w-full"
      : "w-[390px] max-w-full";

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Live Website Preview
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Choose or enter a website URL below to load it inside the preview iframe.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-0.5 self-start">
          <button
            type="button"
            onClick={() => setViewport("desktop")}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium ${
              viewport === "desktop"
                ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                : "text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
            }`}
          >
            <Monitor className="h-3.5 w-3.5" />
            Desktop
          </button>
          <button
            type="button"
            onClick={() => setViewport("tablet")}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium ${
              viewport === "tablet"
                ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                : "text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
            }`}
          >
            <Tablet className="h-3.5 w-3.5" />
            Tablet
          </button>
          <button
            type="button"
            onClick={() => setViewport("mobile")}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium ${
              viewport === "mobile"
                ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                : "text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
            }`}
          >
            <Smartphone className="h-3.5 w-3.5" />
            Mobile
          </button>
        </div>
      </div>

      {/* URL Selector & Presets */}
      <div className="space-y-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-4">
        <form onSubmit={handleLoadUrl} className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Globe className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="Which website should load in the iframe? (e.g. / or https://example.com)"
              className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 pl-9 pr-3 py-2 font-mono text-xs text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-400 focus:bg-white dark:focus:bg-zinc-950 focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="rounded-lg bg-zinc-900 dark:bg-zinc-100 px-4 py-2 text-xs font-medium text-white dark:text-zinc-900 hover:opacity-90"
            >
              Load Website
            </button>
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-2 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-900"
              aria-label="Reload iframe"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
            <a
              href={activeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-2 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-900"
              aria-label="Open in new tab"
            >
              <ExternalLink className="h-4 w-4" />
            </a>
          </div>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-medium text-zinc-400">Presets:</span>
          {adminConfig.iframePreview.presets.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                setUrlInput(preset.url);
                setActiveUrl(preset.url);
                setReloadKey((k) => k + 1);
              }}
              className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                activeUrl === preset.url
                  ? "border-zinc-900 dark:border-zinc-100 bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                  : "border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-900"
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="flex items-start gap-2 rounded-lg bg-zinc-50 dark:bg-zinc-900/60 px-3 py-2 text-[11px] text-zinc-500 dark:text-zinc-400">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-400" />
          <span>
            External domains that send <span className="font-mono">X-Frame-Options: DENY</span> or
            restrictive CSP headers cannot be embedded in an iframe—use{" "}
            <span className="font-mono">/</span> for your local site or open external sites in a new
            tab.
          </span>
        </div>
      </div>

      {/* Iframe Canvas */}
      <div className="flex justify-center rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100/70 dark:bg-zinc-900/50 p-3">
        <div
          className={`${widthClass} h-[620px] overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white shadow-sm transition-all`}
        >
          <iframe
            key={`${activeUrl}-${reloadKey}`}
            src={activeUrl}
            title="Website Live Preview"
            className="h-full w-full border-0"
          />
        </div>
      </div>
    </div>
  );
}
