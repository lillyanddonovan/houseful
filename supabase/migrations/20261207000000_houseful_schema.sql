-- Houseful initial schema
-- Run this in Supabase → SQL Editor, or via the Supabase CLI as a migration.

create extension if not exists pgcrypto;

create type public.member_role as enum ('owner', 'admin', 'adult', 'child');
create type public.task_status as enum ('todo', 'in_progress', 'done');
create type public.task_priority as enum ('low', 'medium', 'high');
create type public.task_category as enum (
  'cleaning',
  'kitchen',
  'laundry',
  'maintenance',
  'organizing',
  'pets',
  'garden',
  'other'
);

create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 80),
  owner_id uuid not null references auth.users (id) on delete cascade,
  invite_code text not null unique
    default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)),
  task_create_policy text not null default 'everyone'
    check (task_create_policy in ('everyone', 'adults', 'admins')),
  task_edit_policy text not null default 'everyone'
    check (task_edit_policy in ('everyone', 'creator', 'admins')),
  task_complete_policy text not null default 'assignees'
    check (task_complete_policy in ('everyone', 'assignees', 'admins')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.household_members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  user_id uuid references auth.users (id) on delete cascade,
  display_name text not null check (char_length(trim(display_name)) between 1 and 60),
  role public.member_role not null default 'adult',
  emoji text not null default '🌿' check (char_length(emoji) <= 12),
  color text not null default '#628B8D'
    check (color ~ '^#[0-9A-Fa-f]{6}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index household_members_one_household_per_user
  on public.household_members (user_id)
  where user_id is not null;

create index household_members_household_idx
  on public.household_members (household_id);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 160),
  notes text check (char_length(notes) <= 4000),
  category public.task_category not null default 'other',
  status public.task_status not null default 'todo',
  priority public.task_priority not null default 'medium',
  points integer not null default 10 check (points between 1 and 1000),
  due_date date,
  created_by uuid not null references auth.users (id) on delete cascade,
  completed_by uuid references public.household_members (id) on delete set null,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index tasks_household_idx on public.tasks (household_id);
create index tasks_household_status_idx on public.tasks (household_id, status);
create index tasks_completed_at_idx on public.tasks (completed_at);

create table public.task_assignees (
  task_id uuid not null references public.tasks (id) on delete cascade,
  member_id uuid not null references public.household_members (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (task_id, member_id)
);

create index task_assignees_member_idx
  on public.task_assignees (member_id);

-- Keep updated_at honest.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger households_updated_at
  before update on public.households
  for each row execute function public.set_updated_at();

create trigger household_members_updated_at
  before update on public.household_members
  for each row execute function public.set_updated_at();

create trigger tasks_updated_at
  before update on public.tasks
  for each row execute function public.set_updated_at();

-- An assignment can only point at a member of the same household.
create or replace function public.validate_task_assignee()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  task_household uuid;
  member_household uuid;
begin
  select household_id into task_household from public.tasks where id = new.task_id;
  select household_id into member_household from public.household_members where id = new.member_id;

  if task_household is null
     or member_household is null
     or task_household <> member_household then
    raise exception 'Task assignee must belong to the same household';
  end if;

  return new;
end;
$$;

create trigger task_assignees_same_household
  before insert or update on public.task_assignees
  for each row execute function public.validate_task_assignee();

-- A completed task must point at a member of the same household.
create or replace function public.validate_task_completer()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  completer_household uuid;
begin
  if new.completed_by is null then
    return new;
  end if;

  select household_id into completer_household
  from public.household_members
  where id = new.completed_by;

  if completer_household is null or completer_household <> new.household_id then
    raise exception 'Task completer must belong to the same household';
  end if;

  return new;
end;
$$;

create trigger tasks_same_household_completer
  before insert or update on public.tasks
  for each row execute function public.validate_task_completer();

-- Membership helpers. SECURITY DEFINER avoids recursive RLS lookups.
create or replace function public.is_household_member(p_household_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.household_members
    where household_id = p_household_id
      and user_id = auth.uid()
  );
$$;

create or replace function public.current_member_role(p_household_id uuid)
returns public.member_role
language sql
security definer
stable
set search_path = public
as $$
  select role
  from public.household_members
  where household_id = p_household_id
    and user_id = auth.uid()
  limit 1;
$$;

create or replace function public.is_household_admin(p_household_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select public.current_member_role(p_household_id) in ('owner', 'admin');
$$;

create or replace function public.can_create_task(p_household_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.households h
    join public.household_members m
      on m.household_id = h.id
     and m.user_id = auth.uid()
    where h.id = p_household_id
      and (
        h.task_create_policy = 'everyone'
        or (h.task_create_policy = 'adults' and m.role in ('owner', 'admin', 'adult'))
        or (h.task_create_policy = 'admins' and m.role in ('owner', 'admin'))
      )
  );
$$;

create or replace function public.can_edit_task(p_task_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.tasks t
    join public.households h on h.id = t.household_id
    join public.household_members m
      on m.household_id = t.household_id
     and m.user_id = auth.uid()
    where t.id = p_task_id
      and (
        h.task_edit_policy = 'everyone'
        or (h.task_edit_policy = 'creator' and t.created_by = auth.uid())
        or (h.task_edit_policy = 'admins' and m.role in ('owner', 'admin'))
      )
  );
$$;

create or replace function public.can_complete_task(p_task_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.tasks t
    join public.households h on h.id = t.household_id
    join public.household_members m
      on m.household_id = t.household_id
     and m.user_id = auth.uid()
    where t.id = p_task_id
      and (
        h.task_complete_policy = 'everyone'
        or (h.task_complete_policy = 'admins' and m.role in ('owner', 'admin'))
        or (
          h.task_complete_policy = 'assignees'
          and (
            exists (
              select 1
              from public.task_assignees ta
              where ta.task_id = t.id
                and ta.member_id = m.id
            )
            or (
              m.role in ('owner', 'admin', 'adult')
              and exists (
                select 1
                from public.task_assignees ta
                join public.household_members child
                  on child.id = ta.member_id
                 and child.role = 'child'
                where ta.task_id = t.id
              )
            )
            or (
              m.role in ('owner', 'admin', 'adult')
              and not exists (
                select 1 from public.task_assignees ta where ta.task_id = t.id
              )
            )
          )
        )
      )
  );
$$;

-- Row-level security -------------------------------------------------------

alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.tasks enable row level security;
alter table public.task_assignees enable row level security;

create policy "members can read their household"
  on public.households
  for select
  using (public.is_household_member(id));

create policy "admins can update their household"
  on public.households
  for update
  using (public.is_household_admin(id))
  with check (public.is_household_admin(id));

create policy "members can read household members"
  on public.household_members
  for select
  using (public.is_household_member(household_id));

create policy "admins can add household members"
  on public.household_members
  for insert
  with check (public.is_household_admin(household_id));

create policy "admins can update household members"
  on public.household_members
  for update
  using (public.is_household_admin(household_id))
  with check (public.is_household_admin(household_id));

create policy "admins can remove household members"
  on public.household_members
  for delete
  using (
    public.is_household_admin(household_id)
    and user_id is distinct from auth.uid()
  );

create policy "members can read tasks"
  on public.tasks
  for select
  using (public.is_household_member(household_id));

create policy "members can create tasks when allowed"
  on public.tasks
  for insert
  with check (
    public.is_household_member(household_id)
    and public.can_create_task(household_id)
    and created_by = auth.uid()
  );

create policy "members can update tasks when allowed"
  on public.tasks
  for update
  using (public.can_edit_task(id) or public.can_complete_task(id))
  with check (public.can_edit_task(id) or public.can_complete_task(id));

create policy "members can delete tasks when allowed"
  on public.tasks
  for delete
  using (public.can_edit_task(id));

create policy "members can read task assignees"
  on public.task_assignees
  for select
  using (
    exists (
      select 1
      from public.tasks t
      where t.id = task_id
        and public.is_household_member(t.household_id)
    )
  );

create policy "members can add task assignees"
  on public.task_assignees
  for insert
  with check (
    exists (
      select 1
      from public.tasks t
      where t.id = task_id
        and public.is_household_member(t.household_id)
    )
  );

create policy "members can remove task assignees"
  on public.task_assignees
  for delete
  using (
    exists (
      select 1
      from public.tasks t
      where t.id = task_id
        and public.is_household_member(t.household_id)
    )
  );

-- Onboarding RPCs ----------------------------------------------------------

create or replace function public.create_household(
  p_name text,
  p_display_name text,
  p_emoji text default '🌿',
  p_color text default '#628B8D'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_household uuid;
  v_code text;
begin
  if v_user is null then
    raise exception 'You must be signed in to create a household';
  end if;

  if exists (select 1 from public.household_members where user_id = v_user) then
    raise exception 'You already belong to a household';
  end if;

  loop
    v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    exit when not exists (select 1 from public.households where invite_code = v_code);
  end loop;

  insert into public.households (name, owner_id, invite_code)
  values (trim(p_name), v_user, v_code)
  returning id into v_household;

  insert into public.household_members (
    household_id,
    user_id,
    display_name,
    role,
    emoji,
    color
  )
  values (
    v_household,
    v_user,
    trim(p_display_name),
    'owner',
    coalesce(nullif(trim(p_emoji), ''), '🌿'),
    coalesce(nullif(trim(p_color), ''), '#628B8D')
  );

  return v_household;
end;
$$;

create or replace function public.join_household(
  p_code text,
  p_display_name text,
  p_emoji text default '🌿',
  p_color text default '#628B8D'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_household uuid;
begin
  if v_user is null then
    raise exception 'You must be signed in to join a household';
  end if;

  if exists (select 1 from public.household_members where user_id = v_user) then
    raise exception 'You already belong to a household';
  end if;

  select id into v_household
  from public.households
  where invite_code = upper(trim(p_code));

  if v_household is null then
    raise exception 'That invite code does not match a household';
  end if;

  insert into public.household_members (
    household_id,
    user_id,
    display_name,
    role,
    emoji,
    color
  )
  values (
    v_household,
    v_user,
    trim(p_display_name),
    'adult',
    coalesce(nullif(trim(p_emoji), ''), '🌿'),
    coalesce(nullif(trim(p_color), ''), '#628B8D')
  );

  return v_household;
end;
$$;

create or replace function public.update_my_profile(
  p_display_name text,
  p_emoji text,
  p_color text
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

  update public.household_members
  set
    display_name = trim(p_display_name),
    emoji = coalesce(nullif(trim(p_emoji), ''), emoji),
    color = coalesce(nullif(trim(p_color), ''), color)
  where user_id = auth.uid();

  if not found then
    raise exception 'No household membership found';
  end if;
end;
$$;

-- Function permissions: RLS helpers and onboarding RPCs are for signed-in users.
revoke all on function public.is_household_member(uuid) from public;
revoke all on function public.current_member_role(uuid) from public;
revoke all on function public.is_household_admin(uuid) from public;
revoke all on function public.can_create_task(uuid) from public;
revoke all on function public.can_edit_task(uuid) from public;
revoke all on function public.can_complete_task(uuid) from public;
revoke all on function public.create_household(text, text, text, text) from public;
revoke all on function public.join_household(text, text, text, text) from public;
revoke all on function public.update_my_profile(text, text, text) from public;

grant execute on function public.is_household_member(uuid) to authenticated;
grant execute on function public.current_member_role(uuid) to authenticated;
grant execute on function public.is_household_admin(uuid) to authenticated;
grant execute on function public.can_create_task(uuid) to authenticated;
grant execute on function public.can_edit_task(uuid) to authenticated;
grant execute on function public.can_complete_task(uuid) to authenticated;
grant execute on function public.create_household(text, text, text, text) to authenticated;
grant execute on function public.join_household(text, text, text, text) to authenticated;
grant execute on function public.update_my_profile(text, text, text) to authenticated;
