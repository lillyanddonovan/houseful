-- Houseful daily-rhythm preferences
-- Run this after 20261210000000_houseful_events.sql in the Supabase SQL editor.
--
-- The daily time budget used to live in localStorage, which meant the same
-- household saw different plans on a phone and a laptop. It now lives on the
-- household so every device reads the same number, and a member can change it
-- through one small RPC.

alter table public.households
  add column if not exists plan_minutes integer;

alter table public.households
  drop constraint if exists households_plan_minutes_check;
alter table public.households
  add constraint households_plan_minutes_check
  check (plan_minutes is null or plan_minutes in (15, 30, 45, 60));

-- null means "plan the whole day"; a number caps each day at that many minutes.
-- The RPC is security definer so any household member can change the shared
-- budget without loosening the admin-only update policy on households.
create or replace function public.set_plan_minutes(p_minutes integer)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_household uuid;
begin
  if p_minutes is not null and p_minutes not in (15, 30, 45, 60) then
    raise exception 'Choose a supported daily time budget';
  end if;

  select household_id into v_household
  from public.household_members
  where user_id = auth.uid();

  if v_household is null then
    raise exception 'You must belong to a household';
  end if;

  update public.households
  set plan_minutes = p_minutes
  where id = v_household;

  return p_minutes;
end;
$$;

revoke all on function public.set_plan_minutes(integer) from public;
grant execute on function public.set_plan_minutes(integer) to authenticated;
