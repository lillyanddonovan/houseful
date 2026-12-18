-- Categories describe the kind of work, not the room it happens in.
-- Move cleaning-flavoured jobs out of the old room-based category values.
update public.tasks
   set category = 'cleaning'
 where category in ('kitchen', 'organizing', 'maintenance', 'garden')
   and title ~* '^(clean|wipe|sweep|mop|vacuum|dust|scrub|polish|rinse|disinfect|bleach)(\\s|$)';

update public.tasks
   set category = 'organizing'
 where category = 'kitchen'
   and title ~* '^put (away|back)\\b';
