-- Real monthly/annual evidence, separate preview chapters from approved milestones.
-- No new source assignments, content changes, publication or customer consent.
begin;
create table anthos_mobile_private.journey_preview_evidence(
 activity_id uuid not null references anthos_mobile_private.journey_activities(id),
 source_revision bigint not null check(source_revision>=0),
 shared_digest text, solo_a_digest text, solo_b_digest text,
 shared_a smallint not null check(shared_a between 0 and 7),
 shared_b smallint not null check(shared_b between 0 and 7),
 solo_a smallint not null check(solo_a between 0 and 7),
 solo_b smallint not null check(solo_b between 0 and 7),
 observed_at timestamptz not null default clock_timestamp(),
 primary key(activity_id,source_revision),
 check(shared_digest is not null or (shared_a=0 and shared_b=0)),
 check(solo_a_digest is not null or solo_a=0),
 check(solo_b_digest is not null or solo_b=0)
);
alter table anthos_mobile_private.journey_preview_evidence enable row level security;
revoke all on anthos_mobile_private.journey_preview_evidence from public,anon,authenticated,service_role;

-- A digest is evidence of exactly one actual script assignment; never certify it.
create function anthos_mobile_private.preview_digest(ep jsonb)
returns text language plpgsql immutable set search_path='' as $$
begin
 if jsonb_typeof(ep) is distinct from 'object' or ep->'scriptPreview' is distinct from 'true'::jsonb or nullif(ep->>'workspaceId','') is null or nullif(ep->>'revision','') is null or jsonb_typeof(ep->'chapters') is distinct from 'array' then return null;end if;
 if jsonb_array_length(ep->'chapters')<>7 then return null;end if;
 if exists(select 1 from jsonb_array_elements(ep->'chapters') with ordinality z(ch,day) where ch->>'day' is distinct from day::text or jsonb_typeof(ch->'panels') is distinct from 'array' or case when jsonb_typeof(ch->'panels')='array' then jsonb_array_length(ch->'panels')<>6 else true end) then return null;end if;
 return encode(sha256(convert_to(ep::text,'UTF8')),'hex');
