-- A JWT can remain cryptographically valid after Auth removes the session.
create function private.has_auth_session()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from auth.sessions
    where id = nullif(auth.jwt() ->> 'session_id', '')::uuid and user_id = auth.uid()
  );
$$;

create function private.active_role()
returns public.user_role
language sql stable security definer set search_path = ''
as $$
  select role from public.profiles
  where id = auth.uid() and is_active and not must_change_password and private.has_auth_session();
$$;

create function private.can_read_request(p_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.video_requests r where r.id = p_id and (
      private.active_role() = 'admin'
      or (private.active_role() = 'editor' and r.assigned_editor_id = auth.uid())
      or (private.active_role() = 'influencer' and r.influencer_id = auth.uid())
    )
  );
$$;

create function private.can_read_profile(p_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select case private.active_role()
    when 'admin' then true
    when 'editor' then exists (
      select 1 from public.video_requests r
      where r.assigned_editor_id = auth.uid() and r.influencer_id = p_id
    )
    when 'influencer' then exists (
      select 1 from public.video_requests r
      where r.influencer_id = auth.uid() and r.assigned_editor_id = p_id
    )
    else false
  end;
$$;

revoke all on function private.has_auth_session(), private.active_role(), private.can_read_request(uuid), private.can_read_profile(uuid)
  from public, anon, authenticated;
grant execute on function private.has_auth_session(), private.active_role(), private.can_read_request(uuid), private.can_read_profile(uuid)
  to authenticated;

drop policy "profiles: read" on public.profiles;
create policy "profiles: read" on public.profiles for select to authenticated
  using ((id = (select auth.uid()) and (select private.has_auth_session())) or private.can_read_profile(id));
drop policy "requests: read own or all for editors" on public.video_requests;
create policy "requests: read by role" on public.video_requests for select to authenticated using (
  (select private.active_role()) = 'admin'
  or ((select private.active_role()) = 'editor' and assigned_editor_id = (select auth.uid()))
  or ((select private.active_role()) = 'influencer' and influencer_id = (select auth.uid()))
);
drop policy "requests: influencer creates own" on public.video_requests;
create policy "requests: creator submits" on public.video_requests for insert to authenticated
  with check ((select private.active_role()) = 'influencer' and influencer_id = (select auth.uid())
    and status = 'submitted' and assigned_editor_id is null);

drop policy "requests: update own or all for editors" on public.video_requests;
drop policy "deliveries: editors add" on public.deliveries;
drop policy "deliveries: read" on public.deliveries;
create policy "deliveries: read" on public.deliveries for select to authenticated
  using (private.can_read_request(request_id));
drop policy "comments: read" on public.request_comments;
drop policy "comments: add" on public.request_comments;
create policy "comments: read" on public.request_comments for select to authenticated
  using (private.can_read_request(request_id));
create policy "comments: add" on public.request_comments for insert to authenticated
  with check (author_id = (select auth.uid()) and private.can_read_request(request_id));
drop policy "history: read" on public.status_history;
create policy "history: read" on public.status_history for select to authenticated
  using (private.can_read_request(request_id));

revoke update on public.video_requests from anon, authenticated;
revoke insert on public.video_requests from anon, authenticated;
grant insert (influencer_id, title, description, raw_drive_link, platform, aspect_ratio,
  target_duration, style_notes, reference_links, deadline) on public.video_requests to authenticated;
revoke insert on public.request_comments from anon, authenticated;
grant insert (request_id, author_id, body) on public.request_comments to authenticated;
revoke insert, update, delete on public.deliveries from anon, authenticated;

drop trigger video_requests_guard on public.video_requests;
drop trigger deliveries_before_insert on public.deliveries;
drop function public.guard_request_update();
drop function public.handle_new_delivery();

create table private.audit_events (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id) on delete set null,
  event text not null,
  target_id uuid not null,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);

-- Report legacy rows for operator review rather than inventing a cut or rewriting history.
create view private.requests_needing_review as
select r.id, r.number, r.status, r.assigned_editor_id
from public.video_requests r
where (r.status in ('delivered', 'completed', 'revision_requested')
       and not exists (select 1 from public.deliveries d where d.request_id = r.id))
   or (r.status in ('assigned', 'in_progress', 'revision_requested') and not exists (
     select 1 from public.profiles p where p.id = r.assigned_editor_id
       and p.is_active and p.role in ('admin', 'editor')
   ));

