-- Keep Auth and profiles in sync in the same transaction. Only Auth administrators
-- can update app_metadata. User-editable metadata never grants app permissions.
create function private.sync_account()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  command jsonb := new.raw_app_meta_data -> 'studio_change';
  changed boolean := command is distinct from (old.raw_app_meta_data -> 'studio_change');
  operation text := case when changed then command ->> 'operation' end;
  actor uuid := case when changed then (command ->> 'actor')::uuid end;
  p public.profiles%rowtype;
  next_role public.user_role;
  next_active boolean;
begin
  if not changed and new.email is not distinct from old.email
    and new.encrypted_password is not distinct from old.encrypted_password
    and new.banned_until is not distinct from old.banned_until
    and (new.raw_app_meta_data ->> 'role') is not distinct from (old.raw_app_meta_data ->> 'role') then
    return new;
  end if;

  if operation is not null or new.banned_until is distinct from old.banned_until
    or (new.raw_app_meta_data ->> 'role') is distinct from (old.raw_app_meta_data ->> 'role') then
    perform pg_advisory_xact_lock(82319, 1);
  end if;
  if operation is not null and not exists (
    select 1 from public.profiles where id = actor and role = 'admin'
    and is_active and not must_change_password
  ) then
    raise exception 'Only an active admin can manage accounts.';
  end if;

  select * into p from public.profiles where id = new.id for update;
  if not found then return new; end if;
  next_role := case when (new.raw_app_meta_data ->> 'role') is distinct from (old.raw_app_meta_data ->> 'role')
    then coalesce((new.raw_app_meta_data ->> 'role')::public.user_role, p.role) else p.role end;
  next_active := case when new.banned_until is distinct from old.banned_until
    then new.banned_until is null or new.banned_until <= now() else p.is_active end;

  if p.role = 'admin' and p.is_active and (next_role <> 'admin' or not next_active)
    and not exists (select 1 from public.profiles
      where id <> p.id and role = 'admin' and is_active and not must_change_password) then
    raise exception 'Keep at least one active admin.';
  end if;
  if operation in ('reset', 'active') and p.id = actor then
    raise exception 'You cannot use this action on your own account.';
  end if;
  if operation in ('reset', 'edit') and p.role = 'admin' then
    raise exception 'Admin credentials must be managed through the administrator recovery process.';
  end if;
  if next_role = 'influencer' and p.role <> 'influencer' and exists (
    select 1 from public.video_requests
    where assigned_editor_id = p.id and status not in ('completed', 'cancelled')
  ) then
    raise exception 'Reassign open requests before changing this account to creator.';
  end if;

  update public.profiles set
    email = coalesce(new.email, p.email),
    full_name = case when operation = 'edit' then command ->> 'name' else p.full_name end,
    phone = case when operation = 'edit' then nullif(command ->> 'phone', '') else p.phone end,
    role = next_role,
    is_active = next_active,
    must_change_password = case
      when operation = 'reset' then true
      when new.encrypted_password is distinct from old.encrypted_password then false
      else p.must_change_password
    end
  where id = p.id;

  if operation = 'reset' or (p.is_active and not next_active)
    or (operation = 'edit' and (command ->> 'email_changed')::boolean) then
    delete from auth.sessions where user_id = p.id;
  end if;

  if operation is not null or p.role is distinct from next_role then
    insert into private.audit_events (actor_id, event, target_id, details)
    values (actor, 'account.' || coalesce(operation, 'role'), p.id,
      jsonb_build_object('old_role', p.role, 'role', next_role,
        'active', coalesce((command ->> 'active')::boolean, next_active),
        'email_changed', coalesce((command ->> 'email_changed')::boolean, false)));
  end if;
  return new;
end;
$$;

create trigger studio_sync_account after update on auth.users
  for each row execute function private.sync_account();
revoke all on function private.sync_account() from public, anon, authenticated;

create function private.audit_account_created()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := (new.raw_app_meta_data ->> 'studio_created_by')::uuid;
begin
  if actor is not null and not exists (
    select 1 from public.profiles where id = actor and role = 'admin'
      and is_active and not must_change_password for share
  ) then
    raise exception 'Only an active admin can create team accounts.';
  end if;
  insert into private.audit_events (actor_id, event, target_id, details)
  values (actor, 'account.create', new.id, jsonb_build_object('role', new.raw_app_meta_data ->> 'role'));
  return new;
end;
$$;
create trigger studio_audit_account_created after insert on auth.users
  for each row execute function private.audit_account_created();
revoke all on function private.audit_account_created() from public, anon, authenticated;

create index profiles_role_active_name_idx on public.profiles (role, is_active, full_name, id);
create index audit_events_target_idx on private.audit_events (target_id, created_at desc);
create index audit_events_actor_idx on private.audit_events (actor_id);
