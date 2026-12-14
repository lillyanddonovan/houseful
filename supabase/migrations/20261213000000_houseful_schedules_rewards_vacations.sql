-- Fixed-day schedules, kid prizes and household time away
-- Run this after 20261212000000_houseful_feed_autopost.sql.

-- Fixed-day rhythms ---------------------------------------------------------
-- A job can repeat on a named weekday or day of the month instead of counting
-- a cycle from its last completion. Both are optional so older rows keep their
-- "every N days/weeks/months" behaviour.

alter table public.tasks
  add column if not exists frequency_weekday integer
    check (frequency_weekday is null or frequency_weekday between 0 and 6),
  add column if not exists frequency_monthday integer
    check (frequency_monthday is null or frequency_monthday between 1 and 31);

-- A rhythm names one kind of day. The weekday wins if both are somehow set.
alter table public.tasks
  drop constraint if exists tasks_one_set_day;
alter table public.tasks
  add constraint tasks_one_set_day
  check (frequency_weekday is null or frequency_monthday is null);

create index if not exists tasks_set_day_idx
  on public.tasks (household_id, frequency_weekday)
  where frequency_weekday is not null;

-- The next day that matches a fixed rhythm, strictly after p_from. Weekday is
-- 0=Sunday..6=Saturday; monthday is clamped to the end of shorter months.
create or replace function public.next_scheduled_date(
  p_from date,
  p_weekday integer,
  p_monthday integer
)
returns date
language plpgsql
immutable
as $$
declare
  v_date date;
  v_next_month date;
  v_last_day integer;
begin
  if p_monthday is not null then
    v_date := date_trunc('month', p_from)::date
      + (least(
           p_monthday,
           extract(day from (date_trunc('month', p_from) + interval '1 month - 1 day'))::integer
         ) - 1);

    if v_date > p_from then
      return v_date;
    end if;

    v_next_month := (date_trunc('month', p_from) + interval '1 month')::date;
    v_last_day := extract(day from (v_next_month + interval '1 month - 1 day'))::integer;
    return v_next_month + (least(p_monthday, v_last_day) - 1);
  end if;

  if p_weekday is not null then
    v_date := p_from + ((p_weekday - extract(dow from p_from)::integer + 7) % 7);
    if v_date <= p_from then
      v_date := v_date + 7;
    end if;
    return v_date;
  end if;

  return null;
end;
$$;

-- Editing rules -------------------------------------------------------------
-- Re-declare the guard so set days are part of a task's detail (someone who may
-- only tick it off cannot move them) while an admin may still reschedule a job
-- around time away.
create or replace function public.guard_task_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.household_id is distinct from old.household_id then
    raise exception 'Tasks cannot move between households';
  end if;

  if new.created_by is distinct from old.created_by then
    raise exception 'Task ownership cannot be changed';
  end if;

  if new.completed_by is not null
     and new.completed_by is distinct from old.completed_by
     and not public.can_credit_completion(old.household_id, new.completed_by) then
    raise exception 'Points can only go to the person completing or a child in the household';
  end if;

  if public.can_edit_task(old.id) then
    return new;
  end if;

  -- Admins may move a job to another day when the household is away, without
  -- gaining the right to rewrite it.
  if public.is_household_admin(old.household_id)
     and new.title is not distinct from old.title
     and new.notes is not distinct from old.notes
     and new.category is not distinct from old.category
     and new.status is not distinct from old.status
     and new.priority is not distinct from old.priority
     and new.points is not distinct from old.points
     and new.room_id is not distinct from old.room_id
     and new.duration_minutes is not distinct from old.duration_minutes
     and new.frequency_interval is not distinct from old.frequency_interval
     and new.frequency_unit is not distinct from old.frequency_unit
     and new.frequency_weekday is not distinct from old.frequency_weekday
     and new.frequency_monthday is not distinct from old.frequency_monthday
     and new.completed_by is not distinct from old.completed_by
     and new.completed_at is not distinct from old.completed_at
     and new.last_completed_at is not distinct from old.last_completed_at then
    return new;
  end if;

  if public.can_complete_task(old.id)
     and new.status = 'done'
     and new.title is not distinct from old.title
     and new.notes is not distinct from old.notes
     and new.category is not distinct from old.category
     and new.priority is not distinct from old.priority
     and new.points is not distinct from old.points
     and new.due_date is not distinct from old.due_date
     and new.room_id is not distinct from old.room_id
     and new.duration_minutes is not distinct from old.duration_minutes
     and new.frequency_interval is not distinct from old.frequency_interval
     and new.frequency_unit is not distinct from old.frequency_unit
     and new.frequency_weekday is not distinct from old.frequency_weekday
     and new.frequency_monthday is not distinct from old.frequency_monthday then
    return new;
  end if;

  raise exception 'You do not have permission to edit this task';
