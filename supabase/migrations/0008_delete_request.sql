create function public.delete_request(p_id uuid, p_number bigint)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  r public.video_requests%rowtype;
begin
  perform 1 from public.profiles where id = actor and role = 'admin'
    and is_active and not must_change_password and private.has_auth_session() for share;
  if not found then raise exception 'Only an active admin can delete tasks.'; end if;
  select * into r from public.video_requests where id = p_id for update;
  if not found then raise exception 'This task has already been removed.'; end if;
  if r.number <> p_number then raise exception 'Task confirmation does not match.'; end if;
  insert into private.audit_events (actor_id, event, target_id, details)
  values (actor, 'request.delete', r.id, jsonb_build_object('number', r.number, 'title', r.title, 'status', r.status));
  -- Request child foreign keys cascade. The independent audit event remains.
  delete from public.video_requests where id = r.id;
end;
$$;
revoke all on function public.delete_request(uuid, bigint) from public, anon, authenticated;
grant execute on function public.delete_request(uuid, bigint) to authenticated;
