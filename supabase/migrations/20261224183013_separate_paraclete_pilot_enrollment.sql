-- Preserve existing Discovery enrollments and give every couple one independent active pilot of each kind.
alter table public.anthos_discovery_pilots
  add column pilot_kind text not null default 'discovery',
  alter column survey_revision drop not null,
  add constraint anthos_discovery_pilots_kind_check check (
    (pilot_kind = 'discovery' and survey_revision is not null)
    or (pilot_kind = 'paraclete' and survey_revision is null and petal_slug = 'paraclete')
  );
create unique index anthos_discovery_pilot_one_active_kind
  on public.anthos_discovery_pilots(group_id, pilot_kind) where retired_at is null;
drop index public.anthos_discovery_pilot_one_active;
-- No customer rows, tokens, responses or RLS/grants are changed.