end;
$$;

-- Admins may update a task through RLS so time away can move it, but the guard
-- above limits them to the due date.
drop policy if exists "admins can reschedule tasks" on public.tasks;
create policy "admins can reschedule tasks"
  on public.tasks
  for update
  using (public.is_household_admin(household_id))
  with check (public.is_household_admin(household_id));

-- Next occurrence -----------------------------------------------------------
-- Completing a repeating task leaves the finished card in history and deals
-- the next occurrence into the house. Fixed days look forward to the named day;
-- everything else adds its cycle to today, so an overdue job never spawns
-- another overdue job.
create or replace function public.spawn_next_task()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_due date;
  v_next uuid;
begin
  if new.status <> 'done' or old.status = 'done' then
    return new;
  end if;

  if new.frequency_weekday is null
     and new.frequency_monthday is null
     and (new.frequency_interval is null or new.frequency_unit is null) then
    return new;
  end if;

  if new.frequency_weekday is not null or new.frequency_monthday is not null then
    v_due := public.next_scheduled_date(
      current_date,
      new.frequency_weekday,
      new.frequency_monthday
    );
  else
    v_due := public.add_frequency(
      current_date,
      new.frequency_interval,
      new.frequency_unit
    );
  end if;

  -- Guard against a double completion creating two copies of the same card.
  if exists (
    select 1
    from public.tasks t
    where t.household_id = new.household_id
      and t.title = new.title
      and t.room_id is not distinct from new.room_id
      and t.status <> 'done'
      and t.due_date = v_due
  ) then
    return new;
  end if;

  insert into public.tasks (
    household_id,
    room_id,
    title,
    notes,
    category,
    status,
    priority,
    points,
    due_date,
    created_by,
    duration_minutes,
    frequency_interval,
    frequency_unit,
    frequency_weekday,
    frequency_monthday,
    last_completed_at
  )
  values (
    new.household_id,
    new.room_id,
    new.title,
    new.notes,
    new.category,
    'todo',
    new.priority,
    new.points,
    v_due,
    new.created_by,
    new.duration_minutes,
    new.frequency_interval,
    new.frequency_unit,
    new.frequency_weekday,
    new.frequency_monthday,
    coalesce(new.completed_at, now())
  )
  returning id into v_next;

  insert into public.task_assignees (task_id, member_id)
  select v_next, member_id
  from public.task_assignees
  where task_id = new.id
  on conflict do nothing;

  return new;
end;
$$;

drop trigger if exists tasks_spawn_next on public.tasks;
create trigger tasks_spawn_next
  after update of status on public.tasks
  for each row execute function public.spawn_next_task();

-- Kid prizes ----------------------------------------------------------------
-- A prize belongs to one child. Stars are never transferred from the task log:
-- the balance is the child's all-time points minus the stars of claimed prizes.

