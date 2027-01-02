-- Project only real, existing Discovery script previews. No assignment writes,
-- content publication, cross-spouse solo details, or certified progress.
begin;
create function anthos_mobile_private.journey_deep_dive(a anthos_mobile_private.journey_activities,m anthos_mobile_private.journey_months,actor uuid,kind text,evidence jsonb)
returns jsonb language plpgsql stable set search_path='' as $$
declare d public.anthos_discovery_pilots; ix int; other int; mode text; ep jsonb; mine int; theirs int; st text; n int;
begin
 if kind not in ('shared-preview','solo-preview') or actor not in (m.customer_a,m.customer_b) or a.kind<>'discovery' or a.month_id<>m.id then raise exception using errcode='22023',message='Invalid Deep Dive';end if;
 mode:=case when kind='shared-preview' then 'shared' else 'solo' end;
 select * into d from public.anthos_discovery_pilots x where x.id=a.pilot_id and x.group_id=m.group_id and x.pilot_kind='discovery' and cardinality(x.customer_ids)=2 and x.customer_ids @> array[m.customer_a,m.customer_b];
 st:=case when d.id is null or evidence->>'available' is distinct from 'true' or d.retired_at is not null or d.expires_at<=clock_timestamp() then 'unavailable' when evidence->>'done' is distinct from 'true' then 'waiting-discovery' else null end;
 if st is null then
  ix:=array_position(d.customer_ids,actor)-1;other:=1-ix;
  if coalesce(d.responses->ix->'consent','false'::jsonb)<>'true'::jsonb or coalesce(d.responses->other->'consent','false'::jsonb)<>'true'::jsonb then st:='waiting-discovery';
  elsif mode='solo' and coalesce(d.stage,0)<2 then st:='waiting-shared';
  elsif coalesce(d.stage,0)<1 then st:='awaiting-content';
  else
   ep:=case when mode='shared' then d.assignment->'shared' else d.assignment->'solo'->ix end;
   if jsonb_typeof(ep) is distinct from 'object' or ep->'scriptPreview' is distinct from 'true'::jsonb or nullif(ep->>'workspaceId','') is null or nullif(ep->>'revision','') is null or jsonb_typeof(ep->'chapters') is distinct from 'array' then st:='awaiting-content';
   elsif jsonb_array_length(ep->'chapters')<>7 then st:='awaiting-content';
   elsif exists(select 1 from jsonb_array_elements(ep->'chapters') with ordinality z(ch,day) where ch->>'day' is distinct from day::text or jsonb_typeof(ch->'panels') is distinct from 'array' or case when jsonb_typeof(ch->'panels')='array' then jsonb_array_length(ch->'panels')<>6 else true end) then st:='awaiting-content';
   elsif coalesce(d.progress->ix->>mode,'') !~ '^[0-7]$' or (mode='shared' and coalesce(d.progress->other->>mode,'') !~ '^[0-7]$') then st:='unavailable';
   else
    mine:=(d.progress->ix->>mode)::int;
    if mode='shared' then theirs:=(d.progress->other->>mode)::int; end if;
    st:=case when mine=7 and mode='shared' and theirs<>7 then 'awaiting-partner' when mine=7 then 'complete' else 'continue' end;
   end if;
  end if;
 end if;
 return jsonb_build_object('kind',kind,'state',st,'available',st in ('continue','complete','awaiting-partner'),'completedChapters',mine,'totalChapters',case when mine is not null then 7 else null end);
