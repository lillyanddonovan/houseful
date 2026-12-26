-- Make feed auto-sharing opt-in for new household members.
-- Existing members keep whatever sharing choice they already have.
alter table public.household_members
  alter column feed_share_mode set default 'off';
