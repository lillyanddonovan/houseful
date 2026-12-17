-- Speed helpers: let the home screen read a member's all-time points with a
-- single aggregate instead of downloading every completed task row.
create or replace function public.member_completed_points(
  p_household_id uuid,
  p_member_id uuid
)
returns integer
language sql
security definer
stable
set search_path = public
as $$
  select coalesce(sum(t.points), 0)::integer
  from public.tasks t
  where t.household_id = p_household_id
    and t.status = 'done'
    and t.completed_by = p_member_id
    and public.is_household_member(p_household_id);
$$;

revoke all on function public.member_completed_points(uuid, uuid) from public;
grant execute on function public.member_completed_points(uuid, uuid) to authenticated;

-- Help the spawn safety check and recent-task lookup stay index-backed.
create index if not exists tasks_household_title_status_idx
  on public.tasks (household_id, title, status);

do $$
begin
  if to_regclass('public.feed_posts') is not null then
    create index if not exists feed_posts_task_kind_idx
      on public.feed_posts (household_id, task_id, kind);
  end if;
end
$$;