end $$;
revoke all on function anthos_mobile_private.journey_deep_dive(anthos_mobile_private.journey_activities,anthos_mobile_private.journey_months,uuid,text,jsonb) from public,anon,authenticated,service_role;
create or replace function anthos_mobile_private.journey_action(p_action text,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare sh text; sess anthos_mobile_private.sessions;c public.anthos_customer_directory;peer uuid;l anthos_mobile_private.pair_links;m anthos_mobile_private.journey_months;
 a anthos_mobile_private.journey_activities;r jsonb;items jsonb:='[]';next_kind text;st text;available boolean;mine boolean;theirs boolean;done boolean;
 dives jsonb:='[]';preview jsonb; n int:=0;completed int:=0;cmd uuid;expected bigint;old anthos_mobile_private.journey_commands;desired boolean;h text;requested_kind text;
begin
 if p_payload is null or jsonb_typeof(p_payload)<>'object' or length(p_payload::text)>1800 or p_action is null
  or p_action not in ('journey-status','journey-start','journey-pause','journey-unpause','journey-open') then raise exception using errcode='22023',message='Invalid journey request';end if;
 perform pg_advisory_xact_lock(hashtextextended('anthos-mobile-foundation-v1',0));
 sh:=p_payload->>'sessionHash';
 if coalesce(sh,'') !~ '^[a-f0-9]{64}$' then raise exception using errcode='42501',message='Sign in required';end if;
 select * into sess from anthos_mobile_private.sessions where token_hash=sh and revoked_at is null and expires_at>clock_timestamp();
 select * into c from public.anthos_customer_directory x where x.id=sess.customer_id and x.phone_e164=sess.phone_snapshot and anthos_mobile_private.eligible(x);
 if c.id is null then raise exception using errcode='42501',message='Sign in required';end if;
 peer:=anthos_mobile_private.partner_of(c);
 select * into l from anthos_mobile_private.pair_links where group_id=c.group_id and customer_a=least(c.id,peer) and customer_b=greatest(c.id,peer);
 if peer is null or l.group_id is null or not anthos_mobile_private.valid_journey_pair(l) then raise exception using errcode='22023',message='Linked account required';end if;
 if p_action='journey-start' then
  if p_payload->'confirm' is distinct from 'true'::jsonb then raise exception using errcode='22023',message='Confirm start';end if;
  perform anthos_mobile_private.start_journey_month(l.group_id,p_payload->>'zone');
 end if;
 select * into m from anthos_mobile_private.journey_months x where x.group_id=l.group_id and x.customer_a=l.customer_a and x.customer_b=l.customer_b and x.starts_at<=clock_timestamp() and x.ends_at>clock_timestamp();
 if m.id is null then
  if p_action not in ('journey-status','journey-start') then raise exception using errcode='22023',message='No current month';end if;
  return '{"ok":true,"monthState":"not-assigned","activities":[]}'::jsonb;
 end if;
 if p_action in ('journey-pause','journey-unpause') then
  if p_payload->>'monthKey' is distinct from m.month_key::text or coalesce(p_payload->>'commandId','') !~* '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'
   or coalesce(p_payload->>'expectedRevision','') !~ '^[0-9]{1,15}$' then raise exception using errcode='22023',message='Refresh your month';end if;
  cmd:=(p_payload->>'commandId')::uuid;expected:=(p_payload->>'expectedRevision')::bigint;desired:=p_action='journey-pause';
  select * into old from anthos_mobile_private.journey_commands x where x.month_id=m.id and x.actor_id=c.id and x.command_id=cmd;
  if old.command_id is not null then
   if old.expected_revision<>expected or old.paused<>desired then raise exception using errcode='22023',message='Conflicting command retry';end if;
  else
   if m.revision<>expected then raise exception using errcode='22023',message='Refresh your month';end if;
   insert into anthos_mobile_private.journey_commands(month_id,actor_id,command_id,expected_revision,paused) values(m.id,c.id,cmd,expected,desired);
   update anthos_mobile_private.journey_months set paused=desired,revision=revision+1 where id=m.id returning * into m;
  end if;
 end if;
 if p_action='journey-open' then
  requested_kind:=p_payload->>'kind';h:=p_payload->>'handoffHash';
  if p_payload->>'monthKey' is distinct from m.month_key::text or requested_kind not in ('discovery','paraclete','shared-preview','solo-preview') or requested_kind is null or coalesce(h,'') !~ '^[a-f0-9]{64}$' then raise exception using errcode='22023',message='Refresh your month';end if;
  select * into a from anthos_mobile_private.journey_activities x where x.month_id=m.id and x.kind=case when requested_kind in ('shared-preview','solo-preview') then 'discovery' else requested_kind end;
  if a.id is null then raise exception using errcode='22023',message='Activity not assigned';end if;
  r:=anthos_mobile_private.sync_journey_activity(a,m);
  if r->>'available'<>'true' then raise exception using errcode='22023',message='Activity unavailable';end if;
  if requested_kind in ('shared-preview','solo-preview') then
   preview:=anthos_mobile_private.journey_deep_dive(a,m,c.id,requested_kind,r);
   if preview->>'available' is distinct from 'true' then raise exception using errcode='22023',message='Deep Dive unavailable';end if;
  end if;
  if (select count(*) from anthos_mobile_private.handoffs x where x.session_hash=sh and x.created_at>clock_timestamp()-interval '1 minute')>=6 then raise exception using errcode='22023',message='Wait before reopening';end if;
  insert into anthos_mobile_private.handoffs(token_hash,session_hash,customer_id,pilot_id,expires_at) values(h,sh,c.id,a.pilot_id,least(sess.expires_at,clock_timestamp()+interval '30 minutes'));
  return '{"ok":true}'::jsonb;
 end if;
 for a in select * from anthos_mobile_private.journey_activities x where x.month_id=m.id order by x.week loop
  r:=anthos_mobile_private.sync_journey_activity(a,m);
  available:=coalesce((r->>'available')::boolean,false);done:=coalesce((r->>'done')::boolean,false);
  mine:=coalesce((r->>(case when c.id=m.customer_a then 'a' else 'b' end))::boolean,false);
  theirs:=coalesce((r->>(case when c.id=m.customer_a then 'b' else 'a' end))::boolean,false);
  st:=case when done then 'complete' when not available then 'unavailable' when mine and not theirs then 'awaiting-partner' else 'continue' end;
  if a.kind='discovery' then
   dives:=jsonb_build_array(anthos_mobile_private.journey_deep_dive(a,m,c.id,'shared-preview',r),anthos_mobile_private.journey_deep_dive(a,m,c.id,'solo-preview',r));
   if next_kind is null and not m.paused and done then
    select x->>'kind' into next_kind from jsonb_array_elements(dives) x where x->>'available'='true' and x->>'state'='continue' limit 1;
   end if;
  end if;
  n:=n+1;if done then completed:=completed+1;end if;
  if next_kind is null and not done and available and not m.paused then next_kind:=a.kind;end if;
  items:=items||jsonb_build_array(jsonb_build_object('kind',a.kind,'week',a.week,'state',st,'available',available));
 end loop;
 return jsonb_build_object('ok',true,'monthState',case when m.paused then 'paused' else 'assigned' end,'monthKey',m.month_key::text,'zone',m.zone,'revision',m.revision,
  'planVersion',m.plan_version,'shared',jsonb_build_object('done',completed,'total',n),'comicAssigned',false,'nextKind',next_kind,'activities',items,'deepDives',dives);
end $$;
commit;
