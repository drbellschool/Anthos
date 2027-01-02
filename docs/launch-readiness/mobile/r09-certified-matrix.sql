-- DISPOSABLE CI ONLY. Restore fixture mutual consent; no production seeding.
update anthos_mobile_private.pair_links set consent_a=clock_timestamp(),consent_b=clock_timestamp(),revision=revision+1;
do $$declare m anthos_mobile_private.journey_months;e uuid:='30000000-0000-0000-0000-000000000001';d text:=repeat('c',64);pins text[];r jsonb;ev uuid:=gen_random_uuid();i int;
begin
 select * into m from anthos_mobile_private.journey_months order by month_key limit 1;
 if m.id is null then raise exception 'missing assigned month fixture';end if;
 begin perform anthos_mobile_private.assign_certified_month(m.id,e,d);raise exception 'draft assigned';exception when invalid_parameter_value then null;end;
 update public.anthos_comic_editions set state='sealed' where id=e; -- synthetic fixture ONLY
 update public.anthos_comic_chapters set page_visual_review='{"safe":false}' where edition_id=e and day=7;
 begin perform anthos_mobile_private.assign_certified_month(m.id,e,d);raise exception 'unreviewed page assigned';exception when invalid_parameter_value then null;end;
 update public.anthos_comic_chapters set page_visual_review='{"safe":true}' where edition_id=e and day=7;
 begin perform anthos_mobile_private.assign_certified_month(m.id,e,repeat('d',64));raise exception 'wrong digest assigned';exception when invalid_parameter_value then null;end;
 perform anthos_mobile_private.assign_certified_month(m.id,e,d);
 perform anthos_mobile_private.assign_certified_month(m.id,e,d);
 pins:=anthos_mobile_private.certified_content(e,d);
 if cardinality(pins) is distinct from 8 then raise exception 'wrong pin count';end if;
 r:=anthos_mobile_private.certified_month_progress(m);
 if r is distinct from '{"pages":{"done":0,"total":7},"closing":{"done":0,"total":1}}'::jsonb then raise exception 'assignment fabricated progress %',r;end if;
 begin perform anthos_mobile_private.record_certified_checkpoint(m.id,m.customer_a,e,d,2,pins[2],gen_random_uuid());raise exception 'skipped page';exception when invalid_parameter_value then null;end;
 begin perform anthos_mobile_private.record_certified_checkpoint(m.id,m.customer_a,e,d,1,pins[2],gen_random_uuid());raise exception 'wrong page digest';exception when invalid_parameter_value then null;end;
 begin perform anthos_mobile_private.record_certified_checkpoint(m.id,'00000000-0000-0000-0000-000000000003',e,d,1,pins[1],gen_random_uuid());raise exception 'foreign actor';exception when invalid_parameter_value then null;end;
 perform anthos_mobile_private.record_certified_checkpoint(m.id,m.customer_a,e,d,1,pins[1],ev);
 perform anthos_mobile_private.record_certified_checkpoint(m.id,m.customer_a,e,d,1,pins[1],ev);
 r:=anthos_mobile_private.certified_month_progress(m);
 if r#>>'{pages,done}' is distinct from '0' then raise exception 'one spouse counted as both';end if;
 for i in 2..8 loop perform anthos_mobile_private.record_certified_checkpoint(m.id,m.customer_a,e,d,i,pins[i],gen_random_uuid());end loop;
 for i in 1..7 loop perform anthos_mobile_private.record_certified_checkpoint(m.id,m.customer_b,e,d,i,pins[i],gen_random_uuid());end loop;
 r:=anthos_mobile_private.certified_month_progress(m);
 if r#>>'{pages,done}' is distinct from '7' or r#>>'{closing,done}' is distinct from '0' then raise exception 'premature closing %',r;end if;
 perform anthos_mobile_private.record_certified_checkpoint(m.id,m.customer_b,e,d,8,pins[8],gen_random_uuid());
 r:=public.anthos_mobile_journey_action('journey-status',jsonb_build_object('sessionHash',repeat('e',64)))->'year'->'months'->0;
 if r->'approvedSharedPages' is distinct from '{"done":7,"total":7}'::jsonb or r->'approvedClosing' is distinct from '{"done":1,"total":1}'::jsonb or r::text like '%digest%' then raise exception 'certified projection incorrect %',r;end if;
 update anthos_mobile_private.journey_certified_assignments set revoked_at=clock_timestamp() where month_id=m.id;
 r:=anthos_mobile_private.certified_month_progress(m);
 if r is distinct from '{"pages":{"done":0,"total":0},"closing":{"done":0,"total":0}}'::jsonb then raise exception 'revoked edition still counted %',r;end if;
 if has_table_privilege('service_role','anthos_mobile_private.journey_certified_receipts','insert') or has_table_privilege('authenticated','anthos_mobile_private.journey_certified_receipts','select') or has_function_privilege('service_role','anthos_mobile_private.record_certified_checkpoint(uuid,uuid,uuid,text,integer,text,uuid)','execute') then raise exception 'receipt privileges exposed';end if;
 raise notice 'PASS certified exact assignment, mutual ordered evidence, eighth checkpoint, private receipts, revocation';
