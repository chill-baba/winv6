import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getItemBySlug } from "@/lib/supabase/public-data";
import { renderMarkdownToHtml } from "@/modules/admin/utils/markdown";

export const revalidate = 60;

interface PublicItem {
  id: string;
  title: string;
  slug: string;
  category: string;
  content: string;
  cover_image?: string;
  metadata?: Record<string, unknown>;
  created_at: string;
}

export default async function ItemDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { data: item, configured } = await getItemBySlug<PublicItem>("items", slug);

  if (!configured || !item) {
    notFound();
  }

  return (
    <div className="min-h-screen bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100">
      <main className="mx-auto max-w-3xl px-6 py-12 space-y-8">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Home
        </Link>

        <header className="space-y-3 border-b border-zinc-200 dark:border-zinc-800 pb-6">
          <div className="flex items-center gap-2 text-xs text-zinc-500">
            <span className="rounded-full border border-zinc-200 dark:border-zinc-800 px-2.5 py-0.5 font-medium">
              {item.category}
            </span>
            <span>·</span>
            <time>{new Date(item.created_at).toLocaleDateString()}</time>
          </div>
          <h1 className="text-3xl font-bold tracking-tight">{item.title}</h1>
        </header>

        {item.cover_image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.cover_image}
            alt={item.title}
            className="w-full max-h-96 rounded-xl border border-zinc-200 dark:border-zinc-800 object-cover"
          />
        )}

        <article
          className="text-sm leading-relaxed text-zinc-800 dark:text-zinc-200"
          dangerouslySetInnerHTML={{
            __html: renderMarkdownToHtml(item.content ?? ""),
          }}
        />
      </main>
    </div>
  );
}
