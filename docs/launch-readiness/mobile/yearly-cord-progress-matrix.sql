-- Disposable CI only: actual source revisions, no production identities.
-- Prior fixture ended at withdrawn Discovery. Reassign fixture scripts in the
-- exact reversed B,A source order with valid seven chapter shape.
with e as (select jsonb_build_object('workspaceId','fixture','revision',1,'scriptPreview',true,'chapters',jsonb_agg(jsonb_build_object('day',day,'panels','[{},{},{},{},{},{}]'::jsonb) order by day)) ep from generate_series(1,7) day)
update public.anthos_discovery_pilots set expires_at=now()+interval '1 day',revision=revision+1,stage=1,responses='[{"consent":true},{"consent":true}]',progress='[{"shared":3,"solo":0},{"shared":5,"solo":0}]',assignment=jsonb_build_object('shared',e.ep,'solo',jsonb_build_array(e.ep,e.ep)) from e where pilot_kind='discovery';
do $$begin
 if not exists(select 1 from anthos_mobile_private.journey_preview_evidence where shared_a=5 and shared_b=3 and solo_a_digest is not null and solo_b_digest is not null) then raise exception 'source revision was not captured without a dashboard read';end if;
end$$;
set role service_role;
do $$declare r jsonb;j jsonb;begin
 r:=public.anthos_mobile_journey_action('journey-status',jsonb_build_object('sessionHash',repeat('e',64)));
 j:=r->'year'->'months'->0;
 if r->'year'->>'year' is distinct from left(r->>'monthKey',4) or j->'sharedPreview' is distinct from '{"done":3,"mine":3,"total":7}'::jsonb or j->'soloPreview' is distinct from '{"done":0,"total":7}'::jsonb or j->'milestones' is distinct from r->'shared' or j->'approvedSharedPages' is distinct from '{"done":0,"total":0}'::jsonb then raise exception 'wrong live year projection %',j;end if;
 if j::text like '%digest%' or j::text like '%workspace%' or j::text like '%solo_a%' or j::text like '%solo_b%' then raise exception 'raw details exposed';end if;
end$$;
reset role;
-- Both shared readers actually complete; B's solo=2 while A's solo=6.
update public.anthos_discovery_pilots set revision=revision+1,stage=2,progress='[{"shared":7,"solo":2},{"shared":7,"solo":6}]' where pilot_kind='discovery';
do $$begin if not exists(select 1 from anthos_mobile_private.journey_preview_evidence where shared_a=7 and shared_b=7 and solo_a=6 and solo_b=2) then raise exception 'missed completion before dashboard reload';end if;end$$;
set role service_role;
do $$declare r jsonb;j jsonb;begin
 r:=public.anthos_mobile_journey_action('journey-status',jsonb_build_object('sessionHash',repeat('e',64)));j:=r->'year'->'months'->0;
 if j->'sharedPreview' is distinct from '{"done":7,"mine":7,"total":7}'::jsonb or j->'soloPreview' is distinct from '{"done":2,"total":7}'::jsonb then raise exception 'incorrect own or shared projection %',j;end if;
end$$;
reset role;
-- Expired source cannot add unobserved positive progress; prior actual progress
-- remains. A later withdrawal invalidates the associated preview and milestone.
update public.anthos_discovery_pilots set expires_at=now()-interval '1 second',revision=revision+1,progress='[{"shared":7,"solo":7},{"shared":7,"solo":7}]' where pilot_kind='discovery';
set role service_role;
do $$declare j jsonb;begin
 j:=public.anthos_mobile_journey_action('journey-status',jsonb_build_object('sessionHash',repeat('e',64)))->'year'->'months'->0;
 if j->'soloPreview' is distinct from '{"done":2,"total":7}'::jsonb or j->'sharedPreview'->>'done' is distinct from '7' then raise exception 'expired source fabricated progress %',j;end if;
end$$;
reset role;
update public.anthos_discovery_pilots set revision=revision+1,responses='[{"consent":false},{"consent":true}]',stage=0,assignment=null where pilot_kind='discovery';
set role service_role;
do $$declare j jsonb;begin
 j:=public.anthos_mobile_journey_action('journey-status',jsonb_build_object('sessionHash',repeat('e',64)))->'year'->'months'->0;
 if j->'sharedPreview' is distinct from '{"done":0,"mine":0,"total":0}'::jsonb or j->'soloPreview' is distinct from '{"done":0,"total":0}'::jsonb then raise exception 'withdrawn progress counted';end if;
 -- Unlinked and unauthorized session rejection remains enforced in the same RPC.
 begin perform public.anthos_mobile_journey_action('journey-status',jsonb_build_object('sessionHash',repeat('f',64)));raise exception 'outsider annual projection';exception when invalid_parameter_value or insufficient_privilege then null;end;
end$$;
reset role;
do $$declare n int;begin
 select count(*) into n from anthos_mobile_private.journey_preview_evidence;
 perform 1; -- No browser-writable completion table.
 if has_table_privilege('anon','anthos_mobile_private.journey_preview_evidence','select') or has_table_privilege('authenticated','anthos_mobile_private.journey_preview_evidence','select') or has_table_privilege('service_role','anthos_mobile_private.journey_preview_evidence','insert') then raise exception 'ledger privilege incorrectly exposed';end if;
 raise notice 'PASS annual owning source snapshot, actual mutual shared chapters, private Solo, exact denominator, expiry, withdrawal, outsider rejection. % snapshots',n;
end$$;
-- Rollover: a previously assigned month remains in storage, but is not
-- silently included in the next year or treated as a current assignment.
create temp table year_fixture_dates as select id,month_key,starts_at,ends_at from anthos_mobile_private.journey_months;
update anthos_mobile_private.journey_months set month_key=(month_key-interval '1 year')::date,starts_at=starts_at-interval '1 year',ends_at=ends_at-interval '1 year';
set role service_role;
do $$declare r jsonb;begin
 r:=public.anthos_mobile_journey_action('journey-status',jsonb_build_object('sessionHash',repeat('e',64)));
 if r->>'monthState' is distinct from 'not-assigned' or r->'year'->'months' is distinct from '[]'::jsonb then raise exception 'prior year completion carried into new year';end if;
end$$;
reset role;
update anthos_mobile_private.journey_months x set month_key=d.month_key,starts_at=d.starts_at,ends_at=d.ends_at from year_fixture_dates d where x.id=d.id;