end $$;
create function anthos_mobile_private.preview_count(v jsonb)
returns smallint language sql immutable set search_path='' as $$
 select case when coalesce(v#>>'{}','') ~ '^[0-7]$' and jsonb_typeof(v)='number' then (v#>>'{}')::smallint else 0::smallint end
$$;

-- Active owning source records can establish new facts. After expiry/retirement
-- retain only previously observed facts still supported by the same assignment.
-- Replayed revisions never add progress. Withdrawals remove the projection.
create function anthos_mobile_private.sync_journey_preview(a anthos_mobile_private.journey_activities,m anthos_mobile_private.journey_months)
returns anthos_mobile_private.journey_preview_evidence language plpgsql set search_path='' as $$
declare d public.anthos_discovery_pilots;e anthos_mobile_private.journey_preview_evidence;v anthos_mobile_private.journey_preview_evidence;ia int;ib int;active boolean;
begin
 if a.kind<>'discovery' or a.month_id<>m.id then return null;end if;
 select * into d from public.anthos_discovery_pilots x where x.id=a.pilot_id and x.group_id=m.group_id and x.pilot_kind='discovery' and cardinality(x.customer_ids)=2 and x.customer_ids @> array[m.customer_a,m.customer_b];
 if d.id is null then return null;end if;
 select * into e from anthos_mobile_private.journey_preview_evidence x where x.activity_id=a.id order by x.source_revision desc limit 1;
 v.activity_id:=a.id;v.source_revision:=d.revision;v.shared_a:=0;v.shared_b:=0;v.solo_a:=0;v.solo_b:=0;
 active:=d.retired_at is null and d.expires_at>clock_timestamp();
 ia:=array_position(d.customer_ids,m.customer_a)-1;ib:=array_position(d.customer_ids,m.customer_b)-1;
 if coalesce(d.responses->ia->'consent'='true'::jsonb,false) and coalesce(d.responses->ib->'consent'='true'::jsonb,false) and coalesce(d.stage,0)>=1 then
  v.shared_digest:=anthos_mobile_private.preview_digest(d.assignment->'shared');
  v.solo_a_digest:=anthos_mobile_private.preview_digest(d.assignment->'solo'->ia);
  v.solo_b_digest:=anthos_mobile_private.preview_digest(d.assignment->'solo'->ib);
  if v.shared_digest is not null then v.shared_a:=anthos_mobile_private.preview_count(d.progress->ia->'shared');v.shared_b:=anthos_mobile_private.preview_count(d.progress->ib->'shared');end if;
  if coalesce(d.stage,0)>=2 and v.shared_a=7 and v.shared_b=7 then
   if v.solo_a_digest is not null then v.solo_a:=anthos_mobile_private.preview_count(d.progress->ia->'solo');end if;
   if v.solo_b_digest is not null then v.solo_b:=anthos_mobile_private.preview_count(d.progress->ib->'solo');end if;
  end if;
 end if;
 if not active then
  if v.shared_digest is distinct from e.shared_digest then v.shared_digest:=null;v.shared_a:=0;v.shared_b:=0;else v.shared_a:=least(v.shared_a,coalesce(e.shared_a,0));v.shared_b:=least(v.shared_b,coalesce(e.shared_b,0));end if;
  if v.solo_a_digest is distinct from e.solo_a_digest then v.solo_a_digest:=null;v.solo_a:=0;else v.solo_a:=least(v.solo_a,coalesce(e.solo_a,0));end if;
  if v.solo_b_digest is distinct from e.solo_b_digest then v.solo_b_digest:=null;v.solo_b:=0;else v.solo_b:=least(v.solo_b,coalesce(e.solo_b,0));end if;
 end if;
 if e.source_revision is not null and d.revision<=e.source_revision then
  -- Detect unversioned contradictory source mutations; never manufacture facts.
  if d.revision<>e.source_revision or row(v.shared_digest,v.solo_a_digest,v.solo_b_digest,v.shared_a,v.shared_b,v.solo_a,v.solo_b) is distinct from row(e.shared_digest,e.solo_a_digest,e.solo_b_digest,e.shared_a,e.shared_b,e.solo_a,e.solo_b) then return null;end if;
  return e;
 end if;
 insert into anthos_mobile_private.journey_preview_evidence(activity_id,source_revision,shared_digest,solo_a_digest,solo_b_digest,shared_a,shared_b,solo_a,solo_b)
  values(v.activity_id,v.source_revision,v.shared_digest,v.solo_a_digest,v.solo_b_digest,v.shared_a,v.shared_b,v.solo_a,v.solo_b) on conflict do nothing;
 select * into e from anthos_mobile_private.journey_preview_evidence x where x.activity_id=a.id and x.source_revision=d.revision;
 if row(v.shared_digest,v.solo_a_digest,v.solo_b_digest,v.shared_a,v.shared_b,v.solo_a,v.solo_b) is distinct from row(e.shared_digest,e.solo_a_digest,e.solo_b_digest,e.shared_a,e.shared_b,e.solo_a,e.solo_b) then return null;end if;
 return e;
end $$;

-- Capture revisions when the owning activity changes, not only on dashboard visits.
-- Existing source updates remain authoritative; no writes to the source itself.
create function anthos_mobile_private.capture_journey_source()
returns trigger language plpgsql security definer set search_path='' as $$
declare a anthos_mobile_private.journey_activities;m anthos_mobile_private.journey_months;
begin
 select * into a from anthos_mobile_private.journey_activities x where x.pilot_id=new.id;
 if a.id is null then return new;end if;
 select * into m from anthos_mobile_private.journey_months x where x.id=a.month_id;
 perform anthos_mobile_private.sync_journey_activity(a,m);
 if a.kind='discovery' then perform anthos_mobile_private.sync_journey_preview(a,m);end if;
 return new;
end $$;
create trigger anthos_capture_journey_source after update of revision on public.anthos_discovery_pilots
 for each row when(old.revision is distinct from new.revision) execute function anthos_mobile_private.capture_journey_source();

-- Exact pair is rechecked in the caller. Calendar year uses the pinned calendar
-- timezone; only actual assigned months enter the denominator. No sibling Solo
-- progress, assignment digests, IDs or responses leave this function.
create function anthos_mobile_private.journey_year(l anthos_mobile_private.pair_links,actor uuid,zone text)
returns jsonb language plpgsql set search_path='' as $$
declare yr int; start_date date; m anthos_mobile_private.journey_months;a anthos_mobile_private.journey_activities;
 p anthos_mobile_private.journey_preview_evidence;r jsonb; months jsonb:='[]'; n int;done int;sh_total int;sh_done int;solo_total int;solo_done int;own_shared int;
begin
 if actor not in (l.customer_a,l.customer_b) or not anthos_mobile_private.valid_journey_pair(l) then raise exception using errcode='42501',message='Linked account required';end if;
 yr:=extract(year from clock_timestamp() at time zone coalesce(zone,'UTC'))::int;start_date:=make_date(yr,1,1);
 for m in select x.* from anthos_mobile_private.journey_months x where x.group_id=l.group_id and x.customer_a=l.customer_a and x.customer_b=l.customer_b and x.month_key>=start_date and x.month_key< (start_date+interval '1 year')::date and x.starts_at<=clock_timestamp() order by month_key loop
  n:=0;done:=0;sh_total:=0;sh_done:=0;solo_total:=0;solo_done:=0;own_shared:=0;
  for a in select x.* from anthos_mobile_private.journey_activities x where x.month_id=m.id loop
   r:=anthos_mobile_private.sync_journey_activity(a,m);n:=n+1;
   if r->>'done'='true' then done:=done+1;end if;
   if a.kind='discovery' then
    p:=anthos_mobile_private.sync_journey_preview(a,m);
    if p.shared_digest is not null then sh_total:=7;sh_done:=least(p.shared_a,p.shared_b);own_shared:=case when actor=m.customer_a then p.shared_a else p.shared_b end;end if;
    if (case when actor=m.customer_a then p.solo_a_digest else p.solo_b_digest end) is not null then solo_total:=7;solo_done:=case when actor=m.customer_a then p.solo_a else p.solo_b end;end if;
   end if;
  end loop;
  months:=months||jsonb_build_array(jsonb_build_object('monthKey',m.month_key::text,'milestones',jsonb_build_object('done',done,'total',n),
   'sharedPreview',jsonb_build_object('done',sh_done,'total',sh_total,'mine',own_shared),'soloPreview',jsonb_build_object('done',solo_done,'total',solo_total),
   'approvedSharedPages',jsonb_build_object('done',0,'total',0)));
 end loop;
 return jsonb_build_object('year',yr,'months',months);
end $$;
revoke all on function anthos_mobile_private.preview_digest(jsonb),anthos_mobile_private.preview_count(jsonb),
 anthos_mobile_private.sync_journey_preview(anthos_mobile_private.journey_activities,anthos_mobile_private.journey_months),
 anthos_mobile_private.capture_journey_source(),anthos_mobile_private.journey_year(anthos_mobile_private.pair_links,uuid,text)
 from public,anon,authenticated,service_role;
create or replace function anthos_mobile_private.sync_journey_activity(a anthos_mobile_private.journey_activities,m anthos_mobile_private.journey_months)
returns jsonb language plpgsql set search_path='' as $$
declare d public.anthos_discovery_pilots;e anthos_mobile_private.journey_evidence;ia int;ib int;aa boolean;ab boolean;fin boolean;available boolean;
begin
 select * into d from public.anthos_discovery_pilots x where x.id=a.pilot_id and x.group_id=m.group_id and x.pilot_kind=a.kind and cardinality(x.customer_ids)=2 and x.customer_ids @> array[m.customer_a,m.customer_b];
 if d.id is null then return '{"available":false,"a":false,"b":false,"done":false}'::jsonb;end if;
 available:=d.retired_at is null and d.expires_at>clock_timestamp();
 select * into e from anthos_mobile_private.journey_evidence x where x.activity_id=a.id order by x.source_revision desc limit 1;
 ia:=array_position(d.customer_ids,m.customer_a)-1;ib:=array_position(d.customer_ids,m.customer_b)-1;
 aa:=coalesce(d.responses->ia->'consent'='true'::jsonb,false);ab:=coalesce(d.responses->ib->'consent'='true'::jsonb,false);
 fin:=aa and ab and (a.kind='discovery' or (jsonb_typeof(d.paraclete->'finalized') is not distinct from 'object' and nullif(d.paraclete->'finalized'->>'at','') is not null and nullif(d.paraclete->'finalized'->>'date','') is not null));
 if not available then aa:=aa and coalesce(e.accepted_a,false);ab:=ab and coalesce(e.accepted_b,false);fin:=fin and coalesce(e.finalized,false);end if;
 if e.source_revision is null or d.revision>e.source_revision then
  insert into anthos_mobile_private.journey_evidence(activity_id,source_revision,accepted_a,accepted_b,finalized) values(a.id,d.revision,aa,ab,fin) on conflict do nothing;
  select * into e from anthos_mobile_private.journey_evidence x where x.activity_id=a.id and x.source_revision=d.revision;
  if aa is distinct from e.accepted_a or ab is distinct from e.accepted_b or fin is distinct from e.finalized then return jsonb_build_object('available',false,'a',false,'b',false,'done',false);end if;
 elsif d.revision=e.source_revision and (aa is distinct from e.accepted_a or ab is distinct from e.accepted_b or fin is distinct from e.finalized) then
  -- A source mutation without revision is not new trusted progress. Fail closed
  -- for this projection; do not replace an immutable observation.
  return jsonb_build_object('available',false,'a',false,'b',false,'done',false);
 elsif d.revision<e.source_revision then
  return jsonb_build_object('available',false,'a',false,'b',false,'done',false);
 end if;
 return jsonb_build_object('available',available,'a',e.accepted_a,'b',e.accepted_b,'done',e.finalized);
end $$;

create or replace function anthos_mobile_private.journey_action(p_action text,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare sh text; sess anthos_mobile_private.sessions;c public.anthos_customer_directory;peer uuid;l anthos_mobile_private.pair_links;m anthos_mobile_private.journey_months;
 a anthos_mobile_private.journey_activities;r jsonb;items jsonb:='[]';next_kind text;st text;available boolean;mine boolean;theirs boolean;done boolean;
 dives jsonb:='[]';preview jsonb;year_data jsonb;year_zone text; n int:=0;completed int:=0;cmd uuid;expected bigint;old anthos_mobile_private.journey_commands;desired boolean;h text;requested_kind text;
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
  select x.zone into year_zone from anthos_mobile_private.journey_months x where x.group_id=l.group_id and x.customer_a=l.customer_a and x.customer_b=l.customer_b and x.starts_at<=clock_timestamp() order by x.starts_at desc limit 1;
  return jsonb_build_object('ok',true,'monthState','not-assigned','activities','[]'::jsonb,'year',anthos_mobile_private.journey_year(l,c.id,coalesce(year_zone,'UTC')));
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
  'planVersion',m.plan_version,'shared',jsonb_build_object('done',completed,'total',n),'comicAssigned',false,'nextKind',next_kind,'activities',items,'deepDives',dives,'year',anthos_mobile_private.journey_year(l,c.id,m.zone));
end $$;
commit;
