# Plug-and-Play Supabase Admin Panel & Data Management Module

A self-contained, Vercel-ready **Admin Dashboard & Public Data Layer** built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, and **Supabase** (Database, Auth, RLS, and Storage).

## Folder Structure

```text
src/
├── lib/supabase/
│   ├── client.ts             # Browser Supabase client
│   ├── server.ts             # Server Component, Route Handler & Service Role clients
│   ├── middleware.ts         # Session refresh & /admin route protection
│   ├── public-data.ts        # Server-side helpers: getPublicData(), getItemBySlug()
│   └── use-supabase-data.ts  # Client-side React hook: useSupabaseData()
├── modules/admin/
│   ├── admin.config.ts       # Single centralized config for tables, columns & UI
│   ├── schema.sql            # Complete Postgres schema, RLS policies & Storage bucket
│   ├── types.ts              # TypeScript interfaces
│   ├── components/           # AdminShell, DataTable, RecordDrawer, MediaUploader, etc.
│   └── utils/                # Markdown preview, CSV/JSON export, Audit logging
└── app/
    ├── admin/page.tsx        # Protected Admin Dashboard
    ├── admin/login/page.tsx  # Admin Login page
    ├── api/admin/health/     # Protected API route example
    └── items/[slug]/page.tsx # Example public detail page
```

---

## 1. Create a Supabase Project & Run `schema.sql`

1. Go to [supabase.com](https://supabase.com) and create a new project.
2. Open **SQL Editor** in the Supabase Dashboard.
3. Copy the entire contents of `src/modules/admin/schema.sql` and click **Run**.
   - Creates `admin_users`, `items`, `site_content`, and `admin_audit_logs`.
   - Enables **Row Level Security (RLS)** so anyone can `SELECT` published rows, while `INSERT`, `UPDATE`, and `DELETE` are strictly restricted to admins (`public.is_admin()`).
   - Creates the `admin-media` public Storage bucket with admin-only upload policies.

---

## 2. Add Environment Variables (Local & Vercel)

### Local Development
Copy `.env.example` to `.env.local` in the project root:

```bash
cp .env.example .env.local
```

Fill in the values from **Supabase Dashboard → Project Settings → API**:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

### Vercel Deployment
1. Push your repository to GitHub/GitLab/Bitbucket and import it into **Vercel**.
2. In **Project Settings → Environment Variables**, add:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (optional, server-only)
   - `NEXT_PUBLIC_SITE_URL` (your production domain, e.g. `https://yoursite.com`)
3. Deploy — no local filesystem writes or extra build steps are required.

---

## 3. Create Your First Admin User

1. In the Supabase Dashboard, go to **Authentication → Users** and click **Add User → Create new user** (enter email & password).
2. Copy the new user's **User UID**.
3. Run this in the **SQL Editor** to grant admin access:

```sql
INSERT INTO public.admin_users (user_id, email, role)
VALUES ('<PASTE_USER_UID_HERE>', 'admin@example.com', 'admin');
```

4. Visit `/admin/login` and sign in!

---

## 4. Plug Into Another Website & Customize `admin.config.ts`

To drop this module into any existing Next.js (App Router + Tailwind) project:

1. Copy `src/modules/admin/`, `src/lib/supabase/`, `src/middleware.ts`, and `src/app/admin/` into your project.
2. Install dependencies:
   ```bash
   npm install @supabase/supabase-js @supabase/ssr lucide-react
   ```
3. Edit **`src/modules/admin/admin.config.ts`** to match your website's tables and columns:
   - Add or rename tables in `adminConfig.tables` (e.g., `products`, `projects`, `posts`).
   - Configure `columns` with types: `text`, `slug`, `markdown`, `textarea`, `select`, `json`, `image`, `number`, `boolean`, `date`.
   - Set `iframePreview.presets` to preview your live site or staging URLs directly inside `/admin`.

### Fetching Public Data on Your Website

**Server Component (SSR / ISR):**
```ts
import { getPublicData, getItemBySlug } from "@/lib/supabase/public-data";

const { data: posts } = await getPublicData("items", { status: "published" });
const { data: post } = await getItemBySlug("items", "welcome-to-cms");
```

**Client Component:**
```ts
import { useSupabaseData } from "@/lib/supabase/use-supabase-data";

const { data, loading, error, refetch } = useSupabaseData("items", {
  status: "published",
  category: "guide",
});
```
