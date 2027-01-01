-- R05/R06: bind account-issued handoffs to their exact verified browser session and current pair consent.
-- Preserve legacy pilot invitations and customer records; no table writes or new grants.
begin;
create or replace function anthos_mobile_private.mobile_action(p_action text,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 c public.anthos_customer_directory; peer uuid; partner_name text; phone text;
 h text; sh text; link anthos_mobile_private.login_links; sess anthos_mobile_private.sessions;
 l anthos_mobile_private.pair_links; handoff anthos_mobile_private.handoffs;
 d public.anthos_discovery_pilots; items jsonb:='[]'; kind text; state text;
 pair_state text; mine boolean; mutual boolean; idx int; consented boolean; completed boolean;
begin
 if p_payload is null or jsonb_typeof(p_payload)<>'object' or length(p_payload::text)>1500
  or p_action is null or p_action not in ('request','redeem','status','signout','pair-approve','pair-withdraw','resume','resolve-handoff')
 then raise exception using errcode='22023',message='Invalid mobile request';end if;
 -- Serialize login issuance/consumption, pair consent and handoff creation.
 -- A small early-stage deployment; no per-customer race or duplicate send.
 perform pg_advisory_xact_lock(hashtextextended('anthos-mobile-foundation-v1',0));
 if p_action='request' then
  phone:=p_payload->>'phone';h:=p_payload->>'linkHash';
  if coalesce(phone,'') !~ '^[+][1-9][0-9]{7,14}$' or coalesce(h,'') !~ '^[a-f0-9]{64}$' then
   raise exception using errcode='22023',message='Invalid request';end if;
  select x.* into c from public.anthos_customer_directory x where x.phone_e164=phone and anthos_mobile_private.eligible(x)
    and x.sms_consent_at is not null and x.sms_disclosure_version is not null
    and not exists(select 1 from public.anthos_jj41_sms_suppression t where t.phone_e164=phone);
  -- Generic response for an unknown, ineligible, opted-out or throttled number.
  if c.id is null then return '{"ok":true,"send":false}'::jsonb;end if;
  if exists(select 1 from anthos_mobile_private.login_links x where x.customer_id=c.id and x.created_at>clock_timestamp()-interval '60 seconds')
   or (select count(*) from anthos_mobile_private.login_links x where x.customer_id=c.id and x.created_at>clock_timestamp()-interval '1 hour')>=3
   or (select count(*) from anthos_mobile_private.login_links x where x.customer_id=c.id and x.created_at>clock_timestamp()-interval '24 hours')>=6
   or (select count(*) from anthos_mobile_private.login_links x where x.created_at>clock_timestamp()-interval '1 hour')>=30
  then return '{"ok":true,"send":false}'::jsonb;end if;
  update anthos_mobile_private.login_links set revoked_at=clock_timestamp() where customer_id=c.id and consumed_at is null and revoked_at is null;
  insert into anthos_mobile_private.login_links(token_hash,customer_id,phone_snapshot,expires_at)
  values(h,c.id,phone,clock_timestamp()+interval '10 minutes');
  return '{"ok":true,"send":true}'::jsonb;
 end if;
 if p_action='redeem' then
  h:=p_payload->>'linkHash';sh:=p_payload->>'sessionHash';
  if coalesce(h,'') !~ '^[a-f0-9]{64}$' or coalesce(sh,'') !~ '^[a-f0-9]{64}$' then raise exception using errcode='42501',message='Link unavailable';end if;
  select * into link from anthos_mobile_private.login_links where token_hash=h and consumed_at is null
   and revoked_at is null and expires_at>clock_timestamp() for update;
  select * into c from public.anthos_customer_directory x where x.id=link.customer_id and x.phone_e164=link.phone_snapshot and anthos_mobile_private.eligible(x);
  if c.id is null then raise exception using errcode='42501',message='Link unavailable';end if;
  update anthos_mobile_private.login_links set consumed_at=clock_timestamp() where token_hash=h;
  insert into anthos_mobile_private.sessions(token_hash,customer_id,phone_snapshot,expires_at)
  values(sh,c.id,c.phone_e164,clock_timestamp()+interval '90 days') returning * into sess;
  return jsonb_build_object('ok',true,'sessionMaxAge',greatest(0, floor(extract(epoch from sess.expires_at-clock_timestamp()))::int));
 end if;
 if p_action='resolve-handoff' then
  h:=p_payload->>'handoffHash';
  if coalesce(h,'') !~ '^[a-f0-9]{64}$' then raise exception using errcode='42501',message='Invitation unavailable';end if;
  select * into handoff from anthos_mobile_private.handoffs where token_hash=h and expires_at>clock_timestamp();
  sh:=p_payload->>'sessionHash';
  if handoff.token_hash is null or coalesce(sh,'') !~ '^[a-f0-9]{64}$' or sh is distinct from handoff.session_hash then
   raise exception using errcode='42501',message='Invitation unavailable';end if;
 else sh:=p_payload->>'sessionHash';end if;
 if coalesce(sh,'') !~ '^[a-f0-9]{64}$' then raise exception using errcode='42501',message='Sign in required';end if;
 select * into sess from anthos_mobile_private.sessions where token_hash=sh and revoked_at is null and expires_at>clock_timestamp();
 select * into c from public.anthos_customer_directory x where x.id=sess.customer_id and x.phone_e164=sess.phone_snapshot and anthos_mobile_private.eligible(x);
 if c.id is null then raise exception using errcode='42501',message='Sign in required';end if;
 if p_action='signout' then
  update anthos_mobile_private.sessions set revoked_at=clock_timestamp() where token_hash=sh;
  return '{"ok":true}'::jsonb;
 end if;
 -- A returning browser with a still-valid session renews the idle window.
 -- No renewal for expired/revoked sessions or activity bearer handoffs.
 -- Bound the absolute lifetime to one year, preserve explicit sign-out.
 if p_action='status' then
  update anthos_mobile_private.sessions set expires_at=least(created_at+interval '365 days',clock_timestamp()+interval '90 days')
  where token_hash=sh and revoked_at is null and expires_at>clock_timestamp()
  returning * into sess;
  if sess.token_hash is null or sess.expires_at<=clock_timestamp() then raise exception using errcode='42501',message='Sign in required';end if;
 end if;
 peer:=anthos_mobile_private.partner_of(c);
 if peer is not null then
  select * into l from anthos_mobile_private.pair_links where group_id=c.group_id;
  if l.group_id is not null and (l.customer_a<>least(c.id,peer) or l.customer_b<>greatest(c.id,peer)) then peer:=null;end if;
 end if;
 mutual:=peer is not null and anthos_mobile_private.linked(c,peer);
 if p_action in ('pair-approve','pair-withdraw') then
  if p_payload->'confirm' is distinct from 'true'::jsonb or peer is null or
   coalesce(p_payload->>'expectedRevision','') is distinct from coalesce(l.revision,0)::text then
    raise exception using errcode='22023',message='Refresh your spouse connection';end if;
  if p_action='pair-withdraw' then
   update anthos_mobile_private.pair_links set consent_a=null,consent_b=null,revision=revision+1 where group_id=c.group_id;
  else
   insert into anthos_mobile_private.pair_links(group_id,customer_a,customer_b) values(c.group_id,least(c.id,peer),greatest(c.id,peer)) on conflict do nothing;
   update anthos_mobile_private.pair_links set consent_a=case when customer_a=c.id then coalesce(consent_a,clock_timestamp()) else consent_a end,
    consent_b=case when customer_b=c.id then coalesce(consent_b,clock_timestamp()) else consent_b end,revision=revision+1 where group_id=c.group_id;
  end if;
  select * into l from anthos_mobile_private.pair_links where group_id=c.group_id;
  mutual:=anthos_mobile_private.linked(c,peer);
 end if;
 if p_action in ('resume','resolve-handoff') then
  if not mutual then raise exception using errcode='42501',message='Both spouses must connect first';end if;
  if p_action='resume' then
   kind:=p_payload->>'kind';h:=p_payload->>'handoffHash';
   if kind not in ('discovery','paraclete') or kind is null or coalesce(h,'') !~ '^[a-f0-9]{64}$' then raise exception using errcode='22023',message='Invalid activity';end if;
   select * into d from public.anthos_discovery_pilots x where x.group_id=c.group_id and x.pilot_kind=kind and x.retired_at is null
    and x.expires_at>clock_timestamp() and cardinality(x.customer_ids)=2 and x.customer_ids @> array[c.id,peer];
   if d.id is null then raise exception using errcode='22023',message='Activity unavailable';end if;
   if (select count(*) from anthos_mobile_private.handoffs x where x.session_hash=sh and x.created_at>clock_timestamp()-interval '1 minute')>=6 then raise exception using errcode='22023',message='Wait before reopening';end if;
   insert into anthos_mobile_private.handoffs(token_hash,session_hash,customer_id,pilot_id,expires_at)
   values(h,sh,c.id,d.id,least(sess.expires_at,clock_timestamp()+interval '30 minutes'));
   return '{"ok":true}'::jsonb;
  end if;
  -- A withdrawn and subsequently re-approved connection must not revive old handoffs.
  if handoff.created_at < greatest(l.consent_a,l.consent_b) then raise exception using errcode='42501',message='Invitation unavailable';end if;
  select * into d from public.anthos_discovery_pilots x where x.id=handoff.pilot_id and x.group_id=c.group_id and x.retired_at is null
   and x.expires_at>clock_timestamp() and cardinality(x.customer_ids)=2 and x.customer_ids @> array[c.id,peer] and handoff.customer_id=c.id;
  if d.id is null then raise exception using errcode='42501',message='Invitation unavailable';end if;
  return jsonb_build_object('ok',true,'pilotId',d.id,'customerId',c.id);
 end if;
 -- Status returns only the actor's name, explicit mutual link, and minimal
 -- actual activity flags. Never expose raw responses, phone, IDs, or tokens.
 if peer is null then pair_state:='needs-verified-spouse';
 elsif mutual then pair_state:='linked';select coalesce(nullif(first_name,''),display_name) into partner_name from public.anthos_customer_directory where id=peer;
 elsif (case when l.customer_a=c.id then l.consent_a else l.consent_b end) is not null then pair_state:='awaiting-partner';
 else pair_state:='confirm';end if;
 if mutual then
  foreach kind in array array['discovery','paraclete'] loop
   select * into d from public.anthos_discovery_pilots x where x.group_id=c.group_id and x.pilot_kind=kind and x.retired_at is null
    and x.expires_at>clock_timestamp() and cardinality(x.customer_ids)=2 and x.customer_ids @> array[c.id,peer];
   if d.id is null then continue;end if;
   idx:=array_position(d.customer_ids,c.id)-1;
   mine:=coalesce(d.responses->idx->'consent'='true'::jsonb,false);
   consented:=mine and coalesce(d.responses->(1-idx)->'consent'='true'::jsonb,false);
   completed:=case when kind='discovery' then consented else consented and jsonb_typeof(d.paraclete->'finalized')='object'
    and nullif(d.paraclete->'finalized'->>'at','') is not null and nullif(d.paraclete->'finalized'->>'date','') is not null end;
   state:=case when completed then 'complete' when mine and not consented then 'awaiting-partner' else 'continue' end;
   items:=items||jsonb_build_array(jsonb_build_object('kind',kind,'state',state));
  end loop;
 end if;
 return jsonb_build_object('ok',true,'name',coalesce(nullif(c.first_name,''),c.display_name),'pairState',pair_state,
  'partnerName',partner_name,'pairRevision',coalesce(l.revision,0),'activities',items,
  'sessionMaxAge',greatest(0,floor(extract(epoch from sess.expires_at-clock_timestamp()))::int));
end $$;
revoke all on function anthos_mobile_private.mobile_action(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function anthos_mobile_private.mobile_action(text,jsonb) to service_role;
commit;
