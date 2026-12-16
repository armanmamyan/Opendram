create extension if not exists supabase_vault with schema vault;

create schema if not exists opendram;

revoke all on schema opendram from public, anon, authenticated;

create table opendram.workspace (
  singleton boolean primary key default true check (singleton),
  id uuid not null unique default gen_random_uuid(),
  name text not null check (length(name) between 1 and 120),
  seat_limit integer not null check (seat_limit > 0),
  revision bigint not null default 0,
  initialized boolean not null default false
);

create table opendram.members (
  user_id uuid primary key,
  email text not null unique check (email = lower(email)),
  role text not null check (role in ('owner', 'compliance', 'operator')),
  active boolean not null default true,
  session_after timestamptz
);

create table opendram.invites (
  id uuid primary key,
  user_id uuid not null,
  email text not null check (email = lower(email)),
  role text not null check (role in ('owner', 'compliance', 'operator')),
  claim_digest text not null,
  expires_at timestamptz not null,
  created_by uuid,
  resolved_at timestamptz,
  accepted_session uuid
);
create unique index opendram_pending_email on opendram.invites (email)
  where resolved_at is null;

create table opendram.activity (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  actor uuid,
  action text not null,
  target uuid
);

-- File-shaped ledger records preserve the local engine's canonical encodings.
-- Attachment bodies belong in the private Storage bucket, outside these rows.
create table opendram.vault_records (
  name text primary key,
  content text not null
);

create table opendram.requests (
  request_id uuid primary key,
  actor uuid not null,
  fingerprint text not null,
  result jsonb not null,
  created_at timestamptz not null default now()
);

alter table opendram.workspace enable row level security;
alter table opendram.members enable row level security;
alter table opendram.invites enable row level security;
alter table opendram.activity enable row level security;
alter table opendram.vault_records enable row level security;
alter table opendram.requests enable row level security;

insert into storage.buckets (id, name, public)
values ('opendram-evidence', 'opendram-evidence', false);

create table opendram.evidence (
  object_id uuid primary key,
  subject_id text not null,
  file_id text unique,
  uploaded_by uuid not null,
  state text not null default 'pending' check (state in ('pending', 'ready', 'removed')),
  created_at timestamptz not null default now()
);
alter table opendram.evidence enable row level security;

create function public.opendram_evidence_allowed(object_name text, mode text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from opendram.evidence e
    join opendram.members m on m.user_id = auth.uid() and m.active
    join auth.sessions s on s.user_id = m.user_id
      and s.id::text = auth.jwt()->>'session_id'
      and (m.session_after is null or s.created_at >= m.session_after)
    where e.object_id::text = object_name
      and (
        (mode = 'read' and e.state = 'ready' and m.role in ('owner', 'compliance'))
        or (mode = 'upload' and e.state = 'pending' and e.uploaded_by = m.user_id
          and e.created_at > now() - interval '1 hour')
      )
  );
$$;
revoke all on function public.opendram_evidence_allowed(text, text) from public, anon;
grant execute on function public.opendram_evidence_allowed(text, text) to authenticated;

create policy opendram_evidence_read on storage.objects for select to authenticated
using (
  bucket_id = 'opendram-evidence'
  and storage.allow_any_operation(array['object.get_authenticated', 'object.get_authenticated_info'])
  and public.opendram_evidence_allowed(name, 'read')
);

create policy opendram_evidence_insert on storage.objects for insert to authenticated
with check (bucket_id = 'opendram-evidence' and public.opendram_evidence_allowed(name, 'upload'));

create table opendram.imports (
  id uuid primary key default gen_random_uuid(),
  manifest text not null unique,
  state text not null default 'staged' check (state in ('staged', 'complete')),
  expected_count integer not null check (expected_count > 0),
  created_at timestamptz not null default now()
);

create table opendram.import_records (
  import_id uuid not null references opendram.imports(id) on delete cascade,
  name text not null,
  content text not null,
  primary key (import_id, name)
);

alter table opendram.evidence add column import_id uuid references opendram.imports(id);
alter table opendram.evidence drop constraint evidence_state_check;
alter table opendram.evidence add check (state in ('pending', 'ready', 'removed', 'staged'));
alter table opendram.imports enable row level security;
alter table opendram.import_records enable row level security;