end$$;
-- Prior year exact source: expired record is preserved, active source resumable.
update anthos_mobile_private.journey_months set month_key=(month_key-interval '1 year')::date,starts_at=starts_at-interval '1 year',ends_at=ends_at-interval '1 year';
update public.anthos_discovery_pilots set expires_at=clock_timestamp()+interval '1 day',revision=revision+1 where pilot_kind='discovery';
set role service_role;
do $$declare r jsonb;old_key text;begin
 r:=public.anthos_mobile_journey_action('journey-status',jsonb_build_object('sessionHash',repeat('e',64)));
 if r->>'monthState' is distinct from 'not-assigned' or r->'year'->'months' is distinct from '[]'::jsonb then raise exception 'catch-up promoted old month';end if;
 select x->>'monthKey' into old_key from jsonb_array_elements(r->'catchUp') x where x->>'kind'='discovery' and x->>'available'='true';
 if old_key is null then raise exception 'active unfinished discovery missing %',r;end if;
 perform public.anthos_mobile_journey_action('journey-open',jsonb_build_object('sessionHash',repeat('e',64),'monthKey',old_key,'kind','discovery','handoffHash',encode(sha256(convert_to(gen_random_uuid()::text,'UTF8')),'hex')));
 begin perform public.anthos_mobile_journey_action('journey-open',jsonb_build_object('sessionHash',repeat('f',64),'monthKey',old_key,'kind','discovery','handoffHash',repeat('9',64)));raise exception 'foreign catch-up accepted';exception when insufficient_privilege or invalid_parameter_value then null;end;
end$$;
reset role;
update public.anthos_discovery_pilots set expires_at=clock_timestamp()-interval '1 second',revision=revision+1 where pilot_kind='discovery';
set role service_role;
do $$declare r jsonb;old_key text;begin
 r:=public.anthos_mobile_journey_action('journey-status',jsonb_build_object('sessionHash',repeat('e',64)));
 select x->>'monthKey' into old_key from jsonb_array_elements(r->'catchUp') x where x->>'kind'='discovery' and x->>'state'='unavailable' and x->>'available'='false';
 if old_key is null then raise exception 'expired unfinished record hidden';end if;
 begin perform public.anthos_mobile_journey_action('journey-open',jsonb_build_object('sessionHash',repeat('e',64),'monthKey',old_key,'kind','discovery','handoffHash',repeat('8',64)));raise exception 'expired catch-up revived';exception when invalid_parameter_value then null;end;
 raise notice 'PASS exact prior-month carryover, active handoff, expired record retained, no current-year inflation';
end$$;
reset role;
