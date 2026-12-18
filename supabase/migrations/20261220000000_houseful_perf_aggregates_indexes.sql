-- Performance aggregates and indexes for the main household pages.
-- Run after 20261217000000_houseful_speed.sql.

create or replace function public.household_member_points(p_household_id uuid)
returns table (
  member_id uuid,
  total_points integer,
  completed_count integer
)
language sql
security definer
stable
set search_path = public
as $$
  select
    t.completed_by as member_id,
    coalesce(sum(t.points), 0)::integer as total_points,
    count(*)::integer as completed_count
  from public.tasks t
  where t.household_id = p_household_id
    and t.status = 'done'
    and t.completed_by is not null
    and public.is_household_member(p_household_id)
  group by t.completed_by;
$$;

revoke all on function public.household_member_points(uuid) from public;
grant execute on function public.household_member_points(uuid) to authenticated;

create index if not exists tasks_household_status_completed_idx
  on public.tasks (household_id, status, completed_at desc);

create index if not exists tasks_household_created_idx
  on public.tasks (household_id, created_at desc);

create index if not exists tasks_household_completed_by_idx
  on public.tasks (household_id, completed_by, status);

do $$
begin
  if to_regclass('public.feed_posts') is not null then
    create index if not exists feed_posts_household_kind_created_idx
      on public.feed_posts (household_id, kind, created_at desc);
  end if;
end
$$;
