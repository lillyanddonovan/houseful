-- Houseful rooms, recurring rhythms and room heat
-- Run this after 20261207000000_houseful_schema.sql in the Supabase SQL editor.

-- Households remember whether the room setup has been completed, and when the
-- rhythms were last reviewed (a review is prompted every couple of months).
alter table public.households
  add column if not exists setup_completed_at timestamptz,
  add column if not exists last_reviewed_at timestamptz;

-- Rooms ---------------------------------------------------------------------

create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 60),
  emoji text not null default '🏠' check (char_length(emoji) <= 12),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists rooms_unique_name_per_household
  on public.rooms (household_id, lower(name));

create index if not exists rooms_household_idx on public.rooms (household_id);

drop trigger if exists rooms_updated_at on public.rooms;
create trigger rooms_updated_at
  before update on public.rooms
  for each row execute function public.set_updated_at();

-- Tasks belong to a room and can repeat on a rhythm. -----------------------

alter table public.tasks
  add column if not exists room_id uuid references public.rooms (id) on delete set null,
  add column if not exists duration_minutes integer
    check (duration_minutes is null or duration_minutes between 1 and 1440),
  add column if not exists frequency_interval integer
    check (frequency_interval is null or frequency_interval between 1 and 365),
  add column if not exists frequency_unit text
    check (frequency_unit is null or frequency_unit in ('day', 'week', 'month', 'year')),
  add column if not exists last_completed_at timestamptz;

alter table public.tasks
  drop constraint if exists tasks_frequency_together;
alter table public.tasks
  add constraint tasks_frequency_together
  check ((frequency_interval is null) = (frequency_unit is null));

create index if not exists tasks_room_idx on public.tasks (room_id);

-- A task can only point at a room in the same household.
create or replace function public.validate_task_room()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  room_household uuid;
begin
  if new.room_id is null then
    return new;
  end if;

  select household_id into room_household
  from public.rooms
  where id = new.room_id;

  if room_household is null or room_household <> new.household_id then
    raise exception 'Task room must belong to the same household';
  end if;

  return new;
end;
$$;

drop trigger if exists tasks_same_household_room on public.tasks;
create trigger tasks_same_household_room
  before insert or update on public.tasks
  for each row execute function public.validate_task_room();

-- Room work is part of a task's detail. Someone who may only tick a task off
-- must not be able to move it, change its rhythm or edit its duration.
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
     and new.frequency_unit is not distinct from old.frequency_unit then
    return new;
  end if;

  raise exception 'You do not have permission to edit this task';
end;
$$;

drop trigger if exists tasks_guard_update on public.tasks;
create trigger tasks_guard_update
  before update on public.tasks
  for each row execute function public.guard_task_update();

-- Calendar-aware "every X days / weeks / months / years". -------------------
create or replace function public.add_frequency(
  p_from date,
  p_interval integer,
  p_unit text
)
returns date
language sql
immutable
as $$
  select (
    p_from + case p_unit
      when 'day' then make_interval(days => p_interval)
      when 'week' then make_interval(weeks => p_interval)
      when 'month' then make_interval(months => p_interval)
      when 'year' then make_interval(years => p_interval)
    end
  )::date;
$$;

-- Completing a repeating task leaves the finished card in history and deals
-- the next occurrence into the house. The next due date runs from today, not
-- from the old due date, so an overdue job does not immediately spawn another
-- overdue job.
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

  if new.frequency_interval is null or new.frequency_unit is null then
    return new;
  end if;

  v_due := public.add_frequency(current_date, new.frequency_interval, new.frequency_unit);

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

-- Completion credit can only go to the acting member, or to a child when an
-- adult/admin completes a chore on their behalf.
create or replace function public.can_credit_completion(
  p_household_id uuid,
  p_member_id uuid
)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.household_members target
    where target.id = p_member_id
      and target.household_id = p_household_id
      and (
        target.user_id = auth.uid()
        or (
          target.role = 'child'
          and exists (
            select 1
            from public.household_members actor
            where actor.household_id = p_household_id
              and actor.user_id = auth.uid()
              and actor.role in ('owner', 'admin', 'adult')
          )
        )
      )
  );
