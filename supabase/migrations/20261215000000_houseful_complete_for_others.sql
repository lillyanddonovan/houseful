-- Allow adults to complete another household member's responsibility from
-- All Household Tasks while preserving the original assignee. The original
-- assignee list is untouched; completed_by records the actual completer so
-- points and fairness credit go to them. The Kids' corner on-behalf-of-child
-- flow continues to credit the child via its explicit completer id.
--
-- This replaces the default 'assignees' policy check: an assignee can always
-- complete their own task, and any adult (owner/admin/adult) in the household
-- can complete any task. 'admins' and 'everyone' policies are unchanged.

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
            m.role in ('owner', 'admin', 'adult')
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

revoke all on function public.can_complete_task(uuid) from public;
grant execute on function public.can_complete_task(uuid) to authenticated;
