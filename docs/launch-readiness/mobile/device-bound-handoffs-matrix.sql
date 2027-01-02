-- Runs only in disposable CI after the persistent-session matrix.
-- Existing fixture spouses consent again; retired source content is untouched.
set role service_role;
do $$declare
 a text:=repeat('4',64); b text:=repeat('e',64); alternate text:=repeat('7',64); outsider text:=repeat('f',64);
 h text:=repeat('a',64); j text:=repeat('b',64); fresh text:=repeat('c',64); r jsonb; wrong text;
begin
 r:=public.anthos_mobile_account_action('status',jsonb_build_object('sessionHash',a));
 r:=public.anthos_mobile_account_action('pair-approve',jsonb_build_object('sessionHash',a,'confirm',true,'expectedRevision',r->'pairRevision'));
 r:=public.anthos_mobile_account_action('pair-approve',jsonb_build_object('sessionHash',b,'confirm',true,'expectedRevision',r->'pairRevision'));
 if r->>'pairState'<>'linked' then raise exception 'fixture not linked';end if;
 perform public.anthos_mobile_account_action('resume',jsonb_build_object('sessionHash',a,'kind','paraclete','handoffHash',h));
 r:=public.anthos_mobile_account_action('resolve-handoff',jsonb_build_object('handoffHash',h,'sessionHash',a));
 if r->>'customerId'<>'00000000-0000-0000-0000-000000000001' or r->>'pilotId'<>'20000000-0000-0000-0000-000000000002' then raise exception 'wrong actor or activity';end if;
 begin perform public.anthos_mobile_account_action('resolve-handoff',jsonb_build_object('handoffHash',h));raise exception 'missing cookie accepted';exception when insufficient_privilege then null;end;
 foreach wrong in array array[b,alternate,outsider,repeat('5',64),repeat('6',64),'broken'] loop
  begin perform public.anthos_mobile_account_action('resolve-handoff',jsonb_build_object('handoffHash',h,'sessionHash',wrong));raise exception 'foreign session accepted';exception when insufficient_privilege then null;end;
 end loop;
 r:=public.anthos_mobile_journey_action('journey-status',jsonb_build_object('sessionHash',b));
 perform public.anthos_mobile_journey_action('journey-open',jsonb_build_object('sessionHash',b,'monthKey',r->>'monthKey','kind','paraclete','handoffHash',j));
 r:=public.anthos_mobile_account_action('resolve-handoff',jsonb_build_object('handoffHash',j,'sessionHash',b));
 if r->>'customerId'<>'00000000-0000-0000-0000-000000000002' or r->>'pilotId'<>'20000000-0000-0000-0000-000000000002' then raise exception 'wrong journey actor';end if;
 begin perform public.anthos_mobile_account_action('resolve-handoff',jsonb_build_object('handoffHash',j,'sessionHash',a));raise exception 'partner journey access';exception when insufficient_privilege then null;end;
 r:=public.anthos_mobile_account_action('status',jsonb_build_object('sessionHash',b));
 r:=public.anthos_mobile_account_action('pair-withdraw',jsonb_build_object('sessionHash',b,'confirm',true,'expectedRevision',r->'pairRevision'));
 begin perform public.anthos_mobile_account_action('resolve-handoff',jsonb_build_object('handoffHash',h,'sessionHash',a));raise exception 'withdrawn link accepted';exception when insufficient_privilege then null;end;
 r:=public.anthos_mobile_account_action('pair-approve',jsonb_build_object('sessionHash',a,'confirm',true,'expectedRevision',r->'pairRevision'));
 r:=public.anthos_mobile_account_action('pair-approve',jsonb_build_object('sessionHash',b,'confirm',true,'expectedRevision',r->'pairRevision'));
 begin perform public.anthos_mobile_account_action('resolve-handoff',jsonb_build_object('handoffHash',h,'sessionHash',a));raise exception 'reconsent revived old handoff';exception when insufficient_privilege then null;end;
 begin perform public.anthos_mobile_account_action('resolve-handoff',jsonb_build_object('handoffHash',j,'sessionHash',b));raise exception 'reconsent revived old journey handoff';exception when insufficient_privilege then null;end;
 perform public.anthos_mobile_account_action('resume',jsonb_build_object('sessionHash',a,'kind','paraclete','handoffHash',fresh));
 r:=public.anthos_mobile_account_action('resolve-handoff',jsonb_build_object('handoffHash',fresh,'sessionHash',a));
 if r->>'ok'<>'true' then raise exception 'fresh handoff denied';end if;
 perform public.anthos_mobile_account_action('signout',jsonb_build_object('sessionHash',a));
 begin perform public.anthos_mobile_account_action('resolve-handoff',jsonb_build_object('handoffHash',fresh,'sessionHash',a));raise exception 'signed-out browser accepted';exception when insufficient_privilege then null;end;
end$$;
reset role;
do $$begin
 if has_function_privilege('anon','public.anthos_mobile_account_action(text,jsonb)','execute') or has_function_privilege('authenticated','public.anthos_mobile_account_action(text,jsonb)','execute') or not has_function_privilege('service_role','public.anthos_mobile_account_action(text,jsonb)','execute') then raise exception 'RPC grant changed';end if;
 if has_table_privilege('service_role','anthos_mobile_private.handoffs','select') or has_table_privilege('anon','anthos_mobile_private.handoffs','select') then raise exception 'handoff table privilege changed';end if;
 raise notice 'PASS same device and journey handoff, missing/wrong/alternate/partner/outsider cookies, withdrawal permanent after reconsent, signout, service-only access';
end$$;
