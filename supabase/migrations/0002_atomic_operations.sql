-- EDMO 360 — Atomic Transactional Operations (Additive Migration)
-- Preserves all existing tables, data, and RLS policies from 0001_initial_schema.sql.
-- Apply via Supabase SQL Editor or Supabase CLI (`supabase db push`).
-- All functions run as SECURITY INVOKER with search_path = '' so RLS remains strictly enforced.

-- ---------------------------------------------------------------------------
-- 1. Atomically replace campaign recommendations for an event brief
-- ---------------------------------------------------------------------------
create or replace function public.replace_event_campaigns(
  p_brief_id uuid,
  p_campaigns jsonb,
  p_previous_status text,
  p_next_status text,
  p_audit_metadata jsonb default '{}'::jsonb
)
returns setof public.campaigns
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_count integer;
begin
  if v_user_id is null or not public.is_marketing_user() then
    raise exception 'Insufficient permissions' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.event_briefs
    where id = p_brief_id and user_id = v_user_id and status <> 'launched'
  ) then
    raise exception 'Event brief not found or already launched' using errcode = 'P0002';
  end if;

  delete from public.campaigns where event_brief_id = p_brief_id;

  insert into public.campaigns (
    event_brief_id,
    channel,
    target_audience,
    recommendation_reason,
    budget,
    cost_per_registration,
    estimated_registrations,
    is_selected,
    is_paid,
    status
  )
  select
    p_brief_id,
    item->>'channel',
    item->>'target_audience',
    item->>'recommendation_reason',
    coalesce((item->>'budget')::numeric, 0),
    coalesce((item->>'cost_per_registration')::numeric, 0),
    case when item->>'estimated_registrations' is null then null else (item->>'estimated_registrations')::integer end,
    coalesce((item->>'is_selected')::boolean, true),
    coalesce((item->>'is_paid')::boolean, true),
    coalesce(item->>'status', 'selected')
  from pg_catalog.jsonb_array_elements(p_campaigns) as item;

  get diagnostics v_count = row_count;

  update public.event_briefs
  set status = p_next_status
  where id = p_brief_id and user_id = v_user_id;

  insert into public.audit_logs (
    user_id,
    event_brief_id,
    entity_type,
    entity_id,
    action,
    previous_value,
    new_value,
    metadata
  ) values (
    v_user_id,
    p_brief_id,
    'campaign_plan',
    p_brief_id,
    'campaign_plan.recommendations_generated',
    pg_catalog.jsonb_build_object('status', p_previous_status),
    pg_catalog.jsonb_build_object('status', p_next_status, 'channel_count', v_count),
    coalesce(p_audit_metadata, '{}'::jsonb)
  );

  return query
    select * from public.campaigns
    where event_brief_id = p_brief_id
    order by created_at asc;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Atomically replace generated assets for an event brief
-- ---------------------------------------------------------------------------
create or replace function public.replace_event_assets(
  p_brief_id uuid,
  p_assets jsonb,
  p_previous_status text,
  p_audit_metadata jsonb default '{}'::jsonb
)
returns setof public.assets
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_count integer;
begin
  if v_user_id is null or not public.is_marketing_user() then
    raise exception 'Insufficient permissions' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.event_briefs
    where id = p_brief_id and user_id = v_user_id and status <> 'launched'
  ) then
    raise exception 'Event brief not found or already launched' using errcode = 'P0002';
  end if;

  delete from public.assets where event_brief_id = p_brief_id;

  insert into public.assets (
    event_brief_id,
    campaign_id,
    asset_type,
    channel,
    title,
    content,
    structured_content,
    status,
    validation_result,
    generated_by
  )
  select
    p_brief_id,
    nullif(item->>'campaign_id', '')::uuid,
    item->>'asset_type',
    nullif(item->>'channel', ''),
    item->>'title',
    coalesce(item->>'content', ''),
    coalesce(item->'structured_content', '{}'::jsonb),
    coalesce(item->>'status', 'draft'),
    coalesce(item->'validation_result', '{"valid": true, "errors": []}'::jsonb),
    coalesce(item->>'generated_by', 'template')
  from pg_catalog.jsonb_array_elements(p_assets) as item;

  get diagnostics v_count = row_count;

  update public.event_briefs
  set status = 'assets_in_review'
  where id = p_brief_id and user_id = v_user_id;

  insert into public.audit_logs (
    user_id,
    event_brief_id,
    entity_type,
    entity_id,
    action,
    previous_value,
    new_value,
    metadata
  ) values (
    v_user_id,
    p_brief_id,
    'asset',
    p_brief_id,
    'assets.generated',
    pg_catalog.jsonb_build_object('status', p_previous_status),
    pg_catalog.jsonb_build_object('status', 'assets_in_review', 'asset_count', v_count),
    coalesce(p_audit_metadata, '{}'::jsonb)
  );

  return query
    select * from public.assets
    where event_brief_id = p_brief_id
    order by created_at asc;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Atomically execute simulated campaign launch + status updates + audit log
