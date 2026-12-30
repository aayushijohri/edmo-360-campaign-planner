-- EDMO 360 — Campaign Planner Database Schema
-- Target: Supabase PostgreSQL
-- Apply via Supabase SQL Editor or Supabase CLI (`supabase db push`)

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- 1. USERS (profile & trusted role linked to auth.users)
-- ---------------------------------------------------------------------------
create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  name text not null,
  role text not null check (role in ('marketing_user', 'admissions_advisor')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 2. EVENT BRIEFS
-- ---------------------------------------------------------------------------
create table if not exists public.event_briefs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete restrict,
  institution_name text not null default 'Connected University',
  event_type text not null,
  program text not null,
  title text not null,
  event_date date not null,
  event_time text not null,
  audience text not null,
  registration_goal integer not null check (registration_goal > 0),
  paid_budget numeric(12, 2) not null check (paid_budget >= 0),
  status text not null default 'draft' check (
    status in (
      'draft',
      'recommendations_ready',
      'plan_approved',
      'assets_in_review',
      'ready_to_launch',
      'launched'
    )
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_event_briefs_user_id on public.event_briefs(user_id);
create index if not exists idx_event_briefs_status on public.event_briefs(status);
create index if not exists idx_event_briefs_created_at on public.event_briefs(created_at desc);

-- ---------------------------------------------------------------------------
-- 3. CAMPAIGNS (4-6 recommendations per event brief)
-- ---------------------------------------------------------------------------
create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  event_brief_id uuid not null references public.event_briefs(id) on delete cascade,
  channel text not null check (
    channel in (
      'meta_ads',
      'linkedin_ads',
      'google_search',
      'retargeting',
      'email_marketing',
      'organic_marketing'
    )
  ),
  target_audience text not null,
  recommendation_reason text not null,
  budget numeric(12, 2) not null default 0 check (budget >= 0),
  cost_per_registration numeric(10, 2) not null default 0 check (cost_per_registration >= 0),
  estimated_registrations integer,
  is_selected boolean not null default true,
  is_paid boolean not null default true,
  status text not null default 'proposed' check (
    status in ('proposed', 'selected', 'approved', 'launched')
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_brief_id, channel)
);

create index if not exists idx_campaigns_event_brief_id on public.campaigns(event_brief_id);

-- ---------------------------------------------------------------------------
-- 4. ASSETS (channel ads, landing page, registration form)
-- ---------------------------------------------------------------------------
create table if not exists public.assets (
  id uuid primary key default gen_random_uuid(),
  event_brief_id uuid not null references public.event_briefs(id) on delete cascade,
  campaign_id uuid references public.campaigns(id) on delete set null,
  asset_type text not null check (
    asset_type in ('advertisement', 'landing_page', 'registration_form')
  ),
  channel text check (
    channel is null or channel in (
      'meta_ads',
      'linkedin_ads',
      'google_search',
      'retargeting',
      'email_marketing',
      'organic_marketing'
    )
  ),
  title text not null,
  content text not null default '',
  structured_content jsonb not null default '{}'::jsonb,
  status text not null default 'draft' check (
    status in ('draft', 'needs_revision', 'approved')
  ),
  validation_result jsonb not null default '{"valid": true, "errors": []}'::jsonb,
  generated_by text not null default 'template' check (
    generated_by in ('template', 'gemini', 'manual')
  ),
  approved_by uuid references public.users(id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_assets_event_brief_id on public.assets(event_brief_id);
create index if not exists idx_assets_campaign_id on public.assets(campaign_id);
create index if not exists idx_assets_status on public.assets(status);

-- ---------------------------------------------------------------------------
-- 5. CAMPAIGN LAUNCHES (simulated launch snapshots)
-- ---------------------------------------------------------------------------
create table if not exists public.campaign_launches (
  id uuid primary key default gen_random_uuid(),
  event_brief_id uuid not null references public.event_briefs(id) on delete restrict,
  status text not null default 'simulated_live' check (
    status in ('simulated_live', 'failed')
  ),
  selected_campaigns_snapshot jsonb not null default '[]'::jsonb,
  assets_snapshot jsonb not null default '[]'::jsonb,
  total_budget numeric(12, 2) not null default 0 check (total_budget >= 0),
  estimated_registrations integer not null default 0 check (estimated_registrations >= 0),
  launched_by uuid not null references public.users(id) on delete restrict,
  launched_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create unique index if not exists idx_campaign_launches_unique_brief
  on public.campaign_launches(event_brief_id)
  where status = 'simulated_live';

-- ---------------------------------------------------------------------------
-- 6. AUDIT LOGS (append-only)
-- ---------------------------------------------------------------------------
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete restrict,
  event_brief_id uuid references public.event_briefs(id) on delete set null,
  entity_type text not null check (
    entity_type in ('event_brief', 'campaign', 'campaign_plan', 'asset', 'campaign_launch')
  ),
  entity_id uuid,
  action text not null,
  previous_value jsonb,
  new_value jsonb,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_created_at on public.audit_logs(created_at desc);
create index if not exists idx_audit_logs_event_brief_id on public.audit_logs(event_brief_id);
create index if not exists idx_audit_logs_user_id on public.audit_logs(user_id);
create index if not exists idx_audit_logs_action on public.audit_logs(action);

-- ---------------------------------------------------------------------------
-- Updated_at triggers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = pg_catalog.now();
  return new;
end;
$$;

drop trigger if exists trg_users_updated_at on public.users;
create trigger trg_users_updated_at before update on public.users
  for each row execute function public.set_updated_at();

drop trigger if exists trg_event_briefs_updated_at on public.event_briefs;
create trigger trg_event_briefs_updated_at before update on public.event_briefs
  for each row execute function public.set_updated_at();

drop trigger if exists trg_campaigns_updated_at on public.campaigns;
create trigger trg_campaigns_updated_at before update on public.campaigns
  for each row execute function public.set_updated_at();

drop trigger if exists trg_assets_updated_at on public.assets;
create trigger trg_assets_updated_at before update on public.assets
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Helper: check trusted role of authenticated user
-- ---------------------------------------------------------------------------
create or replace function public.is_marketing_user()
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.users
    where id = auth.uid() and role = 'marketing_user'
  );
$$;

revoke execute on function public.is_marketing_user() from public, anon;
grant execute on function public.is_marketing_user() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Row Level Security (RLS)
-- ---------------------------------------------------------------------------
alter table public.users enable row level security;
alter table public.event_briefs enable row level security;
alter table public.campaigns enable row level security;
alter table public.assets enable row level security;
alter table public.campaign_launches enable row level security;
alter table public.audit_logs enable row level security;

-- Users: authenticated users can read only their own profile
drop policy if exists "Users can view own profile" on public.users;
create policy "Users can view own profile"
  on public.users for select
  to authenticated
  using (id = auth.uid());

-- Event Briefs: marketing_user only, scoped to own records
drop policy if exists "Marketing users manage own event briefs" on public.event_briefs;
create policy "Marketing users manage own event briefs"
  on public.event_briefs for all
  to authenticated
  using (public.is_marketing_user() and user_id = auth.uid())
  with check (public.is_marketing_user() and user_id = auth.uid());

-- Campaigns: marketing_user only, scoped to briefs they own
drop policy if exists "Marketing users manage campaigns for own briefs" on public.campaigns;
create policy "Marketing users manage campaigns for own briefs"
  on public.campaigns for all
  to authenticated
  using (
    public.is_marketing_user()
    and exists (
      select 1 from public.event_briefs b
      where b.id = campaigns.event_brief_id and b.user_id = auth.uid()
    )
  )
  with check (
    public.is_marketing_user()
    and exists (
      select 1 from public.event_briefs b
      where b.id = campaigns.event_brief_id and b.user_id = auth.uid()
    )
  );

-- Assets: marketing_user only, scoped to briefs they own
drop policy if exists "Marketing users manage assets for own briefs" on public.assets;
create policy "Marketing users manage assets for own briefs"
  on public.assets for all
  to authenticated
  using (
    public.is_marketing_user()
    and exists (
      select 1 from public.event_briefs b
      where b.id = assets.event_brief_id and b.user_id = auth.uid()
    )
  )
  with check (
    public.is_marketing_user()
    and exists (
      select 1 from public.event_briefs b
      where b.id = assets.event_brief_id and b.user_id = auth.uid()
    )
  );

-- Campaign Launches: marketing_user only, scoped to briefs they own
drop policy if exists "Marketing users view/create launches for own briefs" on public.campaign_launches;
create policy "Marketing users view/create launches for own briefs"
  on public.campaign_launches for select
  to authenticated
  using (
    public.is_marketing_user()
    and exists (
      select 1 from public.event_briefs b
      where b.id = campaign_launches.event_brief_id and b.user_id = auth.uid()
    )
  );

drop policy if exists "Marketing users insert launches for own briefs" on public.campaign_launches;
create policy "Marketing users insert launches for own briefs"
  on public.campaign_launches for insert
  to authenticated
  with check (
    public.is_marketing_user()
    and launched_by = auth.uid()
    and exists (
      select 1 from public.event_briefs b
      where b.id = campaign_launches.event_brief_id and b.user_id = auth.uid()
    )
  );

-- Audit Logs: append-only for marketing_user; no update/delete/truncate allowed
drop policy if exists "Marketing users can read own audit logs" on public.audit_logs;
create policy "Marketing users can read own audit logs"
  on public.audit_logs for select
  to authenticated
  using (public.is_marketing_user() and user_id = auth.uid());

drop policy if exists "Marketing users can append own audit logs" on public.audit_logs;
create policy "Marketing users can append own audit logs"
  on public.audit_logs for insert
  to authenticated
  with check (public.is_marketing_user() and user_id = auth.uid());

revoke update, delete, truncate on public.audit_logs from anon, authenticated;
