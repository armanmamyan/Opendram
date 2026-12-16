alter table opendram.evidence add column staging_expires_at timestamptz;

create table opendram.recoveries (
  user_id uuid primary key references opendram.members(user_id),
  token_digest text not null,
  expires_at timestamptz not null
);

create table opendram.auth_attempts (
  key text primary key,
  window_at timestamptz not null,
  attempts integer not null
);

create table opendram.encrypted_secrets (
  ref text primary key,
  value bytea not null
);

create schema opendram_auth;
revoke all on schema opendram_auth from public;

-- Better Auth 1.7 credential and database session schema. IDs are UUID strings.
create table opendram_auth."user" (
  id text primary key,
  name text not null,
  email text not null unique,
  "emailVerified" boolean not null default false,
  image text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);

create table opendram_auth.account (
  id text primary key,
  "accountId" text not null,
  "providerId" text not null,
  "userId" text not null references opendram_auth."user"(id) on delete cascade,
  "accessToken" text,
  "refreshToken" text,
  "idToken" text,
  "accessTokenExpiresAt" timestamptz,
  "refreshTokenExpiresAt" timestamptz,
  scope text,
  password text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  unique ("userId", "providerId")
);

create table opendram_auth.session (
  id text primary key,
  "expiresAt" timestamptz not null,
  token text not null unique,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  "ipAddress" text,
  "userAgent" text,
  "userId" text not null references opendram_auth."user"(id) on delete cascade
);
create index opendram_session_user on opendram_auth.session ("userId");

create table opendram_auth.verification (
  id text primary key,
  identifier text not null,
  value text not null,
  "expiresAt" timestamptz not null,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);
create index opendram_verification_identifier on opendram_auth.verification (identifier);
