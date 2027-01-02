-- Disposable fixture only. Existing matrix tests run before adding these mock
-- columns representing the production Discovery record.
alter table public.anthos_discovery_pilots add column stage integer not null default 0,add column assignment jsonb,add column progress jsonb;
