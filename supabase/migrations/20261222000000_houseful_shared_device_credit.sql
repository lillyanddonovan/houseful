-- Shared-device completion: on a jointly used device an adult can choose which
-- household member actually completed a task and award them the credit.
-- The app's device-specific Shared device toggle decides when the picker is
-- shown; the app still verifies the selected member belongs to the household.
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
        or exists (
          select 1
          from public.household_members actor
          where actor.household_id = p_household_id
            and actor.user_id = auth.uid()
            and actor.role in ('admin', 'adult')
        )
      )
  );
$$;

revoke all on function public.can_credit_completion(uuid, uuid) from public;
grant execute on function public.can_credit_completion(uuid, uuid) to authenticated;