$$;

-- The household owner is fixed and cannot be demoted, reassigned or removed.
create or replace function public.guard_household_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.owner_id is distinct from old.owner_id then
    raise exception 'Household ownership cannot be transferred';
  end if;
  return new;
end;
$$;

create or replace function public.guard_household_member()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    if old.role = 'owner'
       and exists (
         select 1 from public.households h where h.id = old.household_id
       ) then
      raise exception 'The household owner cannot be removed';
    end if;
    return old;
  end if;

  if tg_op = 'INSERT' then
    if new.role = 'owner'
       and not exists (
         select 1
         from public.households h
         where h.id = new.household_id
           and h.owner_id = new.user_id
       ) then
      raise exception 'Only the household owner can hold the owner role';
    end if;
    return new;
  end if;

  if new.household_id is distinct from old.household_id then
    raise exception 'A member cannot move between households';
  end if;

  if new.user_id is distinct from old.user_id then
    raise exception 'A member account cannot be reassigned';
  end if;

  if old.role = 'owner' and new.role is distinct from 'owner' then
    raise exception 'The household owner role cannot be changed';
  end if;

  if old.role is distinct from 'owner' and new.role = 'owner' then
    raise exception 'Household ownership cannot be transferred';
  end if;

  return new;
end;
$$;

drop trigger if exists households_guard_update on public.households;
create trigger households_guard_update
  before update on public.households
  for each row execute function public.guard_household_update();

drop trigger if exists household_members_guard on public.household_members;
create trigger household_members_guard
  before insert or update or delete on public.household_members
  for each row execute function public.guard_household_member();

-- Task assignees follow the task's edit rules. The creator can always finish
-- attaching people to a task they have just made.
drop policy if exists "members can add task assignees" on public.task_assignees;
create policy "members can add task assignees"
  on public.task_assignees
  for insert
  with check (
    public.can_edit_task(task_id)
    or exists (
      select 1
      from public.tasks t
      where t.id = task_id
        and t.created_by = auth.uid()
        and public.is_household_member(t.household_id)
    )
  );

drop policy if exists "members can remove task assignees" on public.task_assignees;
create policy "members can remove task assignees"
  on public.task_assignees
  for delete
  using (
    public.can_edit_task(task_id)
    or exists (
      select 1
      from public.tasks t
      where t.id = task_id
        and t.created_by = auth.uid()
        and public.is_household_member(t.household_id)
    )
  );

-- Room-level security -------------------------------------------------------

alter table public.rooms enable row level security;

drop policy if exists "members can read rooms" on public.rooms;
create policy "members can read rooms"
  on public.rooms
  for select
  using (public.is_household_member(household_id));

drop policy if exists "admins can add rooms" on public.rooms;
create policy "admins can add rooms"
  on public.rooms
  for insert
  with check (public.is_household_admin(household_id));

drop policy if exists "admins can update rooms" on public.rooms;
create policy "admins can update rooms"
  on public.rooms
  for update
  using (public.is_household_admin(household_id))
  with check (public.is_household_admin(household_id));

drop policy if exists "admins can remove rooms" on public.rooms;
create policy "admins can remove rooms"
  on public.rooms
  for delete
  using (public.is_household_admin(household_id));

-- Internal helpers, not callable from the API.
revoke all on function public.validate_task_room() from public;
revoke all on function public.spawn_next_task() from public;
revoke all on function public.add_frequency(date, integer, text) from public;
revoke all on function public.can_credit_completion(uuid, uuid) from public;
revoke all on function public.guard_task_update() from public;
revoke all on function public.guard_household_update() from public;
revoke all on function public.guard_household_member() from public;
