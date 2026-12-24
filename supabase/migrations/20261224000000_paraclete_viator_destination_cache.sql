-- Shared Viator geographic taxonomy, never contains couple data or API credentials.
create table if not exists public.anthos_viator_destination_cache (
 id text primary key check (id in ('production','sandbox')),
 destinations jsonb not null default '[]'::jsonb check (jsonb_typeof(destinations) = 'array'),
 refreshed_at timestamptz,
 refresh_until timestamptz
);
alter table public.anthos_viator_destination_cache enable row level security;
revoke all on public.anthos_viator_destination_cache from public, anon, authenticated;
grant select, insert, update on public.anthos_viator_destination_cache to service_role;
insert into public.anthos_viator_destination_cache (id) values ('production'),('sandbox') on conflict do nothing;
