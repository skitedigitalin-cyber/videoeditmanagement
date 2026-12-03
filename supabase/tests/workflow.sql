-- Run on a disposable database after all migrations. The fixtures roll back.
begin;

create function pg_temp.check_rule(passed boolean, description text)
returns void language plpgsql as $$
begin
  if passed is distinct from true then raise exception 'Failed: %', description; end if;
end;
$$;

create function pg_temp.must_reject(statement text, expected text)
returns void language plpgsql as $$
begin
  begin
    execute statement;
  exception when others then
    if sqlerrm like expected then return; end if;
    raise;
  end;
  raise exception 'Expected operation to fail: %', statement;
end;
$$;

create function pg_temp.use_session(user_id uuid)
returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', user_id::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', user_id, 'session_id', user_id)::text, true);
end;
$$;

insert into auth.users (id, email, raw_app_meta_data)
values ('10000000-0000-0000-0000-000000000001', 'wf-admin@example.test', '{"role":"admin"}'),
       ('10000000-0000-0000-0000-000000000002', 'wf-editor@example.test', '{"role":"editor"}'),
       ('10000000-0000-0000-0000-000000000003', 'wf-creator@example.test', '{"role":"influencer"}'),
       ('10000000-0000-0000-0000-000000000004', 'wf-other@example.test', '{"role":"influencer"}');
insert into auth.sessions (id, user_id, created_at)
select id, id, now() from auth.users where email like 'wf-%@example.test';

update public.profiles set must_change_password = false
where id in ('10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002',
  '10000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000004');

select pg_temp.must_reject($q$insert into auth.users (id, email, raw_app_meta_data) values
  ('10000000-0000-0000-0000-000000000005', 'wf-invalid@example.test',
   '{"role":"editor","studio_created_by":"10000000-0000-0000-0000-000000000002"}')$q$,
  'Only an active admin%');

insert into public.video_requests (id, influencer_id, title, raw_drive_link)
values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003',
  'Workflow test', 'https://drive.google.com/raw');

set local role authenticated;
select pg_temp.use_session('10000000-0000-0000-0000-000000000002');
select pg_temp.check_rule(not exists (select 1 from public.video_requests
  where id = '20000000-0000-0000-0000-000000000001'), 'editor cannot see unassigned work');

select pg_temp.use_session('10000000-0000-0000-0000-000000000001');
select pg_temp.must_reject($q$update public.video_requests set status = 'completed'
  where id = '20000000-0000-0000-0000-000000000001'$q$, 'permission denied%');
select pg_temp.must_reject($q$select public.advance_request(
  '20000000-0000-0000-0000-000000000001', 'deliver', 'submitted',
  p_link => 'https://drive.google.com/cut')$q$, 'Start editing%');
select public.advance_request('20000000-0000-0000-0000-000000000001', 'assign', 'submitted',
  p_editor => '10000000-0000-0000-0000-000000000001', p_unassigned_only => true);
select public.advance_request('20000000-0000-0000-0000-000000000001', 'assign', 'assigned',
  p_editor => '10000000-0000-0000-0000-000000000002',
  p_current_editor => '10000000-0000-0000-0000-000000000001');

select pg_temp.use_session('10000000-0000-0000-0000-000000000002');
select public.advance_request('20000000-0000-0000-0000-000000000001', 'start', 'assigned');
select pg_temp.must_reject($q$select public.advance_request(
  '20000000-0000-0000-0000-000000000001', 'deliver', 'in_progress')$q$, 'Enter a Google Drive link%');
select public.advance_request('20000000-0000-0000-0000-000000000001', 'deliver', 'in_progress',
  p_link => 'https://drive.google.com/cut-v1');
select pg_temp.must_reject($q$select public.advance_request(
  '20000000-0000-0000-0000-000000000001', 'deliver', 'in_progress',
  p_link => 'https://drive.google.com/cut-v1')$q$, 'The request changed%');
select pg_temp.check_rule((select status = 'delivered' from public.video_requests
  where id = '20000000-0000-0000-0000-000000000001'), 'delivery changed the status');

select pg_temp.use_session('10000000-0000-0000-0000-000000000004');
select pg_temp.check_rule(not exists (select 1 from public.deliveries
  where request_id = '20000000-0000-0000-0000-000000000001'), 'another creator cannot see the cut');

select pg_temp.use_session('10000000-0000-0000-0000-000000000003');
select pg_temp.must_reject($q$select public.advance_request(
  '20000000-0000-0000-0000-000000000001', 'revise', 'delivered',
  p_version => '30000000-0000-0000-0000-000000000001', p_note => 'Stale feedback')$q$, 'Only the creator%');
select public.advance_request('20000000-0000-0000-0000-000000000001', 'revise', 'delivered',
  p_version => (select id from public.deliveries where request_id = '20000000-0000-0000-0000-000000000001'),
  p_note => 'Trim the intro.');
select pg_temp.check_rule((select count(*) = 1 and min(body) = 'Trim the intro.' from public.request_comments
  where request_id = '20000000-0000-0000-0000-000000000001'), 'only accepted feedback was saved');

select pg_temp.use_session('10000000-0000-0000-0000-000000000002');
select public.advance_request('20000000-0000-0000-0000-000000000001', 'start', 'revision_requested');
select public.advance_request('20000000-0000-0000-0000-000000000001', 'deliver', 'in_progress',
  p_link => 'https://drive.google.com/cut-v2');
