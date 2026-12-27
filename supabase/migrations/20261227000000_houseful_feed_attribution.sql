-- Attribute feed posts to the person whose work or summary they represent.
-- Houseful's optional household daily summary stays unattributed (member_id
-- null) so it reads as a house-wide recap.

update public.feed_posts p
set member_id = t.completed_by
from public.tasks t
where p.task_id = t.id
  and p.kind = 'share'
  and p.member_id is null
  and t.completed_by is not null;

update public.feed_posts p
set member_id = m.id
from public.household_members m
where p.member_id is null
  and p.kind = 'summary'
  and m.household_id = p.household_id
  and (
    p.title like 'Today for ' || m.display_name || ' at %'
    or p.title like 'This week for ' || m.display_name || ' at %'
  );
