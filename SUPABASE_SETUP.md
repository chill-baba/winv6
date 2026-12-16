# Supabase Dynamic Input & URL-Loader Setup

This module lets you type content via a keyboard-first editor (`/admin/editor`), save it directly to Supabase (`dynamic_pages`), and load it immediately from the URL (`/p/[slug]`).

## 1. Configure Environment Variables

Copy `.env.example` to `.env.local` (or `.env`) and set your Supabase project credentials from **Supabase Dashboard → Project Settings → API**:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
```

## 2. Create the `dynamic_pages` Table & RLS Policies

1. Open your **Supabase Dashboard → SQL Editor**.
2. Paste and run the contents of [`supabase/dynamic_pages.sql`](supabase/dynamic_pages.sql).

This creates:
- `public.dynamic_pages` (`id`, `slug`, `title`, `content`, `updated_at`)
- An `updated_at` trigger on row updates
- Row Level Security (RLS) policies:
  - Public `SELECT` access so `/p/[slug]` can be viewed by anyone
  - Authenticated admin `INSERT` / `UPDATE` / `DELETE` access (with a commented optional policy at the bottom if you want public unauthenticated submissions)

## 3. Test Saving via Keyboard Input

1. Start the dev server:
   ```bash
   npm run dev
   ```
2. Sign in at `/admin/login` (using your Supabase Auth admin account so RLS permits writes) and navigate to `/admin/editor`.
3. Type a **Title** (the **URL Slug** auto-generates as you type, or you can edit it manually).
4. Type your **Content / Data** (Markdown, plain text, or JSON).
5. Press **`Cmd+S`** (macOS) or **`Ctrl+S`** (Windows/Linux), or **`Cmd+Enter` / `Ctrl+Enter`**, or click **Save to Supabase**.
6. Once saved, click **Open Live Page** to open `/p/[slug]`.

## 4. Test URL-Based Loading & 404 Handling

- **Valid slug**: Visit `/p/<your-slug>` to see the title, slug badge, last updated timestamp, and formatted content.
- **Missing slug**: Visit `/p/does-not-exist` to verify the clean **404 · Not Found** state.
