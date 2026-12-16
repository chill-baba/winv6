"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  Keyboard,
  Loader2,
  RotateCcw,
  Save,
} from "lucide-react";
import {
  getSupabaseBrowserClient,
  isSupabaseDynamicPagesConfigured,
  type DynamicPage,
} from "@/lib/supabase";

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

interface DynamicPageEditorProps {
  initialSlug?: string;
}

export function DynamicPageEditor({ initialSlug }: DynamicPageEditorProps) {
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState(initialSlug ? slugify(initialSlug) : "");
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(
    Boolean(initialSlug)
  );
  const [content, setContent] = useState("");

  const [status, setStatus] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [validationErrors, setValidationErrors] = useState<{
    title?: string;
    slug?: string;
    content?: string;
  }>({});
  const [savedPage, setSavedPage] = useState<DynamicPage | null>(null);
  const [copied, setCopied] = useState(false);

  const [recentPages, setRecentPages] = useState<DynamicPage[]>([]);
  const [loadingRecent, setLoadingRecent] = useState(false);

  const titleInputRef = useRef<HTMLInputElement>(null);
  const contentRef = useRef<HTMLTextAreaElement>(null);

  const configured = isSupabaseDynamicPagesConfigured();

  const fetchRecentPages = useCallback(async () => {
    if (!configured) return;
    setLoadingRecent(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const { data, error } = await supabase
        .from("dynamic_pages")
        .select("id, slug, title, content, updated_at")
        .order("updated_at", { ascending: false })
        .limit(8);

      if (!error && data) {
        setRecentPages(data as DynamicPage[]);
      }
    } catch {
      // Ignore silent list fetch failure; save action reports detailed errors.
    } finally {
      setLoadingRecent(false);
    }
  }, [configured]);

  const loadPageBySlug = useCallback(
    async (targetSlug: string) => {
      if (!configured || !targetSlug) return;
      try {
        const supabase = getSupabaseBrowserClient();
        const { data, error } = await supabase
          .from("dynamic_pages")
          .select("id, slug, title, content, updated_at")
          .eq("slug", targetSlug)
          .maybeSingle();

        if (!error && data) {
          const page = data as DynamicPage;
          setTitle(page.title);
          setSlug(page.slug);
          setSlugManuallyEdited(true);
          setContent(page.content);
          setSavedPage(page);
          setStatus("idle");
          setErrorMessage(null);
          setValidationErrors({});
        }
      } catch {
        // Leave editor empty if pre-load fails.
      }
    },
    [configured]
  );

  useEffect(() => {
    void fetchRecentPages();
    if (initialSlug) {
      void loadPageBySlug(slugify(initialSlug));
    }
  }, [fetchRecentPages, initialSlug, loadPageBySlug]);

  const validate = useCallback(
    (nextTitle: string, nextSlug: string, nextContent: string) => {
      const errors: { title?: string; slug?: string; content?: string } = {};

      if (!nextTitle.trim()) {
        errors.title = "Title is required.";
      }

      const normalizedSlug = slugify(nextSlug);
      if (!normalizedSlug) {
        errors.slug = "URL slug is required.";
      } else if (!SLUG_PATTERN.test(normalizedSlug)) {
        errors.slug =
          "Slug may only contain lowercase letters, numbers, and hyphens.";
      }

      if (!nextContent.trim()) {
        errors.content = "Content or data cannot be empty.";
      }

      setValidationErrors(errors);
      return Object.keys(errors).length === 0 ? normalizedSlug : null;
    },
    []
  );

  const handleSave = useCallback(async () => {
    if (status === "saving") return;

    const cleanSlug = validate(title, slug, content);
    if (!cleanSlug) {
      setStatus("error");
      setErrorMessage("Please fix the highlighted fields before saving.");
      return;
    }

    if (!configured) {
      setStatus("error");
      setErrorMessage(
        "Supabase environment variables (NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY) are not configured."
      );
      return;
    }

    setStatus("saving");
    setErrorMessage(null);

    try {
      const supabase = getSupabaseBrowserClient();
      const { data, error } = await supabase
        .from("dynamic_pages")
        .upsert(
          {
            slug: cleanSlug,
            title: title.trim(),
            content,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "slug" }
        )
        .select("id, slug, title, content, updated_at")
        .single();

      if (error) {
        setStatus("error");
        setErrorMessage(
          error.message ||
            "Failed to save to Supabase. Check your RLS policies and Supabase Auth session."
        );
        return;
      }

      const saved = data as DynamicPage;
      setSlug(saved.slug);
      setSavedPage(saved);
      setStatus("saved");
      void fetchRecentPages();
    } catch (err) {
      setStatus("error");
      setErrorMessage(
        err instanceof Error ? err.message : "Unexpected error while saving."
      );
    }
  }, [configured, content, fetchRecentPages, slug, status, title, validate]);

  // Global Ctrl+S / Cmd+S keyboard shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void handleSave();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleSave]);

  const handleTitleChange = (value: string) => {
    setTitle(value);
    if (!slugManuallyEdited) {
      setSlug(slugify(value));
    }
    if (status === "saved") setStatus("idle");
    if (validationErrors.title) {
      setValidationErrors((prev) => ({ ...prev, title: undefined }));
    }
  };

  const handleSlugChange = (value: string) => {
    setSlugManuallyEdited(true);
    setSlug(value.toLowerCase().replace(/\s+/g, "-"));
    if (status === "saved") setStatus("idle");
    if (validationErrors.slug) {
      setValidationErrors((prev) => ({ ...prev, slug: undefined }));
    }
  };

  const handleResetSlug = () => {
    setSlugManuallyEdited(false);
    setSlug(slugify(title));
  };

  const handleContentChange = (value: string) => {
    setContent(value);
    if (status === "saved") setStatus("idle");
    if (validationErrors.content) {
      setValidationErrors((prev) => ({ ...prev, content: undefined }));
    }
  };

  const handleCopyUrl = async () => {
    if (!savedPage) return;
    const url = `${window.location.origin}/p/${savedPage.slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  const lineCount = content ? content.split("\n").length : 0;
  const charCount = content.length;

  return (
    <div className="min-h-screen bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100">
      <div className="mx-auto max-w-5xl px-6 py-8 space-y-8">
        {/* Top bar */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-5">
          <div className="space-y-1">
            <div className="flex items-center gap-3">
              <Link
                href="/admin"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Admin
              </Link>
              <span className="text-zinc-300 dark:text-zinc-700">/</span>
              <span className="text-xs font-mono text-zinc-500">
                dynamic_pages
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight">
              Dynamic Page Editor
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Type your content and save directly to Supabase. Load any saved
              page instantly at{" "}
              <code className="rounded bg-zinc-100 dark:bg-zinc-900 px-1.5 py-0.5 font-mono text-xs">
                /p/[slug]
              </code>
              .
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-500 dark:text-zinc-400">
              <Keyboard className="h-3.5 w-3.5" />
              <kbd className="font-mono">⌘S</kbd> /{" "}
              <kbd className="font-mono">Ctrl+S</kbd> to save
            </span>

            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={status === "saving"}
              className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 dark:bg-zinc-100 px-4 py-2 text-xs font-semibold text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-zinc-200 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {status === "saving" ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="h-3.5 w-3.5" />
                  Save to Supabase
                </>
              )}
            </button>
          </div>
        </header>

        {!configured && (
          <div className="flex items-start gap-3 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 p-4 text-xs text-amber-900 dark:text-amber-200">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold">Supabase is not configured</p>
              <p>
                Set <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code>{" "}
                and{" "}
                <code className="font-mono">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>{" "}
                in your <code className="font-mono">.env</code> file, then run{" "}
                <code className="font-mono">supabase/dynamic_pages.sql</code>.
              </p>
            </div>
          </div>
        )}

        {/* Status banners */}
        {status === "error" && errorMessage && (
          <div className="flex items-start gap-3 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 p-4 text-xs text-red-800 dark:text-red-200">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Save failed</p>
              <p className="mt-0.5">{errorMessage}</p>
            </div>
          </div>
        )}

        {savedPage && status === "saved" && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 p-4 text-xs text-emerald-900 dark:text-emerald-200">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <div>
                <span className="font-semibold">Saved to Supabase</span>
                <span className="mx-1.5 text-emerald-600/60 dark:text-emerald-400/60">
                  ·
                </span>
                <span className="font-mono">/p/{savedPage.slug}</span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyUrl()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100/50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy URL
                  </>
                )}
              </button>

              <Link
                href={`/p/${savedPage.slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 dark:bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 dark:hover:bg-emerald-500"
              >
                Open Live Page
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        )}

        <div className="grid gap-8 lg:grid-cols-[1fr_280px]">
          {/* Main Keyboard Editor Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSave();
            }}
            className="space-y-5"
          >
            {/* Title */}
            <div className="space-y-1.5">
              <label
                htmlFor="dynamic-page-title"
                className="block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
              >
                Title
              </label>
              <input
                ref={titleInputRef}
                id="dynamic-page-title"
                type="text"
                autoFocus
                value={title}
                onChange={(e) => handleTitleChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (!content.trim()) {
                      contentRef.current?.focus();
                    } else {
                      void handleSave();
                    }
                  }
                }}
                placeholder="e.g. Welcome Bonus Guide"
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-2.5 text-sm font-medium outline-none focus:border-zinc-900 dark:focus:border-zinc-400 transition-colors"
              />
              {validationErrors.title && (
                <p className="text-xs text-red-600 dark:text-red-400">
                  {validationErrors.title}
                </p>
              )}
            </div>

            {/* URL Slug */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="dynamic-page-slug"
                  className="block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                >
                  URL Slug
                </label>
                {slugManuallyEdited && (
                  <button
                    type="button"
                    onClick={handleResetSlug}
                    className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Auto-generate from title
                  </button>
                )}
              </div>

              <div className="flex items-center rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 focus-within:border-zinc-900 dark:focus-within:border-zinc-400 transition-colors overflow-hidden">
                <span className="border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2.5 font-mono text-xs text-zinc-500 select-none">
                  /p/
                </span>
                <input
                  id="dynamic-page-slug"
                  type="text"
                  value={slug}
                  onChange={(e) => handleSlugChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      if (!content.trim()) {
                        contentRef.current?.focus();
                      } else {
                        void handleSave();
                      }
                    }
                  }}
                  placeholder="welcome-bonus-guide"
                  className="w-full bg-transparent px-3 py-2.5 font-mono text-sm outline-none"
                />
              </div>
              {validationErrors.slug && (
                <p className="text-xs text-red-600 dark:text-red-400">
                  {validationErrors.slug}
                </p>
              )}
            </div>

            {/* Content / Data */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="dynamic-page-content"
                  className="block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                >
                  Content / Data (Markdown, Plain Text, or JSON)
                </label>
                <span className="font-mono text-[11px] text-zinc-400">
                  {lineCount} lines · {charCount} chars
                </span>
              </div>
              <textarea
                ref={contentRef}
                id="dynamic-page-content"
                rows={14}
                value={content}
                onChange={(e) => handleContentChange(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                    e.preventDefault();
                    void handleSave();
                  }
                }}
                placeholder={`# Heading\n\nStart typing your page content here...\n\nTip: Press Cmd+S (or Ctrl+S) or Cmd+Enter to save directly to Supabase.`}
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 font-mono text-sm leading-relaxed outline-none focus:border-zinc-900 dark:focus:border-zinc-400 transition-colors resize-y"
              />
              {validationErrors.content && (
                <p className="text-xs text-red-600 dark:text-red-400">
                  {validationErrors.content}
                </p>
              )}
            </div>

            <div className="flex items-center justify-between pt-1">
              <p className="text-xs text-zinc-500">
                Upserts by <code className="font-mono">slug</code> — saving an
                existing slug updates it in place.
              </p>
              <button
                type="submit"
                disabled={status === "saving"}
                className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 dark:bg-zinc-100 px-4 py-2 text-xs font-semibold text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-zinc-200 disabled:opacity-50 transition-colors cursor-pointer"
              >
                {status === "saving" ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="h-3.5 w-3.5" />
                    Save Page
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Sidebar: Recent Saved Pages */}
          <aside className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Recent Pages
              </h2>
              {loadingRecent && (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-400" />
              )}
            </div>

            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-200 dark:divide-zinc-800 overflow-hidden">
              {recentPages.length === 0 ? (
                <div className="p-4 text-xs text-zinc-500">
                  No saved pages yet. Create your first page using the editor.
                </div>
              ) : (
                recentPages.map((page) => (
                  <div
                    key={page.id}
                    className="flex items-center justify-between gap-2 p-3 hover:bg-zinc-50 dark:hover:bg-zinc-900/60 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setTitle(page.title);
                        setSlug(page.slug);
                        setSlugManuallyEdited(true);
                        setContent(page.content);
                        setSavedPage(page);
                        setStatus("idle");
                        setErrorMessage(null);
                        setValidationErrors({});
                      }}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5 text-xs font-medium truncate">
                        <FileText className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                        <span className="truncate">{page.title}</span>
                      </div>
                      <p className="mt-0.5 font-mono text-[11px] text-zinc-500 truncate">
                        /p/{page.slug}
                      </p>
                    </button>

                    <Link
                      href={`/p/${page.slug}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={`Open /p/${page.slug}`}
                      className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                ))
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
