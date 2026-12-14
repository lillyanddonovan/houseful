-- Household-defined fairness: agreed split, perceived check-in, optional toggle
-- Run this after 20261213000000_houseful_schedules_rewards_vacations.sql.

-- 1) Optional fairness/points layer -----------------------------------------
-- When off, the app hides fairness/points UI but keeps tasks, assignments,
-- recurrence and Kids' Corner working. Existing households default to on.
alter table public.households
  add column if not exists fairness_enabled boolean not null default true;

-- 2) Agreed contribution share (household-defined) --------------------------
-- A percentage of the household's total responsibility each adult/admin/owner
-- is expected to carry. null = not set. Children do not hold a share.
alter table public.household_members
  add column if not exists agreed_share_pct integer
    check (agreed_share_pct is null or agreed_share_pct between 0 and 100);

-- 3) Perceived split check-in -----------------------------------------------
-- Each adult submits how they feel the load is currently divided. Answers stay
-- private to the author until every active adult in the household has submitted
-- for the same period (one check-in per member per period).
create table if not exists public.fairness_checkins (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  member_id uuid not null references public.household_members (id) on delete cascade,
  period_key text not null check (char_length(period_key) between 1 and 20),
  -- { "<member_id>": <percent>, ... } for the adults in the household.
  perceived jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, member_id, period_key)
);

create index if not exists fairness_checkins_household_period_idx
  on public.fairness_checkins (household_id, period_key);

drop trigger if exists fairness_checkins_updated_at on public.fairness_checkins;
create trigger fairness_checkins_updated_at
  before update on public.fairness_checkins
  for each row execute function public.set_updated_at();

create or replace function public.validate_fairness_checkin()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_household uuid;
begin
  select household_id into v_household
  from public.household_members
  where id = new.member_id;

  if v_household is null or v_household <> new.household_id then
    raise exception 'A fairness check-in must belong to a member of the same household';
  end if;

  return new;
end;
$$;

drop trigger if exists fairness_checkins_same_household on public.fairness_checkins;
create trigger fairness_checkins_same_household
  before insert or update on public.fairness_checkins
  for each row execute function public.validate_fairness_checkin();

-- How many active adults/admins/owners are in a household (children excluded).
create or replace function public.household_adult_count(p_household_id uuid)
returns integer
language sql
security definer
stable
set search_path = public
as $$
  select count(*)::integer
  from public.household_members
  where household_id = p_household_id
    and role in ('owner', 'admin', 'adult');
$$;

-- True once every active adult has submitted for the period.
create or replace function public.fairness_period_revealed(
  p_household_id uuid,
  p_period_key text
)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select public.household_adult_count(p_household_id) > 0
     and (
       select count(distinct c.member_id)
       from public.fairness_checkins c
       join public.household_members m on m.id = c.member_id
       where c.household_id = p_household_id
         and c.period_key = p_period_key
         and m.role in ('owner', 'admin', 'adult')
     ) >= public.household_adult_count(p_household_id);
$$;

alter table public.fairness_checkins enable row level security;

-- A member can read their own check-in. They can read others' check-ins for a
-- period only after everyone has submitted (so answers are independent).
drop policy if exists "members can read revealed fairness checkins" on public.fairness_checkins;
create policy "members can read revealed fairness checkins"
  on public.fairness_checkins
  for select
  using (
    public.is_household_member(household_id)
    and (
      member_id in (
        select id from public.household_members
        where household_id = fairness_checkins.household_id
          and user_id = auth.uid()
      )
      or public.fairness_period_revealed(household_id, period_key)
    )
  );

drop policy if exists "members can submit their own fairness checkin" on public.fairness_checkins;
create policy "members can submit their own fairness checkin"
  on public.fairness_checkins
  for insert
  with check (
    public.is_household_member(household_id)
    and member_id in (
      select id from public.household_members
      where household_id = fairness_checkins.household_id
        and user_id = auth.uid()
        and role in ('owner', 'admin', 'adult')
    )
  );

drop policy if exists "members can update their own fairness checkin" on public.fairness_checkins;
create policy "members can update their own fairness checkin"
  on public.fairness_checkins
  for update
  using (
    member_id in (
      select id from public.household_members
      where household_id = fairness_checkins.household_id
        and user_id = auth.uid()
    )
  )
  with check (
    member_id in (
      select id from public.household_members
      where household_id = fairness_checkins.household_id
        and user_id = auth.uid()
    )
  );

drop policy if exists "members can delete their own fairness checkin" on public.fairness_checkins;
create policy "members can delete their own fairness checkin"
  on public.fairness_checkins
  for delete
  using (
    member_id in (
      select id from public.household_members
      where household_id = fairness_checkins.household_id
        and user_id = auth.uid()
    )
  );

-- 4) Reset keeps the new data scoped to the household -----------------------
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
  delete from public.fairness_checkins where household_id = v_household;
  delete from public.kid_rewards where household_id = v_household;
  delete from public.household_vacations where household_id = v_household;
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
         fairness_enabled = true,
         invite_code = upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6))
   where id = v_household;

  return v_household;
end;
$$;

revoke all on function public.reset_household() from public;
grant execute on function public.reset_household() to authenticated;
