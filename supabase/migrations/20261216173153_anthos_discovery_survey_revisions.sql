create table public.anthos_discovery_survey_revisions (
 petal_slug text not null references public.anthos_petals(slug),
 revision integer not null check (revision > 0),
 draft jsonb not null check (jsonb_typeof(draft)='object' and octet_length(draft::text)<=60000),
 editorial_checks jsonb not null default '[]'::jsonb check (jsonb_typeof(editorial_checks)='array' and jsonb_array_length(editorial_checks)<=6),
 created_at timestamptz not null default now(),
 primary key (petal_slug,revision)
);
alter table public.anthos_discovery_survey_revisions enable row level security;
revoke all on public.anthos_discovery_survey_revisions from public, anon, authenticated, service_role;
grant select,insert on public.anthos_discovery_survey_revisions to service_role;
comment on table public.anthos_discovery_survey_revisions is 'Admin-only append-only editorial survey drafts; no customer answers, no publication or consent implied.';
