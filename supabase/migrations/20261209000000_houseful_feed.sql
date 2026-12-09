-- Houseful feed and household preferences
-- Run this after 20261208000000_houseful_rooms_rhythm.sql.

-- Display and update preferences ------------------------------------------------

alter table public.households
  add column if not exists show_kids_corner boolean not null default true,
  add column if not exists feed_frequency text not null default 'weekly',
  add column if not exists feed_last_summarised_at timestamptz;

alter table public.households
  drop constraint if exists households_feed_frequency_check;
alter table public.households
  add constraint households_feed_frequency_check
  check (feed_frequency in ('daily', 'weekly', 'off'));

-- The feed --------------------------------------------------------------------

create table if not exists public.feed_posts (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  member_id uuid references public.household_members (id) on delete set null,
  kind text not null default 'share'
    check (kind in ('summary', 'share')),
  title text not null check (char_length(trim(title)) between 1 and 160),
  body text check (char_length(body) <= 4000),
  task_id uuid references public.tasks (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists feed_posts_household_idx
  on public.feed_posts (household_id, created_at desc);

create table if not exists public.feed_hearts (
  post_id uuid not null references public.feed_posts (id) on delete cascade,
  member_id uuid not null references public.household_members (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, member_id)
);

alter table public.feed_posts enable row level security;
alter table public.feed_hearts enable row level security;

drop policy if exists "members can read feed posts" on public.feed_posts;
create policy "members can read feed posts"
  on public.feed_posts
  for select
  using (public.is_household_member(household_id));

drop policy if exists "members can post to the feed" on public.feed_posts;
create policy "members can post to the feed"
  on public.feed_posts
  for insert
  with check (
    public.is_household_member(household_id)
    and (created_by is null or created_by = auth.uid())
  );

drop policy if exists "authors and admins can remove feed posts" on public.feed_posts;
create policy "authors and admins can remove feed posts"
  on public.feed_posts
  for delete
  using (
    public.is_household_admin(household_id)
    or created_by = auth.uid()
  );

drop policy if exists "members can read feed hearts" on public.feed_hearts;
create policy "members can read feed hearts"
  on public.feed_hearts
  for select
  using (
    exists (
      select 1 from public.feed_posts p
      where p.id = post_id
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
      join public.household_members m on m.id = member_id
      where p.id = post_id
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
      select 1 from public.household_members m
      where m.id = member_id
        and m.user_id = auth.uid()
    )
  );

-- Any member can mark the household's feed as summarised after the app has
-- written a summary post, without granting broad update rights on households.
create or replace function public.mark_feed_summarised()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_household uuid;
begin
  select household_id
    into v_household
    from public.household_members
   where user_id = auth.uid()
   limit 1;

  if v_household is null then
    return;
  end if;

  update public.households
     set feed_last_summarised_at = now()
   where id = v_household;
end;
$$;

