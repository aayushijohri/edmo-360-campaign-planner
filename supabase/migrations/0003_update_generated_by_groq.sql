-- EDMO 360 — Update public.assets.generated_by CHECK constraint for Groq
-- Additive migration: does not modify 0001_initial_schema.sql or 0002_atomic_operations.sql.
-- Preserves all existing tables, rows, indexes, and RLS policies.
-- Apply via Supabase SQL Editor or Supabase CLI (`supabase db push`).

begin;

do $$
declare
  v_constraint_name text;
begin
  -- Find any existing CHECK constraint on public.assets that restricts generated_by
  for v_constraint_name in
    select c.conname
    from pg_catalog.pg_constraint c
    join pg_catalog.pg_class t on t.oid = c.conrelid
    join pg_catalog.pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public'
      and t.relname = 'assets'
      and c.contype = 'c'
      and pg_catalog.pg_get_constraintdef(c.oid) ilike '%generated_by%'
  loop
    execute pg_catalog.format(
      'alter table public.assets drop constraint if exists %I',
      v_constraint_name
    );
  end loop;
end;
$$;

alter table public.assets
  add constraint assets_generated_by_check
  check (generated_by in ('template', 'groq', 'manual'));

commit;
