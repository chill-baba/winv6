/**
 * Lightweight, zero-dependency Markdown-to-HTML renderer with HTML escaping
 * for live preview in the Admin Panel and public demo pages.
 */
function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderInline(text: string): string {
  let out = escapeHtml(text);
  // Inline code
  out = out.replace(
    /`([^`]+)`/g,
    '<code class="rounded bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.5 font-mono text-[0.85em]">$1</code>'
  );
  // Bold
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong class="font-semibold">$1</strong>');
  // Italic
  out = out.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  // Links [label](url) - allow http(s) and relative paths
  out = out.replace(
    /\[([^\]]+)\]\(((?:https?:\/\/|\/)[^\s)]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer" class="underline underline-offset-2 text-indigo-600 dark:text-indigo-400 hover:opacity-80">$1</a>'
  );
  return out;
}

export function renderMarkdownToHtml(markdown: string): string {
  if (!markdown.trim()) {
    return '<p class="text-zinc-400 dark:text-zinc-500 italic">Nothing to preview yet.</p>';
  }

  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const html: string[] = [];
  let inList = false;
  let inCodeBlock = false;
  let codeLines: string[] = [];

  const closeList = () => {
    if (inList) {
      html.push("</ul>");
      inList = false;
    }
  };

  for (const line of lines) {
    if (line.trim().startsWith("```")) {
      closeList();
      if (!inCodeBlock) {
        inCodeBlock = true;
        codeLines = [];
      } else {
        inCodeBlock = false;
        html.push(
          `<pre class="my-3 overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-950 p-3 text-xs text-zinc-100 font-mono"><code>${escapeHtml(
            codeLines.join("\n")
          )}</code></pre>`
        );
      }
      continue;
    }

    if (inCodeBlock) {
      codeLines.push(line);
      continue;
    }

    const trimmed = line.trim();
    if (!trimmed) {
      closeList();
      continue;
    }

    if (trimmed.startsWith("### ")) {
      closeList();
      html.push(`<h3 class="mt-4 mb-1.5 text-base font-semibold">${renderInline(trimmed.slice(4))}</h3>`);
    } else if (trimmed.startsWith("## ")) {
      closeList();
      html.push(`<h2 class="mt-5 mb-2 text-lg font-semibold tracking-tight">${renderInline(trimmed.slice(3))}</h2>`);
    } else if (trimmed.startsWith("# ")) {
      closeList();
      html.push(`<h1 class="mt-2 mb-3 text-xl font-bold tracking-tight">${renderInline(trimmed.slice(2))}</h1>`);
    } else if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
      if (!inList) {
        html.push('<ul class="my-2 list-disc space-y-1 pl-5">');
        inList = true;
      }
      html.push(`<li>${renderInline(trimmed.slice(2))}</li>`);
    } else if (trimmed.startsWith("> ")) {
      closeList();
      html.push(
        `<blockquote class="my-2 border-l-2 border-zinc-300 dark:border-zinc-700 pl-3 text-zinc-600 dark:text-zinc-400 italic">${renderInline(
          trimmed.slice(2)
        )}</blockquote>`
      );
    } else {
      closeList();
      html.push(`<p class="my-2 leading-relaxed">${renderInline(trimmed)}</p>`);
    }
  }

  closeList();
  return html.join("\n");
}