create table if not exists public.kid_rewards (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  member_id uuid not null references public.household_members (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 80),
  emoji text not null default '🎁' check (char_length(emoji) <= 12),
  stars integer not null check (stars between 1 and 10000),
  claimed_at timestamptz,
  claimed_by uuid references public.household_members (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists kid_rewards_household_idx
  on public.kid_rewards (household_id);
create index if not exists kid_rewards_member_idx
  on public.kid_rewards (member_id);

create or replace function public.validate_kid_reward()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_member_household uuid;
  v_claimed_household uuid;
begin
  select household_id into v_member_household
  from public.household_members
  where id = new.member_id;

  if v_member_household is null or v_member_household <> new.household_id then
    raise exception 'A prize must belong to a child in the same household';
  end if;

  if new.claimed_by is not null then
    select household_id into v_claimed_household
    from public.household_members
    where id = new.claimed_by;

    if v_claimed_household is null or v_claimed_household <> new.household_id then
      raise exception 'A prize must be claimed by someone in the same household';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists kid_rewards_same_household on public.kid_rewards;
create trigger kid_rewards_same_household
  before insert or update on public.kid_rewards
  for each row execute function public.validate_kid_reward();

alter table public.kid_rewards enable row level security;

drop policy if exists "members can read prizes" on public.kid_rewards;
create policy "members can read prizes"
  on public.kid_rewards
  for select
  using (public.is_household_member(household_id));

drop policy if exists "adults can add prizes" on public.kid_rewards;
create policy "adults can add prizes"
  on public.kid_rewards
  for insert
  with check (
    public.is_household_member(household_id)
    and public.current_member_role(household_id) in ('owner', 'admin', 'adult')
    and created_by = auth.uid()
  );

drop policy if exists "adults can update prizes" on public.kid_rewards;
create policy "adults can update prizes"
  on public.kid_rewards
  for update
  using (
    public.is_household_member(household_id)
    and public.current_member_role(household_id) in ('owner', 'admin', 'adult')
  )
  with check (
    public.is_household_member(household_id)
    and public.current_member_role(household_id) in ('owner', 'admin', 'adult')
  );

drop policy if exists "adults can remove prizes" on public.kid_rewards;
create policy "adults can remove prizes"
  on public.kid_rewards
  for delete
  using (
    public.is_household_member(household_id)
    and public.current_member_role(household_id) in ('owner', 'admin', 'adult')
  );

-- Time away -----------------------------------------------------------------
-- A row with no member covers the whole household. Members can read it so the
-- app can show the banner; only admins can add, change or remove it.

create table if not exists public.household_vacations (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  member_id uuid references public.household_members (id) on delete cascade,
  starts_on date not null,
  ends_on date not null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint household_vacations_dates check (ends_on >= starts_on)
);

create index if not exists household_vacations_household_idx
  on public.household_vacations (household_id, starts_on);
create index if not exists household_vacations_member_idx
  on public.household_vacations (member_id);

create or replace function public.validate_household_vacation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_member_household uuid;
begin
  if new.member_id is null then
    return new;
  end if;

  select household_id into v_member_household
  from public.household_members
  where id = new.member_id;

  if v_member_household is null or v_member_household <> new.household_id then
    raise exception 'Time away must point at someone in the same household';
  end if;

  return new;
end;
$$;

drop trigger if exists household_vacations_same_household on public.household_vacations;
create trigger household_vacations_same_household
  before insert or update on public.household_vacations
  for each row execute function public.validate_household_vacation();

alter table public.household_vacations enable row level security;

drop policy if exists "members can read time away" on public.household_vacations;
create policy "members can read time away"
  on public.household_vacations
  for select
  using (public.is_household_member(household_id));

drop policy if exists "admins can add time away" on public.household_vacations;
create policy "admins can add time away"
  on public.household_vacations
  for insert
  with check (
    public.is_household_admin(household_id)
    and created_by = auth.uid()
  );

drop policy if exists "admins can update time away" on public.household_vacations;
create policy "admins can update time away"
  on public.household_vacations
  for update
  using (public.is_household_admin(household_id))
  with check (public.is_household_admin(household_id));

drop policy if exists "admins can remove time away" on public.household_vacations;
create policy "admins can remove time away"
  on public.household_vacations
  for delete
  using (public.is_household_admin(household_id));

-- Starting fresh ------------------------------------------------------------
-- Keep the reset complete: prizes and time away belong to the household and
-- must not survive a fresh start.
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
         invite_code = upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6))
   where id = v_household;

  return v_household;
end;
$$;

revoke all on function public.reset_household() from public;
grant execute on function public.reset_household() to authenticated;
