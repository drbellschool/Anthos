-- Additive extension: preserve existing submissions, episode snapshots and progress.
alter table public.anthos_discovery_pilots
 add column drafts jsonb not null default '[null,null]' check(jsonb_typeof(drafts)='array' and jsonb_array_length(drafts)=2),
 add column reveal_notice jsonb not null default '["waiting","waiting"]' check(jsonb_typeof(reveal_notice)='array' and jsonb_array_length(reveal_notice)=2),
 add column plan_choices jsonb not null default '[{"tasks":{},"date":null},{"tasks":{},"date":null}]' check(jsonb_typeof(plan_choices)='array' and jsonb_array_length(plan_choices)=2);
-- Do not send a retroactive "answers ready" message for a reveal that has already happened.
update public.anthos_discovery_pilots set reveal_notice='["existing","existing"]'
 where stage>0 and responses->0->>'consent'='true' and responses->1->>'consent'='true';
create index anthos_discovery_notice_pending_idx on public.anthos_discovery_pilots(created_at)
 where retired_at is null and reveal_notice @> '["pending"]'::jsonb;