create function public.advance_request(
  p_id uuid, p_action text, p_status public.request_status,
  p_editor uuid default null, p_version uuid default null,
  p_link text default null, p_note text default null, p_unassigned_only boolean default false,
  p_current_editor uuid default null, p_updated_at timestamptz default null
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  actor_role public.user_role;
  r public.video_requests%rowtype;
  latest public.deliveries%rowtype;
  next_status public.request_status;
  next_editor uuid;
  note text := nullif(trim(p_note), '');
begin
  select role into actor_role from public.profiles
  where id = actor and is_active and not must_change_password and private.has_auth_session() for share;
  if actor_role is null then raise exception 'Request unavailable'; end if;
  select * into r from public.video_requests where id = p_id for update;
  if not found or not (
    actor_role = 'admin'
    or (actor_role = 'editor' and r.assigned_editor_id is not distinct from actor)
    or (actor_role = 'influencer' and r.influencer_id = actor)
  ) then
    raise exception 'Request unavailable';
  end if;
  if r.status is distinct from p_status or (p_updated_at is not null and r.updated_at <> p_updated_at) or
    (p_action = 'assign' and r.assigned_editor_id is distinct from p_current_editor) then
    raise exception 'The request changed. Refresh and try again.';
  end if;
  if length(note) > 4000 then raise exception 'Keep the note to 4,000 characters.'; end if;

  select * into latest from public.deliveries where request_id = p_id order by version desc limit 1;
  next_status := r.status;
  next_editor := r.assigned_editor_id;

  case p_action
    when 'assign' then
      if actor_role <> 'admin' or r.status in ('completed', 'cancelled')
        or (p_unassigned_only and (r.assigned_editor_id is not null or p_editor is distinct from actor))
        or not exists (select 1 from public.profiles
          where id = p_editor and role in ('admin', 'editor') and is_active for share) then
        raise exception 'Choose an active editor for an open request.';
      end if;
      next_editor := p_editor;
      if r.status = 'submitted' then next_status := 'assigned'; end if;
    when 'start' then
      if actor_role not in ('admin', 'editor') or r.status not in ('assigned', 'revision_requested')
        or not exists (select 1 from public.profiles where id = r.assigned_editor_id
          and is_active and role in ('admin', 'editor') for share) then
        raise exception 'Assign an active editor before starting work.';
      end if;
      next_status := 'in_progress';
    when 'deliver' then
      if actor_role not in ('admin', 'editor') or r.status <> 'in_progress'
        or not exists (select 1 from public.profiles where id = r.assigned_editor_id
          and is_active and role in ('admin', 'editor') for share) then
        raise exception 'Start editing with an active assignee before delivering a cut.';
      end if;
      if p_link is null or length(p_link) > 4096 or p_link !~* '^https://(drive|docs)\.google\.com/' then
        raise exception 'Enter a Google Drive link for the finished cut.';
      end if;
      insert into public.deliveries (request_id, editor_id, version, final_drive_link, notes)
      values (p_id, actor, coalesce(latest.version, 0) + 1, p_link, note);
      next_status := 'delivered';
    when 'approve', 'revise' then
      if actor_role <> 'influencer' or r.status <> 'delivered' or latest.id is null
        or latest.id is distinct from p_version then
        raise exception 'Only the creator can review the current delivered cut.';
      end if;
      if p_action = 'revise' then
        if note is null then raise exception 'Describe what should change.'; end if;
        insert into public.request_comments (request_id, author_id, body) values (p_id, actor, note);
        next_status := 'revision_requested';
      else
        next_status := 'completed';
      end if;
    when 'cancel' then
      if not ((actor_role = 'admin' and r.status not in ('completed', 'cancelled'))
        or (actor_role = 'influencer' and r.status = 'submitted')) or note is null then
        raise exception 'An eligible request and a cancellation reason are required.';
      end if;
      next_status := 'cancelled';
    when 'reopen' then
      if actor_role <> 'admin' or r.status not in ('completed', 'cancelled') or note is null then
        raise exception 'Only an admin can reopen a closed request, with a reason.';
      end if;
      if exists (select 1 from public.profiles where id = next_editor
          and is_active and role in ('admin', 'editor') for share) then
        next_status := 'assigned';
      else
        next_editor := null;
        next_status := 'submitted';
      end if;
    else
      raise exception 'Unknown request action';
  end case;

  if (next_status, next_editor) is distinct from (r.status, r.assigned_editor_id) then
    update public.video_requests set status = next_status, assigned_editor_id = next_editor,
      updated_at = clock_timestamp() where id = p_id;
    insert into private.audit_events (actor_id, event, target_id, details)
    values (actor, 'request.' || p_action, p_id, jsonb_strip_nulls(jsonb_build_object(
      'from', r.status, 'to', next_status, 'previous_editor', r.assigned_editor_id,
      'editor', next_editor, 'reviewed_version', p_version,
      'reason', case when p_action in ('cancel', 'reopen') then note end)));
  end if;
end;
$$;

revoke all on function public.advance_request(uuid, text, public.request_status, uuid, uuid, text, text, boolean, uuid, timestamptz)
  from public, anon, authenticated;
grant execute on function public.advance_request(uuid, text, public.request_status, uuid, uuid, text, text, boolean, uuid, timestamptz)
  to authenticated;

create index video_requests_editor_created_idx
  on public.video_requests (assigned_editor_id, created_at desc, id desc)
  where assigned_editor_id is not null;
create index video_requests_created_idx on public.video_requests (created_at desc, id desc);
create index comments_request_page_idx on public.request_comments (request_id, created_at desc, id desc);
create index history_request_page_idx on public.status_history (request_id, changed_at desc, id desc);
