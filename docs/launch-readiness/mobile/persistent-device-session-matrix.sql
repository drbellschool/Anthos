-- Synthetic fixture identities only. Existing service role privileges remain narrow.
insert into anthos_mobile_private.sessions(token_hash,customer_id,phone_snapshot,created_at,expires_at,revoked_at) values
 (repeat('4',64),'00000000-0000-0000-0000-000000000001','+15550100001',now()-interval '1 day',now()+interval '1 day',null),
 (repeat('5',64),'00000000-0000-0000-0000-000000000001','+15550100001',now()-interval '1 day',now()+interval '1 day',now()),
 (repeat('6',64),'00000000-0000-0000-0000-000000000001','+15550100001',now()-interval '8 days',now()-interval '1 day',null),
 (repeat('7',64),'00000000-0000-0000-0000-000000000001','+15550100001',now()-interval '364 days',now()+interval '2 days',null);
insert into anthos_mobile_private.login_links(token_hash,customer_id,phone_snapshot,expires_at)
 values(repeat('8',64),'00000000-0000-0000-0000-000000000001','+15550100001',now()+interval '10 minutes');
set role service_role;
do $$declare r jsonb;begin
 r:=public.anthos_mobile_account_action('status',jsonb_build_object('sessionHash',repeat('4',64)));
 if (r->>'sessionMaxAge')::int<7775900 or (r->>'sessionMaxAge')::int>7776000 then raise exception 'old active session not renewed';end if;
 r:=public.anthos_mobile_account_action('status',jsonb_build_object('sessionHash',repeat('7',64)));
 if (r->>'sessionMaxAge')::int<86300 or (r->>'sessionMaxAge')::int>86400 then raise exception 'absolute lifetime not enforced';end if;
 begin perform public.anthos_mobile_account_action('status',jsonb_build_object('sessionHash',repeat('5',64)));raise exception 'revoked session renewed';exception when insufficient_privilege then null;end;
 begin perform public.anthos_mobile_account_action('status',jsonb_build_object('sessionHash',repeat('6',64)));raise exception 'expired session renewed';exception when insufficient_privilege then null;end;
 r:=public.anthos_mobile_account_action('redeem',jsonb_build_object('linkHash',repeat('8',64),'sessionHash',repeat('9',64)));
 if (r->>'sessionMaxAge')::int<7775900 then raise exception 'new device TTL';end if;
 begin perform public.anthos_mobile_account_action('redeem',jsonb_build_object('linkHash',repeat('8',64),'sessionHash',repeat('0',64)));raise exception 'SMS link reused';exception when insufficient_privilege then null;end;
 perform public.anthos_mobile_account_action('signout',jsonb_build_object('sessionHash',repeat('9',64)));
 begin perform public.anthos_mobile_account_action('status',jsonb_build_object('sessionHash',repeat('9',64)));raise exception 'signout renewed';exception when insufficient_privilege then null;end;
 raise notice 'PASS persistent device session, inactivity refresh, absolute cap, revoked/expired denial, one-use SMS and signout';
end$$;
reset role;
