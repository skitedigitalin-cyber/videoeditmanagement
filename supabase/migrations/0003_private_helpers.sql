-- Policy helpers don't belong in the public API (/rest/v1/rpc/...). Move them to a schema
-- PostgREST doesn't expose. Policies point at the functions themselves, so they keep working;
-- the guard trigger calls is_admin() by name, so it's re-pointed below.
create schema if not exists private;
grant usage on schema private to authenticated;

alter function public.is_admin() set schema private;
alter function public.owns_request(uuid) set schema private;

revoke execute on function private.is_admin(), private.owns_request(uuid) from public, anon;
grant  execute on function private.is_admin(), private.owns_request(uuid) to authenticated;

-- Same body as 0001, with private.is_admin().
create or replace function public.guard_request_update()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.updated_at := now();

  -- Service-role calls (no logged-in user) are trusted server code.
  if auth.uid() is null then
    return new;
  end if;

  if private.is_admin() then
    if new.assigned_editor_id is not null
       and new.assigned_editor_id is distinct from old.assigned_editor_id
       and not exists (select 1 from public.profiles
                       where id = new.assigned_editor_id and role = 'admin' and is_active) then
      raise exception 'Requests can only be assigned to an active editor';
    end if;
    if new.assigned_editor_id is not null and old.status = 'submitted' and new.status = 'submitted' then
      new.status := 'assigned';
    end if;
    return new;
  end if;

  if new.influencer_id <> old.influencer_id
     or new.assigned_editor_id is distinct from old.assigned_editor_id
     or new.number <> old.number
     or new.created_at <> old.created_at then
    raise exception 'Not allowed to change this field';
  end if;

  if old.status <> 'submitted' and (
       new.title, new.description, new.raw_drive_link, new.platform, new.aspect_ratio,
       new.target_duration, new.style_notes, new.reference_links, new.deadline
     ) is distinct from (
       old.title, old.description, old.raw_drive_link, old.platform, old.aspect_ratio,
       old.target_duration, old.style_notes, old.reference_links, old.deadline
     ) then
    raise exception 'The brief is locked once an editor picks it up. Add a comment instead.';
  end if;

  if new.status <> old.status and not (
       (old.status = 'submitted' and new.status = 'cancelled')
    or (old.status = 'delivered' and new.status in ('revision_requested', 'completed'))
  ) then
    raise exception 'Not allowed to move a request from % to %', old.status, new.status;
  end if;

  return new;
end;
$$;

revoke execute on function public.guard_request_update() from public, anon, authenticated;
