begin;
create table public.anthos_comic_pilots (
 id uuid primary key, workspace_id uuid not null references public.anthos_comic_workspaces(id), workspace_revision integer not null,
 group_id uuid not null, snapshot jsonb not null, members jsonb not null,
 husband_token_hash text not null unique, wife_token_hash text not null unique,
 revision integer not null default 1, created_at timestamptz not null default now(), expires_at timestamptz not null, activated_at timestamptz, retired_at timestamptz,
 check(husband_token_hash<>wife_token_hash),check(jsonb_typeof(snapshot)='object'),check(jsonb_typeof(members)='array' and jsonb_array_length(members)=2)
);
create unique index comic_pilot_active_group on public.anthos_comic_pilots(group_id) where retired_at is null;
alter table public.anthos_comic_pilots enable row level security;
revoke all on public.anthos_comic_pilots from public,anon,authenticated;
grant select,insert,update on public.anthos_comic_pilots to service_role;
create table public.anthos_comic_pilot_events(provider_event_id text primary key,pilot_id uuid not null references public.anthos_comic_pilots(id),created_at timestamptz not null default now());
alter table public.anthos_comic_pilot_events enable row level security;
revoke all on public.anthos_comic_pilot_events from public,anon,authenticated;
grant select,insert on public.anthos_comic_pilot_events to service_role;
commit;
