-- Skite Studio: initial schema
-- Run once in Supabase → SQL Editor (or `supabase db push`).
--
-- Design notes
-- * Videos never live here. We only store Google Drive links + the workflow around them.
-- * Security lives in the database (Row Level Security), not in the UI. Even if someone
--   calls the Supabase API directly with their own token, they can only touch their rows.
-- * Business rules that must never be skipped (who may change status, version numbers,
--   history) are triggers, so every client gets the same rules for free.

-- ─────────────────────────────────────────────────────────────
-- Types
-- ─────────────────────────────────────────────────────────────
create type public.user_role as enum ('admin', 'influencer');

create type public.request_status as enum (
  'submitted',          -- creator filed it, nobody picked it up yet
  'assigned',           -- an editor owns it
  'in_progress',        -- editor is cutting
  'delivered',          -- a version is ready for the creator to review
  'revision_requested', -- creator asked for changes
  'completed',          -- creator approved, done
  'cancelled'           -- stopped; kept for history, never deleted
);

-- ─────────────────────────────────────────────────────────────
-- Tables
-- ─────────────────────────────────────────────────────────────

-- One row per login. Created automatically by a trigger when an admin creates the auth user.
create table public.profiles (
  id                   uuid primary key references auth.users (id) on delete cascade,
  full_name            text not null check (length(trim(full_name)) between 1 and 120),
  email                text not null,
  phone                text check (phone is null or length(phone) <= 20),
  role                 public.user_role not null default 'influencer',
  is_active            boolean not null default true,
  -- Admin hands out a temporary password, so the user must pick their own on first login.
  must_change_password boolean not null default true,
  created_at           timestamptz not null default now()
);

create table public.video_requests (
  id                 uuid primary key default gen_random_uuid(),
  -- Short human handle shown everywhere as SK-0142. Easier to say on a call than a uuid.
  number             bigint generated always as identity unique,
  influencer_id      uuid not null references public.profiles (id),
  assigned_editor_id uuid references public.profiles (id),
  title              text not null check (length(trim(title)) between 1 and 150),
  description        text check (length(description) <= 4000),
  raw_drive_link     text not null check (raw_drive_link ~* '^https://(drive|docs)\.google\.com/'),
  platform           text check (length(platform) <= 40),       -- Instagram Reel, YouTube, Shorts…
  aspect_ratio       text check (length(aspect_ratio) <= 10),   -- 9:16, 16:9, 1:1
  target_duration    text check (length(target_duration) <= 40),-- "30–45 s"
  style_notes        text check (length(style_notes) <= 4000),  -- music, captions, references
  reference_links    text check (length(reference_links) <= 2000),
  deadline           date,
  status             public.request_status not null default 'submitted',
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

-- Every delivered cut is kept (v1, v2 after a revision…), never overwritten.
create table public.deliveries (
  id               uuid primary key default gen_random_uuid(),
  request_id       uuid not null references public.video_requests (id) on delete cascade,
  editor_id        uuid not null references public.profiles (id),
  version          int  not null,
  final_drive_link text not null check (final_drive_link ~* '^https://(drive|docs)\.google\.com/'),
  notes            text check (length(notes) <= 2000),
  created_at       timestamptz not null default now(),
  unique (request_id, version)
);

-- Conversation on a request: briefs, revision feedback, questions.
create table public.request_comments (
  id         uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.video_requests (id) on delete cascade,
  author_id  uuid not null references public.profiles (id),
  body       text not null check (length(trim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);

-- Audit trail of status changes, written only by a trigger.
create table public.status_history (
  id          bigint generated always as identity primary key,
  request_id  uuid not null references public.video_requests (id) on delete cascade,
  from_status public.request_status,
  to_status   public.request_status not null,
  changed_by  uuid references public.profiles (id),
  changed_at  timestamptz not null default now()
);

-- ─────────────────────────────────────────────────────────────
-- Indexes: match the real queries (my requests, queue by status, per-request children)
-- ─────────────────────────────────────────────────────────────
create index video_requests_influencer_idx on public.video_requests (influencer_id, created_at desc);
create index video_requests_status_idx     on public.video_requests (status, created_at desc);
create index video_requests_editor_idx     on public.video_requests (assigned_editor_id) where assigned_editor_id is not null;
create index deliveries_request_idx        on public.deliveries (request_id, version desc);
create index comments_request_idx          on public.request_comments (request_id, created_at);
create index history_request_idx           on public.status_history (request_id, changed_at);
create index deliveries_editor_idx         on public.deliveries (editor_id);
create index comments_author_idx           on public.request_comments (author_id);

-- ─────────────────────────────────────────────────────────────
-- Helpers used by policies
-- security definer so they can read profiles without tripping profiles' own RLS (no recursion).
-- ─────────────────────────────────────────────────────────────
create function public.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and is_active
  );
$$;

create function public.owns_request(req_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.video_requests
    where id = req_id and influencer_id = auth.uid()
  );
$$;

-- ─────────────────────────────────────────────────────────────
-- Profile creation: when an admin creates an auth user, make the profile in the same transaction.
-- Role comes from app_metadata, which only the service-role key can set, so a user can never
-- sign themselves up as admin even if public sign-ups were turned on by mistake.
-- ─────────────────────────────────────────────────────────────
create function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name, phone, role)
  values (
    new.id,
    new.email,
    coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(new.email, '@', 1)),
    nullif(new.raw_user_meta_data ->> 'phone', ''),
    coalesce((new.raw_app_meta_data ->> 'role')::public.user_role, 'influencer')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ─────────────────────────────────────────────────────────────
-- Request rules: what an influencer may change, and auto status on assignment.
-- Admins (editors) may do anything; influencers only a few safe moves.
-- ─────────────────────────────────────────────────────────────
create function public.guard_request_update()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.updated_at := now();

  -- Service-role calls (no logged-in user) are trusted server code.
  if auth.uid() is null then
    return new;
  end if;

  if public.is_admin() then
    -- Only editors can be assigned.
    if new.assigned_editor_id is not null
       and new.assigned_editor_id is distinct from old.assigned_editor_id
       and not exists (select 1 from public.profiles
                       where id = new.assigned_editor_id and role = 'admin' and is_active) then
      raise exception 'Requests can only be assigned to an active editor';
    end if;
    -- Assigning a fresh request moves it out of the "nobody owns this" queue.
    if new.assigned_editor_id is not null and old.status = 'submitted' and new.status = 'submitted' then
      new.status := 'assigned';
    end if;
    return new;
  end if;

  -- From here on: the influencer who owns the row (RLS already checked ownership).
  if new.influencer_id <> old.influencer_id
     or new.assigned_editor_id is distinct from old.assigned_editor_id
     or new.number <> old.number
     or new.created_at <> old.created_at then
    raise exception 'Not allowed to change this field';
  end if;

  -- The brief is editable only until an editor picks it up; after that, talk in comments.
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

create trigger video_requests_guard
  before update on public.video_requests
  for each row execute function public.guard_request_update();

-- History row for every status change (including the first one on insert).
create function public.log_status_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.status_history (request_id, from_status, to_status, changed_by)
    values (new.id, case when tg_op = 'UPDATE' then old.status end, new.status, auth.uid());
  end if;
  return null;
end;
$$;

create trigger video_requests_history
  after insert or update of status on public.video_requests
  for each row execute function public.log_status_change();

-- Deliveries: number the version and flip the request to "delivered" in one go.
create function public.handle_new_delivery()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- Lock the parent row so two editors delivering at once can't both get the same version.
  perform 1 from public.video_requests where id = new.request_id for update;

  select coalesce(max(version), 0) + 1 into new.version
  from public.deliveries where request_id = new.request_id;

  update public.video_requests set status = 'delivered' where id = new.request_id;
  return new;
end;
$$;

create trigger deliveries_before_insert
  before insert on public.deliveries
  for each row execute function public.handle_new_delivery();

-- Dashboard counts in one round-trip. security invoker → RLS applies, so an influencer
-- only ever counts their own requests.
create function public.request_counts()
returns table (status public.request_status, total bigint)
language sql stable security invoker set search_path = ''
as $$
  select status, count(*) from public.video_requests group by status;
$$;

-- ─────────────────────────────────────────────────────────────
-- Row Level Security
-- (select auth.uid()) / (select public.is_admin()) are wrapped in a sub-select so Postgres
-- evaluates them once per query instead of once per row.
-- ─────────────────────────────────────────────────────────────
alter table public.profiles         enable row level security;
alter table public.video_requests   enable row level security;
alter table public.deliveries       enable row level security;
alter table public.request_comments enable row level security;
alter table public.status_history   enable row level security;

-- profiles: you see yourself; editors see everyone; everyone can see editors (to show "Editor: Arjun").
-- No insert/update/delete policies: profiles change only through the trigger or the server (service role).
create policy "profiles: read" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or role = 'admin' or (select public.is_admin()));

