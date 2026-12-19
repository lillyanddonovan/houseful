-- Household creators are admins. There is no separate owner role.
-- Existing owners become admins and keep full management permissions.

-- 1. Replace the member guard so the owner role is no longer valid, then
-- promote existing owner rows to admin while the trigger is paused.

create or replace function public.guard_household_member()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    return old;
  end if;

  if tg_op = 'INSERT' then
    if new.role = 'owner' then
      raise exception 'The owner role is no longer used; use admin';
    end if;
    return new;
  end if;

  if new.role = 'owner' then
    raise exception 'The owner role is no longer used; use admin';
  end if;

  if new.household_id is distinct from old.household_id then
    raise exception 'A member cannot move between households';
  end if;

  if new.user_id is distinct from old.user_id then
    raise exception 'A member account cannot be reassigned';
  end if;

  return new;
end;
$$;
alter table public.household_members disable trigger household_members_guard;

update public.household_members
   set role = 'admin'
 where role = 'owner';

alter table public.household_members enable trigger household_members_guard;

-- 2. Admin is the single management role.
create or replace function public.is_household_admin(p_household_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select public.current_member_role(p_household_id) = 'admin';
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
        or (h.task_create_policy = 'adults' and m.role in ('admin', 'adult'))
        or (h.task_create_policy = 'admins' and m.role = 'admin')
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
        or (h.task_edit_policy = 'admins' and m.role = 'admin')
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
        or (h.task_complete_policy = 'admins' and m.role = 'admin')
        or (
          h.task_complete_policy = 'assignees'
          and (
            m.role in ('admin', 'adult')
            or exists (
              select 1
              from public.task_assignees ta
              where ta.task_id = t.id
                and ta.member_id = m.id
            )
          )
        )
      )
  );
$$;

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
              and actor.role in ('admin', 'adult')
          )
        )
      )
  );
$$;

-- 3. New household creators start as admin.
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
    'admin',
    coalesce(nullif(trim(p_emoji), ''), '🌿'),
    coalesce(nullif(trim(p_color), ''), '#628B8D')
  );

  return v_household;
end;
$$;

-- 4. Any admin can reset the household (same permissions as the old owner).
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

  if v_role is distinct from 'admin' then
    raise exception 'Only a household admin can reset the household';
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
grant execute on function public.is_household_admin(uuid) to authenticated;
grant execute on function public.can_create_task(uuid) to authenticated;
grant execute on function public.can_edit_task(uuid) to authenticated;
grant execute on function public.can_complete_task(uuid) to authenticated;
grant execute on function public.can_credit_completion(uuid, uuid) to authenticated;
grant execute on function public.create_household(text, text, text, text) to authenticated;
