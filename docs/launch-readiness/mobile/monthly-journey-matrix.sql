do $$begin
 if has_function_privilege('anon','public.anthos_mobile_journey_action(text,jsonb)','execute') or has_function_privilege('authenticated','public.anthos_mobile_journey_action(text,jsonb)','execute') or not has_function_privilege('service_role','public.anthos_mobile_journey_action(text,jsonb)','execute') then raise exception 'RPC permission';end if;
 if has_table_privilege('service_role','anthos_mobile_private.journey_months','select') or has_table_privilege('authenticated','anthos_mobile_private.journey_evidence','select') then raise exception 'direct access';end if;
end$$;
set role service_role;
do $$
declare sa text:=repeat('d',64);sb text:=repeat('e',64);sc text:=repeat('f',64);r jsonb;k text;cmd text:='00000000-0000-0000-0000-000000000001';cmd2 text:='00000000-0000-0000-0000-000000000002';
begin
 r:=public.anthos_mobile_journey_action('journey-status',jsonb_build_object('sessionHash',sa));if r->>'monthState'<>'not-assigned' then raise exception 'invented assignment';end if;
 begin perform public.anthos_mobile_journey_action('journey-start',jsonb_build_object('sessionHash',sc,'confirm',true,'zone','UTC'));raise exception 'unlinked actor';exception when invalid_parameter_value then null;end;
 begin perform public.anthos_mobile_journey_action('journey-start',jsonb_build_object('sessionHash',sa,'confirm',false,'zone','UTC'));raise exception 'missing consent';exception when invalid_parameter_value then null;end;
 r:=public.anthos_mobile_journey_action('journey-start',jsonb_build_object('sessionHash',sa,'confirm',true,'zone','America/Chicago','groupId','ignored'));k:=r->>'monthKey';
 if k<>date_trunc('month',clock_timestamp() at time zone 'America/Chicago')::date::text or r->>'zone'<>'America/Chicago' or r->'shared'<>'{"done":0,"total":2}'::jsonb or r->>'comicAssigned'<>'false' or r->'activities'->0->>'state'<>'awaiting-partner' or r->>'nextKind'<>'discovery' then raise exception 'initial source projection %',r;end if;
 r:=public.anthos_mobile_journey_action('journey-start',jsonb_build_object('sessionHash',sb,'confirm',true,'zone','Pacific/Auckland'));
 if r->>'monthKey'<>k or r->>'zone'<>'America/Chicago' or r->'activities'->0->>'state'<>'continue' or r->'shared'<>'{"done":0,"total":2}'::jsonb then raise exception 'other phone and fixed boundary %',r;end if;
 r:=public.anthos_mobile_journey_action('journey-pause',jsonb_build_object('sessionHash',sa,'monthKey',k,'commandId',cmd,'expectedRevision',0));
 if r->>'monthState'<>'paused' or r->>'revision'<>'1' or r->>'nextKind' is not null then raise exception 'pause %',r;end if;
 r:=public.anthos_mobile_journey_action('journey-pause',jsonb_build_object('sessionHash',sa,'monthKey',k,'commandId',cmd,'expectedRevision',0));if r->>'revision'<>'1' then raise exception 'duplicate retry';end if;
 begin perform public.anthos_mobile_journey_action('journey-unpause',jsonb_build_object('sessionHash',sb,'monthKey',k,'commandId',cmd2,'expectedRevision',0));raise exception 'stale update';exception when invalid_parameter_value then null;end;
 r:=public.anthos_mobile_journey_action('journey-status',jsonb_build_object('sessionHash',sb));if r->>'monthState'<>'paused' then raise exception 'other phone pause missing';end if;
 r:=public.anthos_mobile_journey_action('journey-unpause',jsonb_build_object('sessionHash',sb,'monthKey',k,'commandId',cmd2,'expectedRevision',1));if r->>'monthState'<>'assigned' or r->>'revision'<>'2' then raise exception 'resume';end if;
 perform public.anthos_mobile_journey_action('journey-open',jsonb_build_object('sessionHash',sb,'monthKey',k,'kind','discovery','handoffHash',repeat('2',64)));
 r:=public.anthos_mobile_account_action('resolve-handoff',jsonb_build_object('handoffHash',repeat('2',64)));if r->>'pilotId'<>'20000000-0000-0000-0000-000000000001' or r->>'customerId'<>'00000000-0000-0000-0000-000000000002' then raise exception 'wrong source or actor';end if;
 if r::text like '%DO NOT EXPOSE%' then raise exception 'private response';end if;
end$$;
reset role;
do $$begin
 if (select count(*) from anthos_mobile_private.journey_months)<>1 or (select count(*) from anthos_mobile_private.journey_activities)<>2 or (select count(*) from anthos_mobile_private.journey_evidence)<>2 or (select count(*) from anthos_mobile_private.journey_commands)<>2 then raise exception 'idempotency counts';end if;
end$$;
-- Simulate the owning pilot's real source changes; never a client completion action.
update public.anthos_discovery_pilots set responses='[{"consent":true},{"consent":true}]',revision=2 where pilot_kind='discovery';
update public.anthos_discovery_pilots set paraclete='{"finalized":{"at":"2027-01-01T12:00:00Z","date":"2027-01-09"}}',revision=2 where pilot_kind='paraclete';
set role service_role;
do $$declare r jsonb;begin
 r:=public.anthos_mobile_journey_action('journey-status',jsonb_build_object('sessionHash',repeat('d',64)));
 if r->'shared'<>'{"done":2,"total":2}'::jsonb or r->'activities'->1->>'state'<>'complete' or r::text like '%DO NOT EXPOSE%' then raise exception 'real completion %',r;end if;
end$$;
reset role;
-- Expired sources retain previously observed evidence, but later withdrawal
-- invalidates completion. An expired source cannot create positive progress.
update public.anthos_discovery_pilots set expires_at=now()-interval '1 second' where pilot_kind='discovery';
update public.anthos_discovery_pilots set responses='[{"consent":false},{"consent":true}]',revision=3 where pilot_kind='discovery';
set role service_role;
do $$declare r jsonb;begin
 r:=public.anthos_mobile_journey_action('journey-status',jsonb_build_object('sessionHash',repeat('e',64)));
 if r->'shared'<>'{"done":1,"total":2}'::jsonb or r->'activities'->0->>'state'<>'unavailable' then raise exception 'expired withdrawal %',r;end if;
 begin perform public.anthos_mobile_journey_action('journey-open',jsonb_build_object('sessionHash',repeat('e',64),'monthKey',r->>'monthKey','kind','discovery','handoffHash',repeat('3',64)));raise exception 'expired open';exception when invalid_parameter_value then null;end;
 perform public.anthos_mobile_account_action('pair-withdraw',jsonb_build_object('sessionHash',repeat('e',64),'confirm',true,'expectedRevision',3));
 begin perform public.anthos_mobile_journey_action('journey-status',jsonb_build_object('sessionHash',repeat('d',64)));raise exception 'disconnected access';exception when invalid_parameter_value then null;end;
 perform public.anthos_mobile_account_action('signout',jsonb_build_object('sessionHash',repeat('d',64)));
 begin perform public.anthos_mobile_journey_action('journey-status',jsonb_build_object('sessionHash',repeat('d',64)));raise exception 'revoked access';exception when insufficient_privilege then null;end;
 raise notice 'PASS monthly assignment, exact pair and source, pinned timezone, both devices, command replay, actual source revision, expired withdrawal and denied access';
end$$;
reset role;
