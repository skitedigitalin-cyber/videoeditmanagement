alter table public.video_requests add column archived_at timestamptz;
alter table public.video_requests add constraint archived_requests_closed
  check (archived_at is null or status in ('completed', 'cancelled'));
create index requests_archive_created_idx on public.video_requests (archived_at, created_at desc, id desc);

create function public.can_delete_directly(r public.video_requests)
returns boolean language sql stable security invoker set search_path = ''
as $$
  select r.status = 'submitted' and r.assigned_editor_id is null
    and not exists(select 1 from public.deliveries where request_id = r.id)
    and not exists(select 1 from public.status_history where request_id = r.id and to_status <> 'submitted');
$$;
revoke all on function public.can_delete_directly(public.video_requests) from public, anon;
grant execute on function public.can_delete_directly(public.video_requests) to authenticated;

create function public.archive_request(p_id uuid, p_restore boolean default false)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  r public.video_requests%rowtype;
begin
  perform 1 from public.profiles where id = auth.uid() and role = 'admin'
    and is_active and not must_change_password and private.has_auth_session() for share;
  if not found then raise exception 'Only an active admin can archive tasks.'; end if;
  select * into r from public.video_requests where id = p_id for update;
  if not found then raise exception 'Task unavailable.'; end if;
  if r.status not in ('completed', 'cancelled') then
    raise exception 'Complete or cancel the task before archiving.';
  end if;
  if (r.archived_at is null) = p_restore then return; end if;
  update public.video_requests set archived_at = case when p_restore then null else clock_timestamp() end,
    updated_at = clock_timestamp() where id = p_id;
  insert into private.audit_events(actor_id, event, target_id)
  values(auth.uid(), case when p_restore then 'request.restore' else 'request.archive' end, p_id);
end;
$$;
revoke all on function public.archive_request(uuid, boolean) from public, anon, authenticated;
grant execute on function public.archive_request(uuid, boolean) to authenticated;

create or replace function public.delete_request(p_id uuid, p_number bigint)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  r public.video_requests%rowtype;
begin
  perform 1 from public.profiles where id = auth.uid() and role = 'admin'
    and is_active and not must_change_password and private.has_auth_session() for share;
  if not found then raise exception 'Only an active admin can delete tasks.'; end if;
  select * into r from public.video_requests where id = p_id for update;
  if not found then raise exception 'This task has already been removed.'; end if;
  if r.number <> p_number then raise exception 'Task confirmation does not match.'; end if;
  if r.archived_at is null and not (
    r.status = 'submitted' and r.assigned_editor_id is null
    and not exists(select 1 from public.deliveries where request_id = r.id)
    and not exists(select 1 from public.status_history where request_id = r.id and to_status <> 'submitted')
  ) then raise exception 'Cancel or complete this task, then archive it before deleting.'; end if;
  insert into private.audit_events(actor_id,event,target_id,details)
  values(auth.uid(),'request.delete',r.id,jsonb_build_object('number',r.number,'title',r.title,'status',r.status));
  delete from public.video_requests where id = r.id;
end;
$$;

create function private.guard_archived_request()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if old.archived_at is not null and new.status is distinct from old.status then
    raise exception 'Restore the task before reopening it.';
  end if;
  return new;
end;
$$;
create trigger guard_archived_request before update on public.video_requests
  for each row execute function private.guard_archived_request();
revoke all on function private.guard_archived_request() from public, anon, authenticated;

create or replace function public.request_counts()
returns table(status public.request_status,total bigint)
language sql stable security invoker set search_path = ''
as $$ select status,count(*) from public.video_requests where archived_at is null group by status; $$;
