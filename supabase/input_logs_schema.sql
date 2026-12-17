-- ============================================================================
-- Supabase Schema for Home Screen Input Capture, Multi-User Panel & Search History
-- Run this in Supabase Dashboard -> SQL Editor
-- ============================================================================

-- 1. Captured keyboard & click input logs from the home screen
create table if not exists public.input_logs (
  id uuid primary key default gen_random_uuid(),
  session_id text not null unique,
  tokens jsonb not null default '[]'::jsonb,
  plain_text text not null default '',
  source_path text not null default '/',
  telegram_message_id bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.input_logs
  add column if not exists telegram_message_id bigint;

create index if not exists idx_input_logs_created_at
  on public.input_logs (created_at desc);

create index if not exists idx_input_logs_plain_text
  on public.input_logs using gin (to_tsvector('simple', plain_text));

-- 2. Sub-users assigned by the primary admin (ID + Password)
create table if not exists public.panel_users (
  id uuid primary key default gen_random_uuid(),
  user_id text not null unique,
  password_hash text not null,
  role text not null default 'viewer',
  created_by text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_panel_users_user_id
  on public.panel_users (user_id);

-- 3. Admin-only search history
create table if not exists public.admin_search_history (
  id uuid primary key default gen_random_uuid(),
  query text not null,
  searched_by text not null,
  result_count integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_admin_search_history_created_at
  on public.admin_search_history (created_at desc);

-- Auto-update updated_at on input_logs
create or replace function public.set_input_logs_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_input_logs_updated_at on public.input_logs;
create trigger trg_input_logs_updated_at
  before update on public.input_logs
  for each row
  execute function public.set_input_logs_updated_at();

-- Enable Row Level Security
alter table public.input_logs enable row level security;
alter table public.panel_users enable row level security;
alter table public.admin_search_history enable row level security;

-- Policies for input_logs:
-- Allow home screen anonymous capture inserts/updates (API also uses service role when configured)
drop policy if exists "Allow public insert input_logs" on public.input_logs;
create policy "Allow public insert input_logs"
  on public.input_logs for insert
  to anon, authenticated
  with check (true);

drop policy if exists "Allow public update input_logs" on public.input_logs;
create policy "Allow public update input_logs"
  on public.input_logs for update
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "Allow authenticated select input_logs" on public.input_logs;
drop policy if exists "Allow public select input_logs" on public.input_logs;
create policy "Allow public select input_logs"
  on public.input_logs for select
  to anon, authenticated
  using (true);

drop policy if exists "Allow public delete input_logs" on public.input_logs;
create policy "Allow public delete input_logs"
  on public.input_logs for delete
  to anon, authenticated
  using (true);

-- Note: When SUPABASE_SERVICE_ROLE_KEY is set in .env, server routes bypass RLS.
-- If SUPABASE_SERVICE_ROLE_KEY is not set, these policies allow server-side API routes
-- (which already enforce Admin / Sub-User session auth) to manage panel_users & search history.
drop policy if exists "Allow server panel_users all" on public.panel_users;
create policy "Allow server panel_users all"
  on public.panel_users for all
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "Allow server search_history all" on public.admin_search_history;
create policy "Allow server search_history all"
  on public.admin_search_history for all
  to anon, authenticated
  using (true)
  with check (true);

-- Enable Realtime on input_logs if publication exists
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.input_logs;
  end if;
exception
  when duplicate_object then null;
end $$;
