-- ============================================================================
-- Dynamic Input & URL-Loader Module: dynamic_pages table + RLS policies
-- Run this script in the Supabase SQL Editor.
-- ============================================================================

-- 1. Ensure UUID extension is available
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 2. Create dynamic_pages table
CREATE TABLE IF NOT EXISTS public.dynamic_pages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index for fast URL-based slug lookups
CREATE INDEX IF NOT EXISTS idx_dynamic_pages_slug
  ON public.dynamic_pages (slug);

-- 3. Automatically keep updated_at current on INSERT/UPDATE
CREATE OR REPLACE FUNCTION public.handle_dynamic_pages_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_dynamic_pages_updated_at ON public.dynamic_pages;
CREATE TRIGGER trg_dynamic_pages_updated_at
  BEFORE UPDATE ON public.dynamic_pages
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_dynamic_pages_updated_at();

-- 4. Enable Row Level Security (RLS)
ALTER TABLE public.dynamic_pages ENABLE ROW LEVEL SECURITY;

-- Public read access so /p/[slug] can load pages for any visitor
DROP POLICY IF EXISTS "Public can read dynamic_pages" ON public.dynamic_pages;
CREATE POLICY "Public can read dynamic_pages"
  ON public.dynamic_pages
  FOR SELECT
  USING (true);

-- Admin write access (authenticated users in admin_users, JWT admin role,
-- or any authenticated user if admin_users is not used).
-- Tighten or replace this check to match your exact auth model.
DROP POLICY IF EXISTS "Authenticated admins can insert dynamic_pages" ON public.dynamic_pages;
CREATE POLICY "Authenticated admins can insert dynamic_pages"
  ON public.dynamic_pages
  FOR INSERT
  WITH CHECK (
    auth.role() = 'authenticated'
    AND (
      COALESCE((auth.jwt() -> 'app_metadata' ->> 'role') IN ('admin', 'superadmin'), FALSE)
      OR NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'admin_users')
      OR EXISTS (SELECT 1 FROM public.admin_users au WHERE au.user_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "Authenticated admins can update dynamic_pages" ON public.dynamic_pages;
CREATE POLICY "Authenticated admins can update dynamic_pages"
  ON public.dynamic_pages
  FOR UPDATE
  USING (
    auth.role() = 'authenticated'
    AND (
      COALESCE((auth.jwt() -> 'app_metadata' ->> 'role') IN ('admin', 'superadmin'), FALSE)
      OR NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'admin_users')
      OR EXISTS (SELECT 1 FROM public.admin_users au WHERE au.user_id = auth.uid())
    )
  )
  WITH CHECK (
    auth.role() = 'authenticated'
    AND (
      COALESCE((auth.jwt() -> 'app_metadata' ->> 'role') IN ('admin', 'superadmin'), FALSE)
      OR NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'admin_users')
      OR EXISTS (SELECT 1 FROM public.admin_users au WHERE au.user_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "Authenticated admins can delete dynamic_pages" ON public.dynamic_pages;
CREATE POLICY "Authenticated admins can delete dynamic_pages"
  ON public.dynamic_pages
  FOR DELETE
  USING (
    auth.role() = 'authenticated'
    AND (
      COALESCE((auth.jwt() -> 'app_metadata' ->> 'role') IN ('admin', 'superadmin'), FALSE)
      OR NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'admin_users')
      OR EXISTS (SELECT 1 FROM public.admin_users au WHERE au.user_id = auth.uid())
    )
  );

-- ----------------------------------------------------------------------------
-- OPTIONAL: Uncomment below ONLY if you want public (unauthenticated)
-- submissions from /admin/editor without signing into Supabase Auth.
-- ----------------------------------------------------------------------------
-- DROP POLICY IF EXISTS "Public can upsert dynamic_pages" ON public.dynamic_pages;
-- CREATE POLICY "Public can upsert dynamic_pages"
--   ON public.dynamic_pages
--   FOR ALL
--   USING (true)
--   WITH CHECK (true);