select pg_temp.use_session('10000000-0000-0000-0000-000000000003');
select public.advance_request('20000000-0000-0000-0000-000000000001', 'approve', 'delivered',
  p_version => (select id from public.deliveries where request_id = '20000000-0000-0000-0000-000000000001' and version = 2));
select pg_temp.check_rule((select status = 'completed' from public.video_requests
  where id = '20000000-0000-0000-0000-000000000001'), 'creator approved v2');
select pg_temp.use_session('10000000-0000-0000-0000-000000000001');
select pg_temp.must_reject($q$select public.advance_request(
  '20000000-0000-0000-0000-000000000001', 'deliver', 'completed',
  p_link => 'https://drive.google.com/cut-v3')$q$, 'Start editing%');
select public.advance_request('20000000-0000-0000-0000-000000000001', 'reopen', 'completed',
  p_note => 'Creator asked for a new edit.');
select pg_temp.check_rule((select status = 'assigned' from public.video_requests
  where id = '20000000-0000-0000-0000-000000000001'), 'explicit reopen restores editing flow');

reset role;
select pg_temp.must_reject($q$update auth.users set banned_until = now() + interval '1 day'
  where id = '10000000-0000-0000-0000-000000000001'$q$, 'Keep at least one active admin%');
update auth.users set email = 'wf-new-editor@example.test',
  raw_app_meta_data = raw_app_meta_data || '{
    "studio_change":{"operation":"edit","actor":"10000000-0000-0000-0000-000000000001",
      "name":"Renamed Editor","phone":"5551234567","email_changed":true}
  }'::jsonb where id = '10000000-0000-0000-0000-000000000002';
select pg_temp.check_rule((select email = 'wf-new-editor@example.test' and full_name = 'Renamed Editor'
  and phone = '5551234567' from public.profiles where id = '10000000-0000-0000-0000-000000000002'),
  'account changes match Auth');
select pg_temp.check_rule(not exists (select 1 from auth.sessions
  where user_id = '10000000-0000-0000-0000-000000000002'), 'email change invalidated the old session');

update auth.users set raw_app_meta_data = raw_app_meta_data || '{
  "studio_change":{"operation":"reset","actor":"10000000-0000-0000-0000-000000000001"}
}'::jsonb where id = '10000000-0000-0000-0000-000000000002';
insert into auth.sessions (id, user_id, created_at)
values ('10000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', now());
set local role authenticated;
select pg_temp.use_session('10000000-0000-0000-0000-000000000002');
select pg_temp.check_rule(not exists (select 1 from public.video_requests
  where id = '20000000-0000-0000-0000-000000000001'), 'temporary credentials cannot access workflow data');
reset role;
update auth.users set encrypted_password = 'test-new-hash'
where id = '10000000-0000-0000-0000-000000000002';
set local role authenticated;
select pg_temp.check_rule(exists (select 1 from public.video_requests
  where id = '20000000-0000-0000-0000-000000000001'), 'a password change unlocks assigned work');

select pg_temp.must_reject($q$select public.delete_request(
  '20000000-0000-0000-0000-000000000001', 1)$q$, 'Only an active admin%');
select pg_temp.use_session('10000000-0000-0000-0000-000000000001');
select pg_temp.must_reject($q$select public.delete_request(
  '20000000-0000-0000-0000-000000000001', -1)$q$, 'Task confirmation%');
select pg_temp.must_reject($q$select public.delete_request(
  '20000000-0000-0000-0000-000000000001',
  (select number from public.video_requests where id = '20000000-0000-0000-0000-000000000001'))$q$,
  'Cancel or complete%');
select pg_temp.must_reject($q$select public.archive_request(
  '20000000-0000-0000-0000-000000000001')$q$, 'Complete or cancel%');
select public.advance_request('20000000-0000-0000-0000-000000000001', 'cancel', 'assigned',
  p_note => 'No further work required.');
select public.archive_request('20000000-0000-0000-0000-000000000001');
select pg_temp.check_rule((select archived_at is not null from public.video_requests
  where id = '20000000-0000-0000-0000-000000000001'), 'cancelled task archived');
select pg_temp.must_reject($q$select public.advance_request(
  '20000000-0000-0000-0000-000000000001', 'reopen', 'cancelled', p_note => 'Try again')$q$,
  'Restore the task%');
select public.archive_request('20000000-0000-0000-0000-000000000001', true);
select pg_temp.check_rule((select archived_at is null from public.video_requests
  where id = '20000000-0000-0000-0000-000000000001'), 'archived task restored');
select public.archive_request('20000000-0000-0000-0000-000000000001');
select public.delete_request('20000000-0000-0000-0000-000000000001',
  (select number from public.video_requests where id = '20000000-0000-0000-0000-000000000001'));
select pg_temp.check_rule(not exists (select 1 from public.video_requests
  where id = '20000000-0000-0000-0000-000000000001'), 'task removed');
reset role;
select pg_temp.check_rule(not exists (select 1 from public.deliveries
  where request_id = '20000000-0000-0000-0000-000000000001'), 'delivery records removed');
select pg_temp.check_rule(not exists (select 1 from public.request_comments
  where request_id = '20000000-0000-0000-0000-000000000001'), 'comments removed');
select pg_temp.check_rule(not exists (select 1 from public.status_history
  where request_id = '20000000-0000-0000-0000-000000000001'), 'history removed');
select pg_temp.check_rule(exists (select 1 from private.audit_events
  where target_id = '20000000-0000-0000-0000-000000000001' and event = 'request.delete'),
  'deletion audit retained');
rollback;
