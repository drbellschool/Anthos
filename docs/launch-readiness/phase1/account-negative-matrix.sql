-- Disposable role/claims integration matrix. The JWT claims are fixture
-- settings, NOT evidence of real Supabase session issuance or mail delivery.
insert into public.anthos_account_pilot_allowlist(email_hash)
 select encode(sha256(convert_to('qa'||n||'@example.test','UTF8')),'hex') from generate_series(1,7) n;

do $$ begin
 if has_function_privilege('anon','public.anthos_customer_account_action(text,jsonb)','execute') then raise exception 'Anonymous RPC access'; end if;
 if has_function_privilege('anon','anthos_account_private.account_action(text,jsonb)','execute') then raise exception 'Anonymous private function access'; end if;
 if has_table_privilege('authenticated','public.participants','select') or has_table_privilege('authenticated','public.couple_members','insert')
 or has_table_privilege('authenticated','public.deep_dive_progress','select') or has_table_privilege('authenticated','public.partner_shares','select')
 or has_table_privilege('authenticated','public.anthos_account_invites','select') or has_table_privilege('authenticated','public.anthos_account_enrollments','insert')
 or has_table_privilege('authenticated','public.anthos_account_pilot_allowlist','update') then raise exception 'Direct table grant'; end if;
end $$;

-- Helper is a fixture only; in actual requests PostgREST supplies JWT claims.
create function public.fixture_identity(n int,session_n int default null) returns void language plpgsql as $$
 begin perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated',
 'sub','00000000-0000-4000-8000-'||lpad(n::text,12,'0'),
 'session_id','11111111-1111-4111-8111-'||lpad(coalesce(session_n,n)::text,12,'0'),
 'user_metadata',jsonb_build_object('role','owner','user_id','00000000-0000-4000-8000-000000000001'))::text,true); end
$$;
begin;
set local role authenticated;
do $$
declare
 a jsonb; b jsonb; code text; code2 text; code3 text; i int;
 profile constant jsonb:='{"displayName":"QA spouse","adult":true,"married":true,"consent":true,"consentVersion":"phase1-private-pilot-v1"}';
