-- Additive live mobile journey. Existing registrations, invitations and content are not rewritten.
begin;
create table anthos_mobile_private.journey_months(
 id uuid primary key default gen_random_uuid(),
 group_id uuid not null references anthos_mobile_private.pair_links(group_id),
 customer_a uuid not null references public.anthos_customer_directory(id),
 customer_b uuid not null references public.anthos_customer_directory(id),
 month_key date not null check(extract(day from month_key)=1),
 zone text not null, starts_at timestamptz not null, ends_at timestamptz not null,
 plan_version text not null default 'continuation-v1',
 paused boolean not null default false, revision bigint not null default 0,
 created_at timestamptz not null default clock_timestamp(),
 unique(group_id,month_key),check(customer_a<customer_b and starts_at<ends_at)
);
create table anthos_mobile_private.journey_activities(
 id uuid primary key default gen_random_uuid(),
 month_id uuid not null references anthos_mobile_private.journey_months(id),
 pilot_id uuid not null unique references public.anthos_discovery_pilots(id),
 kind text not null check(kind in ('discovery','paraclete')),
 week smallint not null check((kind='discovery' and week=1) or (kind='paraclete' and week=3)),
 assigned_at timestamptz not null default clock_timestamp(),
 unique(month_id,kind)
);
create table anthos_mobile_private.journey_evidence(
 activity_id uuid not null references anthos_mobile_private.journey_activities(id),
 source_revision bigint not null check(source_revision>=0),
 accepted_a boolean not null, accepted_b boolean not null, finalized boolean not null,
 observed_at timestamptz not null default clock_timestamp(),
 primary key(activity_id,source_revision)
);
create table anthos_mobile_private.journey_commands(
 month_id uuid not null references anthos_mobile_private.journey_months(id),
 actor_id uuid not null references public.anthos_customer_directory(id),
 command_id uuid not null, expected_revision bigint not null, paused boolean not null,
 primary key(month_id,actor_id,command_id)
);
alter table anthos_mobile_private.journey_months enable row level security;
alter table anthos_mobile_private.journey_activities enable row level security;
alter table anthos_mobile_private.journey_evidence enable row level security;
alter table anthos_mobile_private.journey_commands enable row level security;
revoke all on anthos_mobile_private.journey_months,anthos_mobile_private.journey_activities,anthos_mobile_private.journey_evidence,anthos_mobile_private.journey_commands from public,anon,authenticated,service_role;

-- Internal-only exact-pair validation. Neither month nor actors are selected by the browser.
create function anthos_mobile_private.valid_journey_pair(p anthos_mobile_private.pair_links)
returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from public.anthos_customer_directory a join public.anthos_customer_directory b on b.id=p.customer_b
 where a.id=p.customer_a and p.group_id=a.group_id and p.group_id=b.group_id and p.consent_a is not null and p.consent_b is not null
 and anthos_mobile_private.eligible(a) and anthos_mobile_private.eligible(b)
 and anthos_mobile_private.partner_of(a)=b.id and anthos_mobile_private.partner_of(b)=a.id)
$$;

-- Internal-only, called by the authenticated action or explicitly by the operator.
-- Keep already observed calendar boundaries fixed. Do not reassign an earlier
-- pilot to a new month or invent unassigned activities. This is a carryover plan,
-- not an assertion that a new monthly theme or seven-page comic was assigned.
create function anthos_mobile_private.start_journey_month(p_group uuid,p_zone text)
returns uuid language plpgsql set search_path='' as $$
declare l anthos_mobile_private.pair_links;m anthos_mobile_private.journey_months;mid uuid;k date;start_at timestamptz;end_at timestamptz;prior_end timestamptz;
 d public.anthos_discovery_pilots; assigned int:=0;
begin
 perform pg_advisory_xact_lock(hashtextextended('anthos-mobile-foundation-v1',0));
 select * into l from anthos_mobile_private.pair_links where group_id=p_group;
 if l.group_id is null or not anthos_mobile_private.valid_journey_pair(l) then raise exception using errcode='22023',message='Linked pair required';end if;
 select * into m from anthos_mobile_private.journey_months x where x.group_id=p_group and x.customer_a=l.customer_a and x.customer_b=l.customer_b and x.starts_at<=clock_timestamp() and x.ends_at>clock_timestamp();
 if m.id is not null then return m.id;end if;
 if p_zone is null or length(p_zone)>80 or not exists(select 1 from pg_timezone_names where name=p_zone) then raise exception using errcode='22023',message='Invalid time zone';end if;
 k:=date_trunc('month',clock_timestamp() at time zone p_zone)::date;
 start_at:=k::timestamp at time zone p_zone;end_at:=(k+interval '1 month')::timestamp at time zone p_zone;
 select max(x.ends_at) into prior_end from anthos_mobile_private.journey_months x where x.group_id=p_group and x.month_key<k;
 if prior_end is not null and prior_end>start_at then start_at:=prior_end;end if;
 if start_at>clock_timestamp() or end_at<=clock_timestamp() or exists(select 1 from anthos_mobile_private.journey_months x where x.group_id=p_group and (x.month_key=k or (x.starts_at<end_at and x.ends_at>start_at))) then raise exception using errcode='22023',message='Journey period already assigned';end if;
 -- No assignment unless at least one exact active source is unassigned.
 if not exists(select 1 from public.anthos_discovery_pilots x where x.group_id=p_group and x.pilot_kind in ('discovery','paraclete') and x.retired_at is null and x.expires_at>clock_timestamp() and cardinality(x.customer_ids)=2 and x.customer_ids @> array[l.customer_a,l.customer_b] and not exists(select 1 from anthos_mobile_private.journey_activities a where a.pilot_id=x.id)) then return null;end if;
 insert into anthos_mobile_private.journey_months(group_id,customer_a,customer_b,month_key,zone,starts_at,ends_at) values(p_group,l.customer_a,l.customer_b,k,p_zone,start_at,end_at) returning id into mid;
 for d in select distinct on(x.pilot_kind) x.* from public.anthos_discovery_pilots x where x.group_id=p_group and x.pilot_kind in ('discovery','paraclete') and x.retired_at is null and x.expires_at>clock_timestamp() and cardinality(x.customer_ids)=2 and x.customer_ids @> array[l.customer_a,l.customer_b] and not exists(select 1 from anthos_mobile_private.journey_activities a where a.pilot_id=x.id) order by x.pilot_kind,x.created_at desc,x.id loop
  insert into anthos_mobile_private.journey_activities(month_id,pilot_id,kind,week) values(mid,d.id,d.pilot_kind,case when d.pilot_kind='discovery' then 1 else 3 end);
  assigned:=assigned+1;
 end loop;
 if assigned=0 then raise exception using errcode='22023',message='No approved activity available';end if;
 return mid;
