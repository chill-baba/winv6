import Link from "next/link";
import { ArrowLeft, FileQuestion, Plus } from "lucide-react";

export default function DynamicPageNotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-white dark:bg-zinc-950 px-6 text-zinc-900 dark:text-zinc-100">
      <div className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/40 p-8 text-center space-y-5">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-500">
          <FileQuestion className="h-5 w-5" />
        </div>

        <div className="space-y-2">
          <p className="font-mono text-xs uppercase tracking-wider text-zinc-500">
            404 · Not Found
          </p>
          <h1 className="text-xl font-bold tracking-tight">
            Page does not exist
          </h1>
          <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
            No matching <code className="font-mono">dynamic_pages</code> record
            was found in Supabase for this URL slug.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Home
          </Link>

          <Link
            href="/admin/editor"
            className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 px-3.5 py-2 text-xs font-semibold text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-zinc-200"
          >
            <Plus className="h-3.5 w-3.5" />
            Create in Editor
          </Link>
        </div>
      </div>
    </div>
  );
}
