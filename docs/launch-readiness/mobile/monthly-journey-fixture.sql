-- Applied after the existing account regression matrix in disposable PostgreSQL.
alter table public.anthos_discovery_pilots add column revision integer not null default 1;
alter table public.anthos_discovery_pilots add column created_at timestamptz not null default clock_timestamp()-interval '2 days';
update anthos_mobile_private.pair_links set consent_a=now(),consent_b=now() where group_id='10000000-0000-0000-0000-000000000001';
update anthos_mobile_private.sessions set revoked_at=null where token_hash=repeat('d',64);