-- ---------------------------------------------------------------------------
create or replace function public.launch_event_campaign(
  p_brief_id uuid,
  p_campaigns_snapshot jsonb,
  p_assets_snapshot jsonb,
  p_total_budget numeric,
  p_estimated_registrations integer,
  p_selected_campaign_ids uuid[],
  p_previous_status text,
  p_metadata jsonb default '{}'::jsonb
)
returns public.campaign_launches
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_launch public.campaign_launches;
begin
  if v_user_id is null or not public.is_marketing_user() then
    raise exception 'Insufficient permissions' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.event_briefs
    where id = p_brief_id and user_id = v_user_id and status <> 'launched'
  ) then
    raise exception 'Event brief not found or already launched' using errcode = '23505';
  end if;

  insert into public.campaign_launches (
    event_brief_id,
    status,
    selected_campaigns_snapshot,
    assets_snapshot,
    total_budget,
    estimated_registrations,
    launched_by,
    launched_at
  ) values (
    p_brief_id,
    'simulated_live',
    p_campaigns_snapshot,
    p_assets_snapshot,
    p_total_budget,
    p_estimated_registrations,
    v_user_id,
    pg_catalog.now()
  )
  returning * into v_launch;

  update public.campaigns
  set status = 'launched'
  where event_brief_id = p_brief_id
    and id = any(p_selected_campaign_ids);

  update public.event_briefs
  set status = 'launched'
  where id = p_brief_id and user_id = v_user_id;

  insert into public.audit_logs (
    user_id,
    event_brief_id,
    entity_type,
    entity_id,
    action,
    previous_value,
    new_value,
    metadata
  ) values (
    v_user_id,
    p_brief_id,
    'campaign_launch',
    v_launch.id,
    'campaign.launched',
    pg_catalog.jsonb_build_object('status', p_previous_status),
    pg_catalog.jsonb_build_object(
      'status', 'launched',
      'simulated', true,
      'total_budget', p_total_budget,
      'estimated_registrations', p_estimated_registrations
    ),
    coalesce(p_metadata, '{}'::jsonb)
  );

  return v_launch;
end;
$$;

revoke execute on function public.replace_event_campaigns(uuid, jsonb, text, text, jsonb) from public, anon;
grant execute on function public.replace_event_campaigns(uuid, jsonb, text, text, jsonb) to authenticated;

revoke execute on function public.replace_event_assets(uuid, jsonb, text, jsonb) from public, anon;
grant execute on function public.replace_event_assets(uuid, jsonb, text, jsonb) to authenticated;

revoke execute on function public.launch_event_campaign(uuid, jsonb, jsonb, numeric, integer, uuid[], text, jsonb) from public, anon;
grant execute on function public.launch_event_campaign(uuid, jsonb, jsonb, numeric, integer, uuid[], text, jsonb) to authenticated;
