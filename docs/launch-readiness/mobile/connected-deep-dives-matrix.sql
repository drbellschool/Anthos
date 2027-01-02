-- No real customer data. Fixture spouse B is still signed in; Discovery's
-- source array order is B, A, intentionally different from the month.
update public.anthos_discovery_pilots set expires_at=now()+interval '1 day',revision=revision+1,stage=0,assignment=null,progress='[{"shared":0,"solo":0},{"shared":0,"solo":0}]',responses='[{"consent":false},{"consent":true}]' where pilot_kind='discovery';
set role service_role;
do $$declare r jsonb;k text;begin
 r:=public.anthos_mobile_journey_action('journey-status',jsonb_build_object('sessionHash',repeat('e',64)));k:=r->>'monthKey';
 if r->'deepDives'->0->>'state' is distinct from 'waiting-discovery' or r->'deepDives'->1->>'available' is distinct from 'false' then raise exception 'unconsented story exposed';end if;
 begin perform public.anthos_mobile_journey_action('journey-open',jsonb_build_object('sessionHash',repeat('e',64),'monthKey',k,'kind','shared-preview','handoffHash',repeat('8',64)));raise exception 'unconsented open';exception when invalid_parameter_value then null;end;
end$$;
reset role;
with e as (select jsonb_build_object('workspaceId','fixture','revision',1,'scriptPreview',true,'chapters',jsonb_agg(jsonb_build_object('day',day,'panels','[{},{},{},{},{},{}]'::jsonb) order by day)) ep from generate_series(1,7) day)
update public.anthos_discovery_pilots set revision=revision+1,stage=1,responses='[{"consent":true},{"consent":true}]',progress='[{"shared":3,"solo":0},{"shared":5,"solo":0}]',assignment=jsonb_build_object('shared',e.ep,'solo',jsonb_build_array(e.ep,e.ep)) from e where pilot_kind='discovery';
set role service_role;
do $$declare r jsonb;k text;begin
 r:=public.anthos_mobile_journey_action('journey-status',jsonb_build_object('sessionHash',repeat('e',64)));k:=r->>'monthKey';
 if r->'deepDives'->0->>'completedChapters' is distinct from '3' or r->'deepDives'->0->>'state' is distinct from 'continue' or r->'deepDives'->1->>'state' is distinct from 'waiting-shared' or r->>'comicAssigned' is distinct from 'false' or r->'shared'->>'total' is distinct from '2' or r->>'nextKind' is distinct from 'shared-preview' then raise exception 'wrong real preview status %',r;end if;
 begin perform public.anthos_mobile_journey_action('journey-open',jsonb_build_object('sessionHash',repeat('e',64),'monthKey',k,'kind','solo-preview','handoffHash',repeat('8',64)));raise exception 'early solo opened';exception when invalid_parameter_value then null;end;
 perform public.anthos_mobile_journey_action('journey-open',jsonb_build_object('sessionHash',repeat('e',64),'monthKey',k,'kind','shared-preview','handoffHash',repeat('8',64)));
 r:=public.anthos_mobile_account_action('resolve-handoff',jsonb_build_object('handoffHash',repeat('8',64),'sessionHash',repeat('e',64)));
 if r->>'pilotId' is distinct from '20000000-0000-0000-0000-000000000001' or r->>'customerId' is distinct from '00000000-0000-0000-0000-000000000002' then raise exception 'wrong source';end if;
end$$;
reset role;
update public.anthos_discovery_pilots set revision=revision+1,stage=2,progress='[{"shared":7,"solo":2},{"shared":7,"solo":6}]' where pilot_kind='discovery';
set role service_role;
do $$declare r jsonb;k text;begin
 r:=public.anthos_mobile_journey_action('journey-status',jsonb_build_object('sessionHash',repeat('e',64)));k:=r->>'monthKey';
 if r->'deepDives'->1->>'completedChapters' is distinct from '2' or r->'deepDives'->1->>'state' is distinct from 'continue' or r::text like '%workspaceId%' or r::text like '%partnerProgress%' or r->>'nextKind' is distinct from 'solo-preview' then raise exception 'wrong private solo projection %',r;end if;
 perform public.anthos_mobile_journey_action('journey-open',jsonb_build_object('sessionHash',repeat('e',64),'monthKey',k,'kind','solo-preview','handoffHash',repeat('9',64)));
 r:=public.anthos_mobile_account_action('resolve-handoff',jsonb_build_object('handoffHash',repeat('9',64),'sessionHash',repeat('e',64)));
 if r->>'customerId' is distinct from '00000000-0000-0000-0000-000000000002' then raise exception 'wrong solo actor';end if;
end$$;
reset role;
update public.anthos_discovery_pilots set revision=revision+1,responses='[{"consent":false},{"consent":true}]' where pilot_kind='discovery';
set role service_role;
do $$declare r jsonb;begin
 r:=public.anthos_mobile_journey_action('journey-status',jsonb_build_object('sessionHash',repeat('e',64)));
 if r->'deepDives'->1->>'state' is distinct from 'waiting-discovery' or r->'deepDives'->1->>'completedChapters' is not null then raise exception 'withdrawn progress exposed';end if;
end$$;
reset role;
do $$begin
 if has_function_privilege('anon','anthos_mobile_private.journey_deep_dive(anthos_mobile_private.journey_activities,anthos_mobile_private.journey_months,uuid,text,jsonb)','execute') or has_function_privilege('authenticated','anthos_mobile_private.journey_deep_dive(anthos_mobile_private.journey_activities,anthos_mobile_private.journey_months,uuid,text,jsonb)','execute') or has_function_privilege('service_role','anthos_mobile_private.journey_deep_dive(anthos_mobile_private.journey_activities,anthos_mobile_private.journey_months,uuid,text,jsonb)','execute') then raise exception 'helper exposed';end if;
 raise notice 'PASS actual linked Deep Dive handoffs, locked before consent, sequential unlock, reversed actor array, own solo progress, withdrawal, no certified milestones';
end$$;
