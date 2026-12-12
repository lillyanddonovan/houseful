-- Feed auto-posting preferences
-- Run this after 20261211000000_houseful_daily_friction.sql.

alter table public.households
  add column if not exists feed_autopost text not null default 'instant',
  add column if not exists feed_autopost_hour integer not null default 18,
  add column if not exists feed_last_autopost_at timestamptz;

alter table public.households
  drop constraint if exists households_feed_autopost_check;
alter table public.households
  add constraint households_feed_autopost_check
  check (feed_autopost in ('instant', 'daily', 'off'));

alter table public.households
  drop constraint if exists households_feed_autopost_hour_check;
alter table public.households
  add constraint households_feed_autopost_hour_check
  check (feed_autopost_hour between 0 and 23);

-- Any member can mark the daily update as posted after the app writes it,
-- without loosening the admin-only update policy on households.
create or replace function public.mark_feed_autoposted()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_household uuid;
begin
  select household_id
    into v_household
    from public.household_members
   where user_id = auth.uid()
   limit 1;

  if v_household is null then
    return;
  end if;

  update public.households
     set feed_last_autopost_at = now()
   where id = v_household;
end;
$$;

revoke all on function public.mark_feed_autoposted() from public;
grant execute on function public.mark_feed_autoposted() to authenticated;

-- Starting fresh ------------------------------------------------------------
-- Clearing a household touches rows that ordinary members cannot delete, so it
-- runs through one owner-only, security-definer RPC. The login and the owner's
-- membership stay; every area, job, feed post and other member is removed, and
-- the setup/review fields go back to their first-run values.
create or replace function public.reset_household()
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_household uuid;
  v_role public.member_role;
begin
  select household_id, role
    into v_household, v_role
    from public.household_members
   where user_id = auth.uid()
   limit 1;

  if v_household is null then
    raise exception 'You must belong to a household';
  end if;

  if v_role is distinct from 'owner' then
    raise exception 'Only the household owner can reset the household';
  end if;

  delete from public.events where household_id = v_household;
  delete from public.feed_posts where household_id = v_household;
  delete from public.tasks where household_id = v_household;
  delete from public.rooms where household_id = v_household;
  delete from public.household_members
   where household_id = v_household
     and user_id is distinct from auth.uid();

  update public.households
     set task_create_policy = 'everyone',
         task_edit_policy = 'everyone',
         task_complete_policy = 'assignees',
         setup_completed_at = null,
         last_reviewed_at = null,
         show_kids_corner = true,
         feed_frequency = 'weekly',
         feed_last_summarised_at = null,
         feed_autopost = 'instant',
         feed_autopost_hour = 18,
         feed_last_autopost_at = null,
         plan_minutes = null,
         invite_code = upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6))
   where id = v_household;

  return v_household;
end;
$$;

revoke all on function public.reset_household() from public;
grant execute on function public.reset_household() to authenticated;
