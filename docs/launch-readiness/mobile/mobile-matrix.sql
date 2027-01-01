do $$begin
 if has_function_privilege('anon','public.anthos_mobile_account_action(text,jsonb)','execute') or has_function_privilege('authenticated','public.anthos_mobile_account_action(text,jsonb)','execute') or not has_function_privilege('service_role','public.anthos_mobile_account_action(text,jsonb)','execute') then raise exception 'RPC permissions';end if;
 if has_table_privilege('service_role','anthos_mobile_private.sessions','select') or has_table_privilege('anon','anthos_mobile_private.login_links','select') then raise exception 'table access';end if;
end$$;
set role service_role;
do $$
declare a text:=repeat('a',64); b text:=repeat('b',64); c text:=repeat('c',64); sa text:=repeat('d',64); sb text:=repeat('e',64); sc text:=repeat('f',64); h text:=repeat('1',64); r jsonb;
begin
 r:=public.anthos_mobile_account_action('request',jsonb_build_object('phone','+15550100001','linkHash',a));if r->>'send'<>'true' then raise exception 'verified eligible';end if;
 r:=public.anthos_mobile_account_action('request',jsonb_build_object('phone','+15550100001','linkHash',b));if r->>'send'<>'false' then raise exception 'throttle';end if;
 foreach c in array array['+15550100004','+15550100005','+15550100009'] loop
 r:=public.anthos_mobile_account_action('request',jsonb_build_object('phone',c,'linkHash',repeat('c',64)));if r->>'send'<>'false' then raise exception 'ineligible/STOP';end if;end loop;c:=repeat('c',64);
 perform public.anthos_mobile_account_action('redeem',jsonb_build_object('linkHash',a,'sessionHash',sa));
 begin perform public.anthos_mobile_account_action('redeem',jsonb_build_object('linkHash',a,'sessionHash',sb));raise exception 'replay';exception when insufficient_privilege then null;end;
 perform public.anthos_mobile_account_action('request',jsonb_build_object('phone','+15550100002','linkHash',b));
 perform public.anthos_mobile_account_action('redeem',jsonb_build_object('linkHash',b,'sessionHash',sb));
 perform public.anthos_mobile_account_action('request',jsonb_build_object('phone','+15550100003','linkHash',c));
 perform public.anthos_mobile_account_action('redeem',jsonb_build_object('linkHash',c,'sessionHash',sc));
 r:=public.anthos_mobile_account_action('status',jsonb_build_object('sessionHash',sa));if r->>'pairState'<>'confirm' or r->>'name'<>'Fixture1' or r->'activities'<>'[]'::jsonb then raise exception 'initial status %',r;end if;
 begin perform public.anthos_mobile_account_action('resume',jsonb_build_object('sessionHash',sa,'kind','discovery','handoffHash',h));raise exception 'premature handoff';exception when insufficient_privilege then null;end;
 r:=public.anthos_mobile_account_action('pair-approve',jsonb_build_object('sessionHash',sa,'confirm',true,'expectedRevision',0));if r->>'pairState'<>'awaiting-partner' then raise exception 'independent consent';end if;
 begin perform public.anthos_mobile_account_action('pair-approve',jsonb_build_object('sessionHash',sb,'confirm',true,'expectedRevision',0));raise exception 'stale consent';exception when invalid_parameter_value then null;end;
 r:=public.anthos_mobile_account_action('pair-approve',jsonb_build_object('sessionHash',sb,'confirm',true,'expectedRevision',1));if r->>'pairState'<>'linked' or r->>'partnerName'<>'Fixture1' then raise exception 'mutual consent';end if;
 r:=public.anthos_mobile_account_action('status',jsonb_build_object('sessionHash',sa));if r->'activities'<>'[{"kind":"discovery","state":"awaiting-partner"},{"kind":"paraclete","state":"continue"}]'::jsonb or r::text like '%DO NOT EXPOSE%' or r::text like '%00000000-0000%' then raise exception 'actual status/private content %',r;end if;
 begin perform public.anthos_mobile_account_action('resume',jsonb_build_object('sessionHash',sc,'kind','discovery','handoffHash',h));raise exception 'cross-pair handoff';exception when insufficient_privilege then null;end;
 perform public.anthos_mobile_account_action('resume',jsonb_build_object('sessionHash',sa,'kind','discovery','handoffHash',h));
 r:=public.anthos_mobile_account_action('resolve-handoff',jsonb_build_object('handoffHash',h));if r->>'customerId'<>'00000000-0000-0000-0000-000000000001' or r->>'pilotId'<>'20000000-0000-0000-0000-000000000001' then raise exception 'wrong actor';end if;
 perform public.anthos_mobile_account_action('pair-withdraw',jsonb_build_object('sessionHash',sb,'confirm',true,'expectedRevision',2));
 begin perform public.anthos_mobile_account_action('resolve-handoff',jsonb_build_object('handoffHash',h));raise exception 'withdrawn access';exception when insufficient_privilege then null;end;
 perform public.anthos_mobile_account_action('signout',jsonb_build_object('sessionHash',sa));
 begin perform public.anthos_mobile_account_action('status',jsonb_build_object('sessionHash',sa));raise exception 'revoked session';exception when insufficient_privilege then null;end;
 raise notice 'PASS verified SMS eligibility, throttle, replay, actor binding, reciprocal consent, actual progress, separation, handoff, withdrawal and revocation';
end$$;
reset role;
do $$begin
 if (select customers from before_mobile) is distinct from (select jsonb_agg(t order by id) from public.anthos_customer_directory t) or (select pilots from before_mobile) is distinct from (select jsonb_agg(t order by id) from public.anthos_discovery_pilots t) then raise exception 'Existing data changed';end if;
end$$;
