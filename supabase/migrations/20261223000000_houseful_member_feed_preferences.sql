-- Per-member feed sharing preferences.
-- Each household member chooses whether finished tasks post individually, a
-- summary of their tasks posts a chosen number of times per day/week, or they
-- only share manually from the feed.

alter table public.household_members
  add column if not exists feed_share_mode text not null default 'items',
  add column if not exists feed_summary_count integer not null default 1,
  add column if not exists feed_summary_period text not null default 'week',
  add column if not exists feed_last_summary_at timestamptz;

alter table public.household_members
  drop constraint if exists household_members_feed_share_mode_check;
alter table public.household_members
  add constraint household_members_feed_share_mode_check
  check (feed_share_mode in ('items', 'summary', 'off'));

alter table public.household_members
  drop constraint if exists household_members_feed_summary_count_check;
alter table public.household_members
  add constraint household_members_feed_summary_count_check
  check (feed_summary_count between 1 and 24);

alter table public.household_members
  drop constraint if exists household_members_feed_summary_period_check;
alter table public.household_members
  add constraint household_members_feed_summary_period_check
  check (feed_summary_period in ('day', 'week'));

-- Members can only edit their own sharing preferences, even though the
-- household_members update policy is admin-only.
create or replace function public.update_my_feed_preferences(
  p_share_mode text,
  p_summary_count integer default 1,
  p_summary_period text default 'week'
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'You must be signed in';
  end if;

  if p_share_mode not in ('items', 'summary', 'off') then
    raise exception 'Choose a valid feed sharing option';
  end if;

  if p_summary_count is null or p_summary_count < 1 or p_summary_count > 24 then
    raise exception 'Summary frequency must be between 1 and 24';
  end if;

  if p_summary_period not in ('day', 'week') then
    raise exception 'Summary period must be day or week';
  end if;

  update public.household_members
     set feed_share_mode = p_share_mode,
         feed_summary_count = p_summary_count,
         feed_summary_period = p_summary_period
   where user_id = auth.uid();

  if not found then
    raise exception 'No household membership found';
  end if;
end;
$$;

revoke all on function public.update_my_feed_preferences(text, integer, text) from public;
grant execute on function public.update_my_feed_preferences(text, integer, text) to authenticated;

-- Any household member viewing the feed can mark a member's summary as posted
-- so summaries are not duplicated across devices.
create or replace function public.mark_feed_member_summary(p_member_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_household uuid;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in';
  end if;

  select household_id
    into v_household
    from public.household_members
   where id = p_member_id;

  if v_household is null or not public.is_household_member(v_household) then
    raise exception 'That member is not in this household';
  end if;

  update public.household_members
     set feed_last_summary_at = now()
   where id = p_member_id;
end;
$$;

revoke all on function public.mark_feed_member_summary(uuid) from public;
grant execute on function public.mark_feed_member_summary(uuid) to authenticated;
