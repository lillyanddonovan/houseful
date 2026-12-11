-- Houseful product analytics
-- Run this after 20261209000000_houseful_feed.sql in the Supabase SQL editor.
--
-- Events are deliberately tiny and household-scoped. They are written through
-- the signed-in Supabase client (no service-role key, no extra vendor), and a
-- missing events table never blocks a household action in the app.

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  household_id uuid references public.households (id) on delete cascade,
  member_id uuid references public.household_members (id) on delete set null,
  user_id uuid references auth.users (id) on delete set null default auth.uid(),
  name text not null check (char_length(name) between 1 and 80),
  properties jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists events_household_created_idx
  on public.events (household_id, created_at desc);
create index if not exists events_name_created_idx
  on public.events (name, created_at desc);
create index if not exists events_user_created_idx
  on public.events (user_id, created_at desc);

-- The event's member must be in the event's household. Household-less events
-- (for example onboarding_viewed before a house exists) are still allowed.
create or replace function public.validate_event_member()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  member_household uuid;
begin
  if new.member_id is null then
    return new;
  end if;

  select household_id into member_household
  from public.household_members
  where id = new.member_id;

  if member_household is null
     or member_household is distinct from new.household_id then
    raise exception 'Event member must belong to the event household';
  end if;

  return new;
end;
$$;

drop trigger if exists events_same_household_member on public.events;
create trigger events_same_household_member
  before insert or update on public.events
  for each row execute function public.validate_event_member();

alter table public.events enable row level security;

-- People can record events for themselves and for a household they belong to.
drop policy if exists "people can record their own events" on public.events;
create policy "people can record their own events"
  on public.events
  for insert
  to authenticated
  with check (
    (user_id is null or user_id = auth.uid())
    and (household_id is null or public.is_household_member(household_id))
  );

-- A household's events stay readable to its members. Handy for an in-app
-- activation/debug view later; there is no update or delete policy, so events
-- are append-only.
drop policy if exists "people can read household events" on public.events;
create policy "people can read household events"
  on public.events
  for select
  to authenticated
  using (
    user_id = auth.uid()
    or (household_id is not null and public.is_household_member(household_id))
  );

revoke all on function public.validate_event_member() from public;

-- Activation funnel ----------------------------------------------------------
-- Goal: +30% of households complete at least three jobs in their first 7 days.
--
-- Households created in the last 28 days, with how many jobs they finished in
-- their first 7 days. Deduplicate milestone events by household when a cohort
-- needs event-level detail.
--
-- with cohort as (
--   select id as household_id, created_at
--   from public.households
--   where created_at >= now() - interval '28 days'
-- ),
-- done as (
--   select
--     t.household_id,
--     count(*) as done_in_7d
--   from public.tasks t
--   join cohort c on c.household_id = t.household_id
--   where t.status = 'done'
--     and t.completed_at >= c.created_at
--     and t.completed_at < c.created_at + interval '7 days'
--   group by t.household_id
-- )
-- select
--   count(*) as households,
--   count(*) filter (where coalesce(d.done_in_7d, 0) >= 1) as activated_1_job,
--   count(*) filter (where coalesce(d.done_in_7d, 0) >= 3) as activated_3_jobs,
--   round(
--     100.0 * count(*) filter (where coalesce(d.done_in_7d, 0) >= 3) / count(*),
--     1
--   ) as activated_3_jobs_pct
-- from cohort c
-- left join done d using (household_id);
--
-- Funnel by step (one row per event name, distinct households):
--
-- select
--   name,
--   count(distinct household_id) as households,
--   min(created_at) as first_seen,
--   max(created_at) as last_seen
-- from public.events
-- where created_at >= now() - interval '28 days'
--   and household_id is not null
-- group by name
-- order by first_seen;