end $$;

-- Snapshot authoritative source revisions. The browser cannot write completion.
-- Expired/retired records may downgrade earlier evidence but cannot create new positive evidence.
create function anthos_mobile_private.sync_journey_activity(a anthos_mobile_private.journey_activities,m anthos_mobile_private.journey_months)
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
  insert into anthos_mobile_private.journey_evidence(activity_id,source_revision,accepted_a,accepted_b,finalized) values(a.id,d.revision,aa,ab,fin);
  select * into e from anthos_mobile_private.journey_evidence x where x.activity_id=a.id and x.source_revision=d.revision;
 elsif d.revision=e.source_revision and (aa is distinct from e.accepted_a or ab is distinct from e.accepted_b or fin is distinct from e.finalized) then
  -- A source mutation without revision is not new trusted progress. Fail closed
  -- for this projection; do not replace an immutable observation.
  return jsonb_build_object('available',false,'a',false,'b',false,'done',false);
 elsif d.revision<e.source_revision then
  return jsonb_build_object('available',false,'a',false,'b',false,'done',false);
 end if;
 return jsonb_build_object('available',available,'a',e.accepted_a,'b',e.accepted_b,'done',e.finalized);
end $$;

create function anthos_mobile_private.journey_action(p_action text,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare sh text; sess anthos_mobile_private.sessions;c public.anthos_customer_directory;peer uuid;l anthos_mobile_private.pair_links;m anthos_mobile_private.journey_months;
 a anthos_mobile_private.journey_activities;r jsonb;items jsonb:='[]';next_kind text;st text;available boolean;mine boolean;theirs boolean;done boolean;
 n int:=0;completed int:=0;cmd uuid;expected bigint;old anthos_mobile_private.journey_commands;desired boolean;h text;requested_kind text;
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
  if p_payload->>'monthKey' is distinct from m.month_key::text or requested_kind not in ('discovery','paraclete') or requested_kind is null or coalesce(h,'') !~ '^[a-f0-9]{64}$' then raise exception using errcode='22023',message='Refresh your month';end if;
  select * into a from anthos_mobile_private.journey_activities x where x.month_id=m.id and x.kind=requested_kind;
  if a.id is null then raise exception using errcode='22023',message='Activity not assigned';end if;
  r:=anthos_mobile_private.sync_journey_activity(a,m);
  if r->>'available'<>'true' then raise exception using errcode='22023',message='Activity unavailable';end if;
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
  n:=n+1;if done then completed:=completed+1;end if;
  if next_kind is null and not done and available and not m.paused then next_kind:=a.kind;end if;
  items:=items||jsonb_build_array(jsonb_build_object('kind',a.kind,'week',a.week,'state',st,'available',available));
 end loop;
 return jsonb_build_object('ok',true,'monthState',case when m.paused then 'paused' else 'assigned' end,'monthKey',m.month_key::text,'zone',m.zone,'revision',m.revision,
  'planVersion',m.plan_version,'shared',jsonb_build_object('done',completed,'total',n),'comicAssigned',false,'nextKind',next_kind,'activities',items);
end $$;
revoke all on function anthos_mobile_private.valid_journey_pair(anthos_mobile_private.pair_links),
 anthos_mobile_private.start_journey_month(uuid,text),
 anthos_mobile_private.sync_journey_activity(anthos_mobile_private.journey_activities,anthos_mobile_private.journey_months),
 anthos_mobile_private.journey_action(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function anthos_mobile_private.journey_action(text,jsonb) to service_role;
create function public.anthos_mobile_journey_action(p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb language sql security invoker set search_path='' as $$ select anthos_mobile_private.journey_action(p_action,p_payload) $$;
revoke all on function public.anthos_mobile_journey_action(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.anthos_mobile_journey_action(text,jsonb) to service_role;
commit;
