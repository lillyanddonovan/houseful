-- Everyone in a household can like any post on that household's feed,
-- including automatic recap posts and app-posted wins that have no individual
-- account behind them. Recreate the heart policies explicitly so older or
-- partial policies cannot keep system posts from being liked.

drop policy if exists "members can read feed hearts" on public.feed_hearts;
create policy "members can read feed hearts"
  on public.feed_hearts
  for select
  using (
    exists (
      select 1
      from public.feed_posts p
      where p.id = feed_hearts.post_id
        and public.is_household_member(p.household_id)
    )
  );

drop policy if exists "members can heart posts" on public.feed_hearts;
create policy "members can heart posts"
  on public.feed_hearts
  for insert
  with check (
    exists (
      select 1
      from public.feed_posts p
      join public.household_members m
        on m.id = feed_hearts.member_id
      where p.id = feed_hearts.post_id
        and m.user_id = auth.uid()
        and public.is_household_member(p.household_id)
    )
  );

drop policy if exists "members can remove their hearts" on public.feed_hearts;
create policy "members can remove their hearts"
  on public.feed_hearts
  for delete
  using (
    exists (
      select 1
      from public.household_members m
      join public.feed_posts p on p.id = feed_hearts.post_id
      where m.id = feed_hearts.member_id
        and m.user_id = auth.uid()
        and public.is_household_member(p.household_id)
    )
  );

-- Atomic toggle used by the feed action. It validates the post's household and
-- the signed-in member itself, so any household member (adult or child user)
-- can like or unlike any post in that household, regardless of who or what
-- created the post.
create or replace function public.toggle_feed_heart(
  p_post_id uuid,
  p_liked boolean
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_household_id uuid;
  v_member_id uuid;
  v_rows integer := 0;
begin
  select p.household_id
    into v_household_id
    from public.feed_posts p
   where p.id = p_post_id;

  if v_household_id is null then
    raise exception 'That post could not be found.';
  end if;

  select m.id
    into v_member_id
    from public.household_members m
   where m.household_id = v_household_id
     and m.user_id = auth.uid()
   limit 1;

  if v_member_id is null then
    raise exception 'You are not part of this household.';
  end if;

  if p_liked then
    insert into public.feed_hearts (post_id, member_id)
    values (p_post_id, v_member_id)
    on conflict (post_id, member_id) do nothing;
    get diagnostics v_rows = row_count;
  else
    delete from public.feed_hearts
     where post_id = p_post_id
       and member_id = v_member_id;
    get diagnostics v_rows = row_count;
  end if;

  return v_rows > 0;
end;
$$;

revoke all on function public.toggle_feed_heart(uuid, boolean) from public;
grant execute on function public.toggle_feed_heart(uuid, boolean) to authenticated;
