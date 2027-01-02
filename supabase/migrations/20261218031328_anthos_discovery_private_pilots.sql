create table public.anthos_discovery_pilots (
 id uuid primary key default gen_random_uuid(),
 group_id uuid not null,
 petal_slug text not null,
 survey_revision integer not null,
 survey jsonb not null,
 customer_ids uuid[] not null check (cardinality(customer_ids)=2 and customer_ids[1]<>customer_ids[2]),
 names text[] not null check (cardinality(names)=2),
 token_a_hash text not null unique check (token_a_hash ~ '^[a-f0-9]{64}$'),
 token_b_hash text not null unique check (token_b_hash ~ '^[a-f0-9]{64}$' and token_a_hash<>token_b_hash),
 responses jsonb not null default '[null,null]' check (jsonb_typeof(responses)='array' and jsonb_array_length(responses)=2),
 progress jsonb not null default '[{"shared":0,"solo":0},{"shared":0,"solo":0}]',
 assignment jsonb,
 planning jsonb,
 stage smallint not null default 0 check(stage between 0 and 3),
 revision integer not null default 1 check(revision>0),
 delivery jsonb not null default '["pending","pending"]',
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '14 days',
 retired_at timestamptz,
 foreign key(petal_slug,survey_revision) references public.anthos_discovery_survey_revisions(petal_slug,revision)
);
create unique index anthos_discovery_pilot_one_active on public.anthos_discovery_pilots(group_id) where retired_at is null;
alter table public.anthos_discovery_pilots enable row level security;
revoke all on public.anthos_discovery_pilots from public, anon, authenticated, service_role;
grant select,insert,update on public.anthos_discovery_pilots to service_role;