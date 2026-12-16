import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Pencil } from "lucide-react";
import { getSupabasePublicClient, type DynamicPage } from "@/lib/supabase";
import { renderMarkdownToHtml } from "@/modules/admin/utils/markdown";

export const dynamic = "force-dynamic";

function tryParseJson(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) {
    return null;
  }
  try {
    const parsed = JSON.parse(trimmed);
    return JSON.stringify(parsed, null, 2);
  } catch {
    return null;
  }
}

async function fetchDynamicPage(slug: string): Promise<DynamicPage | null> {
  const supabase = getSupabasePublicClient();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("dynamic_pages")
    .select("id, slug, title, content, updated_at")
    .eq("slug", slug)
    .single();

  if (error || !data) {
    return null;
  }

  return data as DynamicPage;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const page = await fetchDynamicPage(slug);

  if (!page) {
    return {
      title: "Page Not Found",
    };
  }

  return {
    title: page.title || page.slug,
  };
}

export default async function DynamicPageRoute({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const page = await fetchDynamicPage(slug);

  if (!page) {
    notFound();
  }

  const formattedJson = tryParseJson(page.content ?? "");

  return (
    <div className="min-h-screen bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100">
      <main className="mx-auto max-w-3xl px-6 py-12 space-y-8">
        <div className="flex items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Home
          </Link>

          <Link
            href={`/admin/editor?slug=${encodeURIComponent(page.slug)}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 px-2.5 py-1 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900"
          >
            <Pencil className="h-3 w-3" />
            Edit
          </Link>
        </div>

        <header className="space-y-3 border-b border-zinc-200 dark:border-zinc-800 pb-6">
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
            <span className="rounded-full border border-zinc-200 dark:border-zinc-800 px-2.5 py-0.5 font-mono font-medium">
              /p/{page.slug}
            </span>
            <span>·</span>
            <time dateTime={page.updated_at}>
              Updated {new Date(page.updated_at).toLocaleString()}
            </time>
          </div>
          <h1 className="text-3xl font-bold tracking-tight">
            {page.title || page.slug}
          </h1>
        </header>

        {formattedJson ? (
          <pre className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-950 p-5 font-mono text-xs leading-relaxed text-zinc-100">
            <code>{formattedJson}</code>
          </pre>
        ) : (
          <article
            className="text-sm leading-relaxed text-zinc-800 dark:text-zinc-200"
            dangerouslySetInnerHTML={{
              __html: renderMarkdownToHtml(page.content ?? ""),
            }}
          />
        )}
      </main>
    </div>
  );
}