-- video_requests
create policy "requests: read own or all for editors" on public.video_requests for select to authenticated
  using (influencer_id = (select auth.uid()) or (select public.is_admin()));

create policy "requests: influencer creates own" on public.video_requests for insert to authenticated
  with check (
    influencer_id = (select auth.uid())
    and status = 'submitted'
    and assigned_editor_id is null
  );

create policy "requests: update own or all for editors" on public.video_requests for update to authenticated
  using (influencer_id = (select auth.uid()) or (select public.is_admin()))
  with check (influencer_id = (select auth.uid()) or (select public.is_admin()));
-- No delete policy: requests are cancelled, never deleted.

-- deliveries: editors add; creator of the request reads.
create policy "deliveries: read" on public.deliveries for select to authenticated
  using ((select public.is_admin()) or public.owns_request(request_id));

create policy "deliveries: editors add" on public.deliveries for insert to authenticated
  with check ((select public.is_admin()) and editor_id = (select auth.uid()));

-- comments: both sides of a request can read and write, as themselves.
create policy "comments: read" on public.request_comments for select to authenticated
  using ((select public.is_admin()) or public.owns_request(request_id));

create policy "comments: add" on public.request_comments for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and ((select public.is_admin()) or public.owns_request(request_id))
  );

-- history: read-only for both sides; rows come from the trigger.
create policy "history: read" on public.status_history for select to authenticated
  using ((select public.is_admin()) or public.owns_request(request_id));

-- Helper functions are for policies/triggers only; don't expose them as public RPCs
-- (except request_counts, which the dashboard calls).
revoke execute on function public.handle_new_user()       from public, anon, authenticated;
revoke execute on function public.guard_request_update()  from public, anon, authenticated;
revoke execute on function public.log_status_change()     from public, anon, authenticated;
revoke execute on function public.handle_new_delivery()   from public, anon, authenticated;
revoke execute on function public.request_counts()        from public, anon;
grant  execute on function public.request_counts()        to authenticated;
