-- ============================================================================
-- 1WIN Showcase & Plug-and-Play Admin Panel - Complete Supabase Schema
-- Run this entire script in the Supabase SQL Editor.
-- ============================================================================

-- 1. Extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 2. Admin Users Table (Role-based access control)
CREATE TABLE IF NOT EXISTS public.admin_users (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'superadmin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Helper function: checks either JWT app_metadata.role = 'admin' OR admin_users table
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (
    COALESCE((auth.jwt() -> 'app_metadata' ->> 'role') IN ('admin', 'superadmin'), FALSE)
    OR EXISTS (
      SELECT 1 FROM public.admin_users au
      WHERE au.user_id = auth.uid()
    )
  );
$$;

-- 3. Updated_at Trigger Function
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- 4. Items Table (Catalog, Sportsbook, Casino Games, Promotions, Guides)
CREATE TABLE IF NOT EXISTS public.items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  summary TEXT DEFAULT '',
  content TEXT DEFAULT '',
  cover_image TEXT DEFAULT '',
  image_url TEXT DEFAULT '',
  category TEXT NOT NULL DEFAULT 'sportsbook',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.items ADD COLUMN IF NOT EXISTS cover_image TEXT DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_items_slug ON public.items (slug);
CREATE INDEX IF NOT EXISTS idx_items_status ON public.items (status);
CREATE INDEX IF NOT EXISTS idx_items_category ON public.items (category);
CREATE INDEX IF NOT EXISTS idx_items_created_at ON public.items (created_at DESC);

DROP TRIGGER IF EXISTS trg_items_updated_at ON public.items;
CREATE TRIGGER trg_items_updated_at
  BEFORE UPDATE ON public.items
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- 5. Leads Table (Contact Form Submissions)
CREATE TABLE IF NOT EXISTS public.leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  subject TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_leads_is_read ON public.leads (is_read);
CREATE INDEX IF NOT EXISTS idx_leads_created_at ON public.leads (created_at DESC);

-- 6. Site Settings Table (Hero, About, Footer, Contact Email, Global Config)
CREATE TABLE IF NOT EXISTS public.site_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key TEXT NOT NULL UNIQUE,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_public BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_site_settings_key ON public.site_settings (key);

DROP TRIGGER IF EXISTS trg_site_settings_updated_at ON public.site_settings;
CREATE TRIGGER trg_site_settings_updated_at
  BEFORE UPDATE ON public.site_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- 6b. Site Content Table (Used by Admin Panel 'site_content')
CREATE TABLE IF NOT EXISTS public.site_content (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  section_key TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
  content TEXT DEFAULT '',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_site_content_key ON public.site_content (section_key);
CREATE INDEX IF NOT EXISTS idx_site_content_status ON public.site_content (status);

DROP TRIGGER IF EXISTS trg_site_content_updated_at ON public.site_content;
CREATE TRIGGER trg_site_content_updated_at
  BEFORE UPDATE ON public.site_content
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- 7. Admin Audit Logs Table
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_email TEXT NOT NULL DEFAULT 'unknown',
  action TEXT NOT NULL CHECK (action IN ('create', 'update', 'delete', 'bulk_update', 'bulk_delete')),
  table_name TEXT NOT NULL,
  record_id TEXT,
  summary TEXT NOT NULL DEFAULT '',
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.admin_audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_table_name ON public.admin_audit_logs (table_name);

-- 8. Row Level Security (RLS)
ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_content ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

-- admin_users policies
DROP POLICY IF EXISTS "Admins or self can read admin_users" ON public.admin_users;
CREATE POLICY "Admins or self can read admin_users"
  ON public.admin_users FOR SELECT
  USING (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "Admins can manage admin_users" ON public.admin_users;
CREATE POLICY "Admins can manage admin_users"
  ON public.admin_users FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- items policies: public SELECT for published, admin full access
DROP POLICY IF EXISTS "Public can read published items" ON public.items;
CREATE POLICY "Public can read published items"
  ON public.items FOR SELECT
  USING (status = 'published' OR public.is_admin());

DROP POLICY IF EXISTS "Admins can insert items" ON public.items;
CREATE POLICY "Admins can insert items"
  ON public.items FOR INSERT
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can update items" ON public.items;
CREATE POLICY "Admins can update items"
  ON public.items FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can delete items" ON public.items;
CREATE POLICY "Admins can delete items"
  ON public.items FOR DELETE
  USING (public.is_admin());

-- leads policies: public INSERT for contact form, admin SELECT/UPDATE/DELETE
DROP POLICY IF EXISTS "Public can submit leads" ON public.leads;
CREATE POLICY "Public can submit leads"
  ON public.leads FOR INSERT
  WITH CHECK (true);

DROP POLICY IF EXISTS "Admins can read leads" ON public.leads;
CREATE POLICY "Admins can read leads"
  ON public.leads FOR SELECT
  USING (public.is_admin());

DROP POLICY IF EXISTS "Admins can update leads" ON public.leads;
CREATE POLICY "Admins can update leads"
  ON public.leads FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can delete leads" ON public.leads;
CREATE POLICY "Admins can delete leads"
  ON public.leads FOR DELETE
  USING (public.is_admin());

-- site_settings policies: public SELECT for public keys, admin full access
DROP POLICY IF EXISTS "Public can read public site_settings" ON public.site_settings;
CREATE POLICY "Public can read public site_settings"
  ON public.site_settings FOR SELECT
  USING (is_public = true OR public.is_admin());

DROP POLICY IF EXISTS "Admins can insert site_settings" ON public.site_settings;
CREATE POLICY "Admins can insert site_settings"
  ON public.site_settings FOR INSERT
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can update site_settings" ON public.site_settings;
CREATE POLICY "Admins can update site_settings"
  ON public.site_settings FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can delete site_settings" ON public.site_settings;
CREATE POLICY "Admins can delete site_settings"
  ON public.site_settings FOR DELETE
  USING (public.is_admin());

-- site_content policies: public SELECT for published, admin full access
DROP POLICY IF EXISTS "Public can read published site_content" ON public.site_content;
CREATE POLICY "Public can read published site_content"
  ON public.site_content FOR SELECT
  USING (status = 'published' OR public.is_admin());

DROP POLICY IF EXISTS "Admins can insert site_content" ON public.site_content;
CREATE POLICY "Admins can insert site_content"
  ON public.site_content FOR INSERT
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can update site_content" ON public.site_content;
CREATE POLICY "Admins can update site_content"
  ON public.site_content FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can delete site_content" ON public.site_content;
CREATE POLICY "Admins can delete site_content"
  ON public.site_content FOR DELETE
  USING (public.is_admin());

-- admin_audit_logs policies: admin-only read & insert
DROP POLICY IF EXISTS "Admins can read audit logs" ON public.admin_audit_logs;
CREATE POLICY "Admins can read audit logs"
  ON public.admin_audit_logs FOR SELECT
  USING (public.is_admin());

DROP POLICY IF EXISTS "Admins can insert audit logs" ON public.admin_audit_logs;
CREATE POLICY "Admins can insert audit logs"
  ON public.admin_audit_logs FOR INSERT
  WITH CHECK (public.is_admin());

-- 9. Supabase Storage Bucket ('admin-media' & 'media') for Media Uploads
INSERT INTO storage.buckets (id, name, public)
VALUES ('admin-media', 'admin-media', true), ('media', 'media', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public read access for media" ON storage.objects;
CREATE POLICY "Public read access for media"
  ON storage.objects FOR SELECT
  USING (bucket_id IN ('admin-media', 'media'));

DROP POLICY IF EXISTS "Admins can upload to media" ON storage.objects;
CREATE POLICY "Admins can upload to media"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id IN ('admin-media', 'media') AND public.is_admin());

DROP POLICY IF EXISTS "Admins can update media" ON storage.objects;
CREATE POLICY "Admins can update media"
  ON storage.objects FOR UPDATE
  USING (bucket_id IN ('admin-media', 'media') AND public.is_admin());

DROP POLICY IF EXISTS "Admins can delete from media" ON storage.objects;
CREATE POLICY "Admins can delete from media"
  ON storage.objects FOR DELETE
  USING (bucket_id IN ('admin-media', 'media') AND public.is_admin());

-- 10. Seed Initial 1WIN-Inspired Data (Safe to re-run)
INSERT INTO public.items (title, slug, summary, content, category, status, metadata, sort_order)
VALUES
  (
    '500% Welcome Bonus Package',
    '500-welcome-bonus-package',
    'Unlock up to +500% across your first four deposits for Sportsbook & Casino play.',
    E'# 500% Welcome Bonus Package\n\nStart with a multi-tiered deposit boost designed for both **Sports** and **Casino** players.\n\n## How the Tiers Work\n- **1st Deposit**: +200% bonus credit\n- **2nd Deposit**: +150% bonus credit\n- **3rd Deposit**: +100% bonus credit\n- **4th Deposit**: +50% bonus credit\n\n### Key Highlights\n- Automatic bonus wallet crediting\n- Valid on pre-match, live sports, and top slots\n- Instant progression tracking in your dashboard',
    'promotions',
    'published',
    '{"badge": "+500% Bonus", "highlight": "New Players", "featured": true, "wagering": "Standard Terms"}'::jsonb,
    1
  ),
  (
    'Live Sportsbook & Cricket Exchange',
    'live-sportsbook-cricket',
    '40+ sports with real-time odds, IPL & international cricket markets, and instant cash-out.',
    E'# Live Sportsbook & In-Play Markets\n\nExperience high-speed odds updates across **40+ global and regional sports** including Cricket, Football, Tennis, Kabaddi, and Esports.\n\n## Core Capabilities\n- **Live Streaming**: Watch key matches directly inside the match tracker\n- **Accumulator Boost**: Earn extra percentage payouts on multi-leg slips\n- **Instant Cash-Out**: Lock in profits or reduce exposure before full time',
    'sportsbook',
    'published',
    '{"badge": "40+ Sports", "highlight": "Live Odds", "featured": true, "cashOut": true}'::jsonb,
    2
  ),
  (
    'Aviator & Crash Instant Games',
    'aviator-crash-games',
    'High-velocity multiplier games with provably fair rounds and real-time social leaderboards.',
    E'# Crash & Instant Multiplier Games\n\nJoin fast-paced rounds with **Aviator**, **Lucky Jet**, and **Aviatrix**.\n\n## Why Players Love Instant Games\n- **Provably Fair**: Cryptographically verifiable round outcomes\n- **Dual Bet Controls**: Place two independent bets per flight\n- **Auto Cash-Out**: Set target multipliers for disciplined play',
    'crash-games',
    'published',
    '{"badge": "97% RTP", "highlight": "Instant Play", "featured": true, "provider": "Spribe / 1win Games"}'::jsonb,
    3
  ),
  (
    '10,000+ Slots & Live Dealer Casino',
    'live-dealer-casino-slots',
    'Pragmatic Play, NetEnt, and Evolution live tables including Hindi Roulette & Teen Patti.',
    E'# Live Casino & Top-Tier Slots\n\nBrowse over **10,000+ certified casino titles** from world-class studios.\n\n## Categories\n- **Live Roulette & Blackjack**: HD studio streams with native dealers\n- **Regional Favorites**: Andar Bahar, Teen Patti, and Hindi Roulette\n- **Jackpot Slots**: Megaways, Bonus Buy, and progressive prize pools',
    'casino',
    'published',
    '{"badge": "10,000+ Games", "highlight": "Live HD", "featured": true, "providers": "Evolution, Pragmatic Play"}'::jsonb,
    4
  ),
  (
    '1win Coins Loyalty & Cashback',
    '1win-coins-loyalty',
    'Earn 1win Coins on every spin and sports wager, redeemable directly for real cash.',
    E'# 1win Coins & Weekly Cashback\n\nEvery active wager rewards you with **1win Coins** automatically.\n\n## Benefits\n- **No Complex Tiers**: Coins accumulate in real time\n- **Direct Exchange**: Convert coins to withdrawable balance\n- **Up to 30% Casino Cashback**: Weekly safety net on slot sessions',
    'promotions',
    'published',
    '{"badge": "30% Cashback", "highlight": "VIP Rewards", "featured": false}'::jsonb,
    5
  ),
  (
    'Native Android, iOS & Desktop Apps',
    'native-mobile-apps',
    'Fast, lightweight apps with one-tap biometric login, instant UPI deposits, and live alerts.',
    E'# Play Anywhere with Native Apps\n\nInstall the dedicated **Android APK**, **iOS PWA**, or **Desktop** client for zero-lag live betting.\n\n## Included Features\n- **Shared Wallet**: Seamless balance across Sports, Casino, and Poker\n- **Fast Payments**: UPI, Paytm, PhonePe, Visa/Mastercard, and Crypto\n- **Push Notifications**: Real-time match and payout alerts',
    'platform',
    'published',
    '{"badge": "iOS & Android", "highlight": "Fast App", "featured": false}'::jsonb,
    6
  )
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.site_settings (key, value, is_public)
VALUES
  (
    'hero',
    '{
      "badge": "1WIN PLATFORM · SPORTSBOOK & CASINO",
      "title": "Next-Gen Sports Betting & 10,000+ Casino Games",
      "subtitle": "Experience lightning-fast live odds across 40+ sports, provably fair crash games like Aviator, HD live dealers, and up to a 500% welcome bonus.",
      "primaryCtaLabel": "Explore Catalog",
      "primaryCtaHref": "/items",
      "secondaryCtaLabel": "Contact Support",
      "secondaryCtaHref": "/contact",
      "stats": [
        { "label": "Casino Games", "value": "10,000+" },
        { "label": "Sports Markets", "value": "40+" },
        { "label": "Welcome Bonus", "value": "+500%" },
        { "label": "Payout Speed", "value": "Instant" }
      ]
    }'::jsonb,
    true
  ),
  (
    'about',
    '{
      "headline": "Built for Speed, Transparency & Global Entertainment",
      "subheadline": "An all-in-one sportsbook and digital casino platform powered by a unified wallet and 24/7 support.",
      "story": "Inspired by 1win.in, our platform brings together pre-match and live sports betting, crash games, poker rooms, and thousands of certified slots under one roof. With support for instant regional payments like UPI, PhonePe, Paytm, cards, and major cryptocurrencies, players enjoy frictionless deposits and rapid withdrawals on any device.",
      "pillars": [
        { "title": "Unified Wallet", "description": "Switch effortlessly between Cricket, Football, Aviator, and Live Casino without transferring funds." },
        { "title": "Instant Payments", "description": "Seamless support for UPI, cards, e-wallets, and crypto with transparent transaction tracking." },
        { "title": "24/7 Live Support", "description": "Dedicated multilingual assistance and responsible gaming tools available around the clock." }
      ]
    }'::jsonb,
    true
  ),
  (
    'footer',
    '{
      "brandName": "1WIN",
      "tagline": "All-in-one Sportsbook, Live Casino & Instant Games platform.",
      "contactEmail": "support@1win-showcase.local",
      "copyright": "1WIN Showcase. Built with Next.js, Tailwind CSS & Supabase.",
      "links": [
        { "label": "Catalog", "href": "/items" },
        { "label": "About", "href": "/about" },
        { "label": "Contact", "href": "/contact" },
        { "label": "Admin", "href": "/admin" }
      ]
    }'::jsonb,
    true
  )
ON CONFLICT (key) DO NOTHING;
