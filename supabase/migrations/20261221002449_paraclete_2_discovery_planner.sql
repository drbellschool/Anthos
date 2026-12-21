-- Permanent, additive state for the existing token-authenticated Discovery pilot.
alter table public.anthos_discovery_pilots
 add column if not exists paraclete jsonb not null default '{}'::jsonb
 check (jsonb_typeof(paraclete)='object');
-- The table already has RLS and service-role-only privileges. No new client grants.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('anthos-adventure-memories','anthos-adventure-memories',false,220000,array['image/jpeg'])
on conflict (id) do nothing;
