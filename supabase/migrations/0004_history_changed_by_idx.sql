-- Covering index for the status_history → profiles FK (Supabase performance advisor).
create index if not exists history_changed_by_idx on public.status_history (changed_by);
