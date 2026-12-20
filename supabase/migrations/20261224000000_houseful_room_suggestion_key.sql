-- Preserve which ready-made picklist an area came from, including copies and
-- renamed areas, so "Pick from the list" still offers the original list.
alter table public.rooms
  add column if not exists suggestion_key text;