begin
 -- Unconfirmed, anonymous, expired session, and unapproved account.
 foreach i in array array[5,6,7,8] loop
  perform public.fixture_identity(i);
  begin perform public.anthos_customer_account_action('status'); raise exception 'Unauthorized identity passed: %',i;
  exception when insufficient_privilege then null; end;
 end loop;
 perform public.fixture_identity(1,2);
 begin perform public.anthos_customer_account_action('status');raise exception 'Borrowed session passed';
 exception when insufficient_privilege then null;end;
 perform public.fixture_identity(1);
 a:=public.anthos_customer_account_action('status'); if a->>'state'<>'profile-required' then raise exception 'Unexpected initial state';end if;
 begin perform public.anthos_customer_account_action('profile',profile||'{"adult":false}');raise exception 'Underage/absent consent accepted';
 exception when invalid_parameter_value then null;end;
 perform public.anthos_customer_account_action('profile',profile||'{"displayName":"QA A","user_id":"00000000-0000-4000-8000-000000000002"}');
 a:=public.anthos_customer_account_action('status');if a->>'displayName'<>'QA A' then raise exception 'Profile did not bind actor';end if;
 begin perform public.anthos_customer_account_action('create-invite','{"email":"qa2@example.test","confirm":false}');raise exception 'Inviter consent absent';
 exception when invalid_parameter_value then null;end;
 code:=(public.anthos_customer_account_action('create-invite','{"email":"qa2@example.test","confirm":true}'))->>'invitationCode';
 if code !~ '^[a-f0-9]{64}$' then raise exception 'Invalid generated token';end if;
 -- Reissuing invalidates prior code and keeps one pending invite.
 code2:=(public.anthos_customer_account_action('create-invite','{"email":"qa2@example.test","confirm":true}'))->>'invitationCode';
 if code=code2 then raise exception 'Code was reused';end if;
 a:=public.anthos_customer_account_action('status');if a->>'state'<>'awaiting-partner' or a ? 'invitationCode' then raise exception 'Pending invite exposure';end if;
 perform public.fixture_identity(3);
 perform public.anthos_customer_account_action('profile',profile||'{"displayName":"QA C"}');
 begin perform public.anthos_customer_account_action('review-invite',jsonb_build_object('token',code2));raise exception 'Other recipient could read invitation';
 exception when invalid_parameter_value then null;end;
 begin perform public.anthos_customer_account_action('accept-invite',jsonb_build_object('token',code2,'confirm',true));raise exception 'Other recipient could accept invitation';
 exception when invalid_parameter_value then null;end;
 perform public.fixture_identity(1);
 begin perform public.anthos_customer_account_action('accept-invite',jsonb_build_object('token',code2,'confirm',true));raise exception 'Inviter self accepted';
 exception when invalid_parameter_value then null;end;
 perform public.fixture_identity(2);
 begin perform public.anthos_customer_account_action('accept-invite',jsonb_build_object('token',code2,'confirm',true));raise exception 'Accepted without individual profile';
 exception when insufficient_privilege then null;end;
 perform public.anthos_customer_account_action('profile',profile||'{"displayName":"QA B"}');
 begin perform public.anthos_customer_account_action('review-invite',jsonb_build_object('token',code));raise exception 'Superseded code accepted';
 exception when invalid_parameter_value then null;end;
 a:=public.anthos_customer_account_action('review-invite',jsonb_build_object('token',code2));
 if a->>'inviterName'<>'QA A' or a ? 'email' or a ? 'user_id' then raise exception 'Incorrect review/minimization';end if;
 begin perform public.anthos_customer_account_action('accept-invite',jsonb_build_object('token',code2,'confirm',false));raise exception 'Accepted without consent';
 exception when invalid_parameter_value then null;end;
 perform public.anthos_customer_account_action('accept-invite',jsonb_build_object('token',code2,'confirm',true));
 begin perform public.anthos_customer_account_action('accept-invite',jsonb_build_object('token',code2,'confirm',true));raise exception 'Invite replay accepted';
 exception when invalid_parameter_value then null;end;
 a:=public.anthos_customer_account_action('status');if a->>'state'<>'linked' or a->>'partnerName'<>'QA A' or a->>'monthState'<>'not-assigned' then raise exception 'Wrong linked state';end if;
 begin perform public.anthos_customer_account_action('create-invite','{"email":"qa3@example.test","confirm":true}');raise exception 'Linked member created second invite';
 exception when invalid_parameter_value then null;end;
 perform public.fixture_identity(1);
 a:=public.anthos_customer_account_action('status');if a->>'partnerName'<>'QA B' then raise exception 'Partner status does not agree';end if;
 perform public.fixture_identity(3);
 code3:=(public.anthos_customer_account_action('create-invite','{"email":"qa1@example.test","confirm":true}'))->>'invitationCode';
 perform public.fixture_identity(1);
 begin perform public.anthos_customer_account_action('accept-invite',jsonb_build_object('token',code3,'confirm',true));raise exception 'Accepted second couple';
 exception when invalid_parameter_value then null;end;
 perform public.fixture_identity(4);
 perform public.anthos_customer_account_action('profile',profile||'{"displayName":"QA D"}');
 perform public.fixture_identity(3);
 code3:=(public.anthos_customer_account_action('create-invite','{"email":"qa4@example.test","confirm":true}'))->>'invitationCode';
 perform public.fixture_identity(4);
 perform public.anthos_customer_account_action('accept-invite',jsonb_build_object('token',code3,'confirm',true));
 b:=public.anthos_customer_account_action('status');if b->>'partnerName'<>'QA C' then raise exception 'Second couple failed';end if;
 perform public.fixture_identity(1);
 a:=public.anthos_customer_account_action('status');if a->>'partnerName'<>'QA B' then raise exception 'Cross-couple state leaked';end if;
 begin perform public.anthos_customer_account_action('unlink','{"confirm":false}');raise exception 'Unlink no consent';
 exception when invalid_parameter_value then null;end;
 perform public.anthos_customer_account_action('unlink','{"confirm":true}');
 if public.anthos_customer_account_action('status')->>'state'<>'unlinked' then raise exception 'Unlink failed';end if;
 perform public.fixture_identity(2);
 if public.anthos_customer_account_action('status')->>'state'<>'unlinked' then raise exception 'Partner unlink failed';end if;
 perform public.fixture_identity(1);
 code:=(public.anthos_customer_account_action('create-invite','{"email":"qa2@example.test","confirm":true}'))->>'invitationCode';
 perform public.anthos_customer_account_action('revoke-invite');
 perform public.fixture_identity(2);
 begin perform public.anthos_customer_account_action('review-invite',jsonb_build_object('token',code));raise exception 'Revoked invitation accepted';
 exception when invalid_parameter_value then null;end;
 perform public.fixture_identity(1);
 code:=(public.anthos_customer_account_action('create-invite','{"email":"qa2@example.test","confirm":true}'))->>'invitationCode';
 perform public.fixture_identity(2);
 perform public.anthos_customer_account_action('reject-invite',jsonb_build_object('token',code));
 begin perform public.anthos_customer_account_action('accept-invite',jsonb_build_object('token',code,'confirm',true));raise exception 'Declined invite accepted';
 exception when invalid_parameter_value then null;end;
end $$;
commit;

-- Direct DB inspection only by fixture owner verifies exactly two memberships
-- were committed per couple, and unlink withdrew both without deleting history.
do $$ begin
 if (select count(*) from public.couples)<>2
  or (select count(*) from public.couple_members)<>4
  or (select count(*) from public.couple_members where status='accepted')<>2
  or (select count(*) from public.couple_members where status='withdrawn')<>2 then raise exception 'Atomic link/unlink counts differ';end if;
end $$;
-- Simulate a time-expired invite and a revoked provider session.
insert into public.anthos_account_invites(inviter_id,intended_email,token_hash,created_at,expires_at)
 values('00000000-0000-4000-8000-000000000001','qa2@example.test',encode(sha256(convert_to(repeat('a',64),'UTF8')),'hex'),now()-interval '2 days',now()-interval '1 day');
delete from auth.sessions where id='11111111-1111-4111-8111-000000000001';
begin;
set local role authenticated;
do $$ begin
 perform public.fixture_identity(2);
 begin perform public.anthos_customer_account_action('review-invite',jsonb_build_object('token',repeat('a',64)));raise exception 'Expired invitation visible';
 exception when invalid_parameter_value then null;end;
 perform public.fixture_identity(1);
 begin perform public.anthos_customer_account_action('status');raise exception 'Revoked provider session accepted';
 exception when insufficient_privilege then null;end;
end $$;
commit;
select 'PHASE1_SQL_NEGATIVE_MATRIX_PASS' as verification;
