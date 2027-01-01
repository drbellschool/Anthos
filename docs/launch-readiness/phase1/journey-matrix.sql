-- Run only after the disposable account + legacy integration fixture.
-- Existing fixture spouses 3/4 are independently linked. User 2 is unlinked.
do $$
begin
 if has_function_privilege('anon','public.anthos_customer_journey_action(text,jsonb)','execute')
 or has_function_privilege('authenticated','anthos_account_private.assign_journey_month(uuid,date,text,text,jsonb)','execute')
 or has_function_privilege('authenticated','anthos_account_private.record_owned_event(uuid,uuid,uuid,bigint,boolean)','execute')
 or has_function_privilege('authenticated','anthos_account_private.review_legacy_pair(uuid,uuid,uuid,uuid,uuid,uuid,text)','execute')
 or has_table_privilege('authenticated','anthos_account_private.journey_events','insert')
 or has_table_privilege('authenticated','anthos_account_private.legacy_pairs','select')
 then raise exception 'Journey privilege leak';end if;
end $$;
-- Prepare explicitly reviewed source and approved fixture plan.
do $$
declare c uuid; m uuid; next_m uuid; current_month date:=date_trunc('month',now() at time zone 'America/Chicago')::date;
 u3 uuid:='00000000-0000-4000-8000-000000000003';u4 uuid:='00000000-0000-4000-8000-000000000004';
 plan jsonb; page_id uuid; solo_id uuid;
 begin
 select couple_id into c from public.couple_members where user_id=u3 and status='accepted';
 if c is null then raise exception 'Missing fixture couple';end if;
 begin
  perform anthos_account_private.review_legacy_pair(c,'30000000-0000-4000-8000-000000000001',u3,u4,'20000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002','fixture reviewer');
  raise exception 'Unverified historical pair accepted';
 exception when invalid_parameter_value then null;end;
 perform anthos_account_private.review_legacy_pair(c,'30000000-0000-4000-8000-000000000002',u3,u4,'20000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000004','fixture reviewer');
 plan:=jsonb_build_array(
  jsonb_build_object('key','discovery','title','Discovery','week',1,'position',1,'kind','discovery','sourceKind','legacy','sourceId','40000000-0000-4000-8000-000000000001'),
  jsonb_build_object('key','paraclete','title','Paraclete plan','week',4,'position',1,'kind','paraclete','sourceKind','legacy','sourceId','40000000-0000-4000-8000-000000000002'),
  jsonb_build_object('key','solo-a','title','Private reflection A','week',3,'position',1,'kind','solo','sourceKind','owned','sourceId','50000000-0000-4000-8000-000000000001','ownerId',u3),
  jsonb_build_object('key','solo-b','title','Private reflection B','week',3,'position',1,'kind','solo','sourceKind','owned','sourceId','50000000-0000-4000-8000-000000000002','ownerId',u4)
 )||(select jsonb_agg(jsonb_build_object('key','page-'||n,'title','Shared page '||n,'week',2,'position',n,'kind','shared-page','sourceKind','owned','sourceId',('60000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid) order by n) from generate_series(1,7) n);
 m:=anthos_account_private.assign_journey_month(c,current_month,'America/Chicago','fixture-approved-edition-1',plan);
 -- Reusing the same page/source in the plan must not inflate denominator.
 begin
  perform anthos_account_private.assign_journey_month(c,(current_month+interval '1 month')::date,'America/New_York','duplicate-source',jsonb_build_array(plan->4,(plan->4)||'{"key":"duplicate"}'));
  raise exception 'Duplicate assignment allowed';
 exception when unique_violation then null;end;
 next_m:=anthos_account_private.assign_journey_month(c,(current_month+interval '1 month')::date,'America/New_York','fixture-approved-edition-2',jsonb_build_array(plan->4));
 if (select ends_at from anthos_account_private.journey_months where id=m)<>(select starts_at from anthos_account_private.journey_months where id=next_m) then raise exception 'Timezone boundary shifted';end if;
 select id into page_id from anthos_account_private.journey_activities where month_id=m and activity_key='page-1';
 select id into solo_id from anthos_account_private.journey_activities where month_id=m and activity_key='solo-a';
 begin perform anthos_account_private.record_owned_event(solo_id,u4,'50000000-0000-4000-8000-000000000001',1,true);raise exception 'Partner private completion accepted';
 exception when invalid_parameter_value then null;end;
 begin perform anthos_account_private.record_owned_event(page_id,u3,'50000000-0000-4000-8000-000000000001',1,true);raise exception 'Wrong source accepted';
 exception when invalid_parameter_value then null;end;
 perform anthos_account_private.record_owned_event(page_id,u3,'60000000-0000-4000-8000-000000000001',2,true);
 perform anthos_account_private.record_owned_event(page_id,u3,'60000000-0000-4000-8000-000000000001',2,true);
 perform anthos_account_private.record_owned_event(page_id,u3,'60000000-0000-4000-8000-000000000001',1,false);
 begin perform anthos_account_private.record_owned_event(page_id,u3,'60000000-0000-4000-8000-000000000001',2,false);raise exception 'Conflicting replay accepted';
 exception when invalid_parameter_value then null;end;
 perform anthos_account_private.record_owned_event(page_id,u4,'60000000-0000-4000-8000-000000000001',1,true);
 perform anthos_account_private.record_owned_event(solo_id,u3,'50000000-0000-4000-8000-000000000001',1,true);
end $$;
-- Independently authenticated views and state mutations. No raw CRM or private
-- partner responses/IDs are ever projected.
begin;
set local role authenticated;
do $$
declare a jsonb;b jsonb; cmd jsonb; month_key text; rev bigint; before_rev bigint;
begin
 perform public.fixture_identity(2);
 begin perform public.anthos_customer_journey_action('journey-status');raise exception 'Unlinked journey access';exception when insufficient_privilege then null;end;
 perform public.fixture_identity(3);
 a:=public.anthos_customer_journey_action('journey-status');
 if a->>'historyState'<>'review-required' or (a->'shared'->>'total')::int<>9 or (a->'shared'->>'done')::int<>1
 or a->'comic'<>'{"done":1,"total":7}'::jsonb or (a->'yearComic'->>'total')::int not in (7,8)
 or a->'personal'<>'{"done":1,"total":1}'::jsonb or a::text like '%Private reflection B%' or a::text like '%never display%'
 then raise exception 'Initial projection mismatch: %',a;end if;
 begin perform public.anthos_customer_journey_action('journey-approve-history','{"confirm":false,"expectedHistoryRevision":0}');raise exception 'Implicit history consent';exception when invalid_parameter_value then null;end;
 a:=public.anthos_customer_journey_action('journey-approve-history','{"confirm":true,"expectedHistoryRevision":0}');
 if a->>'historyState'<>'awaiting-partner' then raise exception 'First approval state';end if;
 perform public.fixture_identity(4);
 a:=public.anthos_customer_journey_action('journey-status');
 if a->>'historyState'<>'review-required' or a->'personal'<>'{"done":0,"total":1}'::jsonb or a::text like '%Private reflection A%' then raise exception 'Partner privacy failed';end if;
 b:=public.anthos_customer_journey_action('journey-approve-history','{"confirm":true,"expectedHistoryRevision":1}');
 if b->>'historyState'<>'linked' or (b->'shared'->>'done')::int<>1 or b->'next'->>'state'<>'existing-invitation' then raise exception 'Legacy projection incorrect for non-submitting member: %',b;end if;
 perform public.fixture_identity(3);
 a:=public.anthos_customer_journey_action('journey-status');
 if a->'next'->>'state'<>'awaiting-partner' or a->'shared'<>b->'shared' then raise exception 'Source ID order or partner progress wrong: %',a;end if;
 month_key:=a->>'monthKey';rev:=(a->>'revision')::bigint;
 cmd:=jsonb_build_object('monthKey',month_key,'expectedRevision',rev,'commandId','77777777-7777-4777-8777-000000000001');
 a:=public.anthos_customer_journey_action('journey-pause',cmd);before_rev:=(a->>'revision')::bigint;
 if a->>'monthState'<>'paused' then raise exception 'Pause failed';end if;
 a:=public.anthos_customer_journey_action('journey-pause',cmd);if (a->>'revision')::bigint<>before_rev then raise exception 'Retry changed revision';end if;
 perform public.fixture_identity(4);
 b:=public.anthos_customer_journey_action('journey-status');if b->>'monthState'<>'paused' then raise exception 'Partner pause not visible';end if;
 begin perform public.anthos_customer_journey_action('journey-resume',cmd);raise exception 'Stale revision accepted';exception when invalid_parameter_value then null;end;
 b:=public.anthos_customer_journey_action('journey-resume',jsonb_build_object('monthKey',month_key,'expectedRevision',before_rev,'commandId','77777777-7777-4777-8777-000000000002'));
 if b->>'monthState'<>'assigned' then raise exception 'Resume failed';end if;
 perform public.fixture_identity(3);a:=public.anthos_customer_journey_action('journey-pause',cmd);
 if a->>'monthState'<>'assigned' then raise exception 'Old command replay re-paused';end if;
end $$;
commit;
-- Valid source transitions are read-only to the dashboard. Finalized plan,
-- unlike survey consent, qualifies as completion; later withdrawal reverses it.
update public.anthos_discovery_pilots set responses='[{"consent":true},{"consent":true}]',revision=24 where id='40000000-0000-4000-8000-000000000001';
update public.anthos_discovery_pilots set paraclete='{"finalized":{"at":"2027-01-01T00:00:00Z","date":"2027-01-08"}}',revision=42 where id='40000000-0000-4000-8000-000000000002';
begin;
set local role authenticated;
do $$ declare a jsonb;b jsonb;begin
 perform public.fixture_identity(3);a:=public.anthos_customer_journey_action('journey-status');
 perform public.fixture_identity(4);b:=public.anthos_customer_journey_action('journey-status');
 if (a->'shared'->>'done')::int<>3 or a->'shared'<>b->'shared' then raise exception 'Source evidence not durably synchronized';end if;
end $$;
commit;
-- Expiry retains already observed genuine completion. Withdrawal with newer
-- source revision invalidates it, without erasing the original event.
update public.anthos_discovery_pilots set expires_at=now()-interval '1 minute' where id='40000000-0000-4000-8000-000000000001';
begin;set local role authenticated;
do $$ declare a jsonb;begin perform public.fixture_identity(3);a:=public.anthos_customer_journey_action('journey-status');
 if (a->'shared'->>'done')::int<>3 then raise exception 'Expiry erased evidence';end if;
end $$;commit;
update public.anthos_discovery_pilots set responses='[{"consent":false},{"consent":true}]',revision=25 where id='40000000-0000-4000-8000-000000000001';
begin;set local role authenticated;
do $$ declare a jsonb;begin perform public.fixture_identity(3);a:=public.anthos_customer_journey_action('journey-status');
 if (a->'shared'->>'done')::int<>2 then raise exception 'Source withdrawal not reflected';end if;
 a:=public.anthos_customer_journey_action('journey-withdraw-history','{"confirm":true,"expectedHistoryRevision":2}');
 if (a->'shared'->>'done')::int<>1 or a->>'historyState'<>'review-required' then raise exception 'Withdrawal did not hide history';end if;
 perform public.fixture_identity(4);a:=public.anthos_customer_journey_action('journey-status');if (a->'shared'->>'done')::int<>1 then raise exception 'Partner shared history still visible';end if;
 begin perform public.anthos_customer_journey_action('journey-approve-history','{"confirm":true,"expectedHistoryRevision":1}');raise exception 'Stale history consent replay';exception when invalid_parameter_value then null;end;
end $$;commit;
-- Reload uses committed event rows; no browser state. History remains after
-- unlink, but neither spouse gets access. Source rows and directory stay intact.
do $$ begin
 if (select count(*) from anthos_account_private.journey_events where source_revision=25)<>1 then raise exception 'Withdrawal event not recorded';end if;
 if (select count(*) from anthos_account_private.journey_events where source_revision=24)<>2 then raise exception 'Completed source history missing';end if;
 if exists(select 1 from public.anthos_customer_directory where auth_user_id is not null) then raise exception 'CRM silently bound';end if;
end $$;
begin;set local role authenticated;
do $$ begin
 perform public.fixture_identity(3);perform public.anthos_customer_account_action('unlink','{"confirm":true}');
 begin perform public.anthos_customer_journey_action('journey-status');raise exception 'Unlinked retained access';exception when insufficient_privilege then null;end;
 perform public.fixture_identity(4);begin perform public.anthos_customer_journey_action('journey-status');raise exception 'Partner retained access';exception when insufficient_privilege then null;end;
end $$;commit;
select 'PHASE1_DURABLE_JOURNEY_MATRIX_PASS' as verification;
