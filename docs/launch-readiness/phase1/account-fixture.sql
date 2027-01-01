-- Disposable CI only: minimal current-schema-compatible auth-role fixture.
-- Not a migration; no production connections or credentials.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create table auth.users(id uuid primary key,email text not null,email_confirmed_at timestamptz,
 is_anonymous boolean not null default false,deleted_at timestamptz,banned_until timestamptz);
create table auth.sessions(id uuid primary key,user_id uuid not null references auth.users(id),not_after timestamptz);
create function auth.jwt() returns jsonb language sql stable as $$
 select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb
$$;
create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
grant usage on schema auth to authenticated,anon;
grant execute on function auth.jwt(),auth.uid() to authenticated,anon;
create table public.participants(user_id uuid primary key references auth.users(id) on delete cascade,display_name text not null,
 birth_date date,created_at timestamptz default now());
create table public.couples(id uuid primary key default gen_random_uuid(),wedding_date date,status text not null default 'pending',created_at timestamptz default now());
create table public.couple_members(couple_id uuid not null references couples(id) on delete cascade,user_id uuid not null references participants(user_id) on delete cascade,
 status text not null default 'invited',joined_at timestamptz default now(),primary key(couple_id,user_id));
create unique index one_accepted_couple_per_user on public.couple_members(user_id) where status='accepted';
create table public.deep_dive_progress(id uuid primary key default gen_random_uuid(),participant_id uuid references participants(user_id),story_key text,chapter int,completed int);
create table public.partner_shares(id uuid primary key default gen_random_uuid(),couple_id uuid references couples(id),sender_id uuid references participants(user_id),
 recipient_id uuid references participants(user_id),item_reference uuid);
alter table public.participants enable row level security;
alter table public.couples enable row level security;
alter table public.couple_members enable row level security;
alter table public.deep_dive_progress enable row level security;
alter table public.partner_shares enable row level security;
grant all on public.participants,public.couples,public.couple_members,public.deep_dive_progress,public.partner_shares to service_role;

insert into auth.users(id,email,email_confirmed_at,is_anonymous)
 select ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'qa'||n||'@example.test',case when n=5 then null else now() end,n=6
 from generate_series(1,8) n;
insert into auth.sessions(id,user_id,not_after)
 select ('11111111-1111-4111-8111-'||lpad(n::text,12,'0'))::uuid,
        ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,
        case when n=7 then now()-interval '1 day' else now()+interval '1 day' end
 from generate_series(1,8) n;
