-- REVIEW/QA ONLY; apply after account-foundation.sql in disposable CI.
-- Private, additive state. Never writes legacy pilot/customer data.
begin;
create table anthos_account_private.legacy_pairs(
 couple_id uuid primary key references public.couples(id),
 group_id uuid not null unique,
 user_a uuid not null references public.participants(user_id),
 user_b uuid not null references public.participants(user_id),
 customer_a uuid not null unique,
 customer_b uuid not null unique,
 review_ref text not null check(length(review_ref) between 1 and 240),
 reviewed_at timestamptz not null default clock_timestamp(),
 consent_a timestamptz, consent_b timestamptz, consent_revision bigint not null default 0,
 check(user_a<>user_b and customer_a<>customer_b)
);
create table anthos_account_private.journey_months(
 id uuid primary key default gen_random_uuid(),
 couple_id uuid not null references public.couples(id),
 month_key date not null check(extract(day from month_key)=1),
 zone text not null,
 starts_at timestamptz not null, ends_at timestamptz not null,
 plan_version text not null check(length(plan_version) between 1 and 120),
 paused boolean not null default false, revision bigint not null default 0,
 unique(couple_id,month_key), check(starts_at<ends_at)
);
create table anthos_account_private.journey_activities(
 id uuid primary key default gen_random_uuid(),
 month_id uuid not null references anthos_account_private.journey_months(id),
 activity_key text not null check(activity_key ~ '^[a-z0-9][a-z0-9-]{0,90}$'),
 title text not null check(length(title) between 1 and 100),
 week integer not null check(week between 1 and 4),
 position integer not null check(position>0),
 kind text not null check(kind in ('discovery','shared-page','solo','paraclete','adventure')),
 owner_id uuid references public.participants(user_id),
 source_kind text not null check(source_kind in ('legacy','owned')),
 source_id uuid not null,
 unique(month_id,activity_key),
 check((kind='solo')=(owner_id is not null)),
 check(source_kind<>'legacy' or kind in ('discovery','paraclete'))
);
create unique index journey_unique_shared_source on anthos_account_private.journey_activities(month_id,kind,source_id) where owner_id is null;
create unique index journey_unique_private_source on anthos_account_private.journey_activities(month_id,kind,source_id,owner_id) where owner_id is not null;
create table anthos_account_private.journey_events(
 activity_id uuid not null references anthos_account_private.journey_activities(id),
 actor_id uuid not null references public.participants(user_id),
 source_revision bigint not null check(source_revision>=0),
 completed boolean not null,
 recorded_at timestamptz not null default clock_timestamp(),
 primary key(activity_id,actor_id,source_revision)
);
create table anthos_account_private.journey_commands(
 month_id uuid not null references anthos_account_private.journey_months(id),
 actor_id uuid not null references public.participants(user_id),
 command_id uuid not null,
 paused boolean not null,
 expected_revision bigint not null,
 primary key(month_id,actor_id,command_id)
);
alter table anthos_account_private.legacy_pairs enable row level security;
alter table anthos_account_private.journey_months enable row level security;
alter table anthos_account_private.journey_activities enable row level security;
alter table anthos_account_private.journey_events enable row level security;
alter table anthos_account_private.journey_commands enable row level security;
revoke all on anthos_account_private.legacy_pairs,anthos_account_private.journey_months,
 anthos_account_private.journey_activities,anthos_account_private.journey_events,
 anthos_account_private.journey_commands from public,anon,authenticated,service_role;
grant usage on schema anthos_account_private to service_role;

-- Returned only within private functions. Exact independently verified account
-- emails AND operator-selected CRM IDs AND reciprocal phone verification.
create function anthos_account_private.valid_legacy_pair(p anthos_account_private.legacy_pairs)
returns boolean language sql stable set search_path='' as $$
 select exists(
  select 1 from public.anthos_customer_directory a
  join public.anthos_customer_directory b on b.id=p.customer_b
  join auth.users ua on ua.id=p.user_a
  join auth.users ub on ub.id=p.user_b
  join public.couples c on c.id=p.couple_id and c.status='active'
  join public.couple_members ma on ma.couple_id=c.id and ma.user_id=ua.id and ma.status='accepted'
  join public.couple_members mb on mb.couple_id=c.id and mb.user_id=ub.id and mb.status='accepted'
  where a.id=p.customer_a and a.group_id=p.group_id and b.group_id=p.group_id
   and a.phone_verified_at is not null and b.phone_verified_at is not null
   and a.phone_e164 is not null and b.phone_e164 is not null and a.phone_e164<>b.phone_e164
   and a.phone_e164=b.spouse_phone_e164 and b.phone_e164=a.spouse_phone_e164
   and a.record_status<>'archived' and b.record_status<>'archived'
   and a.program='standard' and b.program='standard'
   and ua.email_confirmed_at is not null and ub.email_confirmed_at is not null
   and ua.deleted_at is null and ub.deleted_at is null and not ua.is_anonymous and not ub.is_anonymous
   and (ua.banned_until is null or ua.banned_until<=now()) and (ub.banned_until is null or ub.banned_until<=now())
   and lower(trim(ua.email))=lower(trim(a.email)) and lower(trim(ub.email))=lower(trim(b.email))
   and (a.auth_user_id is null or a.auth_user_id=ua.id) and (b.auth_user_id is null or b.auth_user_id=ub.id)
   and (select count(*) from public.couple_members m where m.couple_id=c.id and m.status='accepted')=2
   and exists(select 1 from public.anthos_account_pilot_allowlist x where x.enabled and x.email_hash=encode(sha256(convert_to(lower(trim(ua.email)),'UTF8')),'hex'))
   and exists(select 1 from public.anthos_account_pilot_allowlist x where x.enabled and x.email_hash=encode(sha256(convert_to(lower(trim(ub.email)),'UTF8')),'hex'))
 )
$$;
-- Privileged operator only. Human review reference is required; no auto-match
-- or write to the CRM. Each spouse must subsequently give their own consent.
create function anthos_account_private.review_legacy_pair(p_couple uuid,p_group uuid,p_user_a uuid,p_user_b uuid,p_customer_a uuid,p_customer_b uuid,p_review text)
returns void language plpgsql security definer set search_path='' as $$
declare p anthos_account_private.legacy_pairs;
begin
 perform pg_advisory_xact_lock(hashtextextended('anthos-account-phase1-link-v1',0));
 p.couple_id:=p_couple;p.group_id:=p_group;p.user_a:=p_user_a;p.user_b:=p_user_b;
 p.customer_a:=p_customer_a;p.customer_b:=p_customer_b;p.review_ref:=p_review;
 if not anthos_account_private.valid_legacy_pair(p) then raise exception using errcode='22023',message='Reviewed pair unavailable';end if;
 insert into anthos_account_private.legacy_pairs(couple_id,group_id,user_a,user_b,customer_a,customer_b,review_ref)
 values(p_couple,p_group,p_user_a,p_user_b,p_customer_a,p_customer_b,p_review);
end $$;

-- Privileged assignment of an immutable, approved monthly plan. No inferred
-- episodes or yearly denominator. Adjacent months keep the previous UTC end
-- when a new timezone is selected; the earlier assignment never shifts.
create function anthos_account_private.assign_journey_month(p_couple uuid,p_month date,p_zone text,p_version text,p_activities jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare m uuid; start_at timestamptz; end_at timestamptz; prior_end timestamptz; j jsonb; who uuid;
begin
 perform pg_advisory_xact_lock(hashtextextended('anthos-account-phase1-link-v1',0));
 if p_month is null or extract(day from p_month)<>1 or not exists(select 1 from pg_timezone_names where name=p_zone)
  or not exists(select 1 from public.couples where id=p_couple and status='active')
  or (select count(*) from public.couple_members where couple_id=p_couple and status='accepted')<>2
  or jsonb_typeof(p_activities) is distinct from 'array' or jsonb_array_length(p_activities) not between 1 and 60 then
  raise exception using errcode='22023',message='Invalid approved monthly plan';
 end if;
 start_at:=p_month::timestamp at time zone p_zone;
 end_at:=(p_month+interval '1 month')::timestamp at time zone p_zone;
 select ends_at into prior_end from anthos_account_private.journey_months where couple_id=p_couple and month_key=(p_month-interval '1 month')::date;
 if prior_end is not null then start_at:=prior_end;end if;
 if exists(select 1 from anthos_account_private.journey_months where couple_id=p_couple and starts_at<end_at and ends_at>start_at) then
  raise exception using errcode='22023',message='Overlapping month';end if;
 insert into anthos_account_private.journey_months(couple_id,month_key,zone,starts_at,ends_at,plan_version)
 values(p_couple,p_month,p_zone,start_at,end_at,p_version) returning id into m;
 for j in select value from jsonb_array_elements(p_activities) loop
  who:=(j->>'ownerId')::uuid;
  if who is not null and not exists(select 1 from public.couple_members where couple_id=p_couple and user_id=who and status='accepted') then
   raise exception using errcode='22023',message='Invalid personal assignment';end if;
  if j->>'sourceKind'='legacy' and not exists(
   select 1 from anthos_account_private.legacy_pairs lp
   join public.anthos_discovery_pilots d on d.id=(j->>'sourceId')::uuid and d.group_id=lp.group_id
   and d.pilot_kind=j->>'kind' and cardinality(d.customer_ids)=2 and d.customer_ids @> array[lp.customer_a,lp.customer_b]
   where lp.couple_id=p_couple and anthos_account_private.valid_legacy_pair(lp)
  ) then raise exception using errcode='22023',message='Unreviewed legacy source';end if;
  insert into anthos_account_private.journey_activities(month_id,activity_key,title,week,position,kind,owner_id,source_kind,source_id)
  values(m,j->>'key',j->>'title',(j->>'week')::int,(j->>'position')::int,j->>'kind',who,j->>'sourceKind',(j->>'sourceId')::uuid);
 end loop;
 return m;
end $$;
-- One activity / actor / authoritative source revision; retries are harmless,
-- contradictory replays fail and older revisions cannot overwrite newer ones.
create function anthos_account_private.put_journey_event(p_activity uuid,p_actor uuid,p_revision bigint,p_completed boolean)
returns void language plpgsql set search_path='' as $$
begin
 insert into anthos_account_private.journey_events(activity_id,actor_id,source_revision,completed)
 values(p_activity,p_actor,p_revision,p_completed) on conflict do nothing;
 if not exists(select 1 from anthos_account_private.journey_events where activity_id=p_activity
  and actor_id=p_actor and source_revision=p_revision and completed=p_completed) then
  raise exception using errcode='22023',message='Conflicting evidence replay';end if;
end $$;
-- Server-only evidence adapter boundary for owning subsystems. The browser
-- has no completion action. Real comic/Solo/adventure adapters are not wired.
create function anthos_account_private.record_owned_event(p_activity uuid,p_actor uuid,p_source uuid,p_revision bigint,p_completed boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended('anthos-account-phase1-link-v1',0));
 if not exists(select 1 from anthos_account_private.journey_activities a
  join anthos_account_private.journey_months m on m.id=a.month_id
  join public.couples c on c.id=m.couple_id and c.status='active'
  join public.couple_members cm on cm.couple_id=c.id and cm.user_id=p_actor and cm.status='accepted'
  where a.id=p_activity and a.source_kind='owned' and a.source_id=p_source and (a.owner_id is null or a.owner_id=p_actor))
 then raise exception using errcode='22023',message='Unassigned evidence';end if;
 perform anthos_account_private.put_journey_event(p_activity,p_actor,p_revision,p_completed);
end $$;

-- Read source facts from the exact reviewed pilot, never from browser input.
-- Existing Discovery consent is a shared milestone; Paraclete completion means
-- the actual finalized plan, NOT merely two survey submissions or a booking.
-- Expired/retired sources cannot yield new positive evidence; prior valid
-- evidence is retained. A newer withdrawal still invalidates prior completion.
create function anthos_account_private.sync_legacy_activity(a anthos_account_private.journey_activities,p anthos_account_private.legacy_pairs)
returns boolean language plpgsql set search_path='' as $$
declare d public.anthos_discovery_pilots%rowtype; u uuid; cid uuid; idx integer; done boolean; available boolean;
begin
 if p.consent_a is null or p.consent_b is null or not anthos_account_private.valid_legacy_pair(p) then return false;end if;
 select * into d from public.anthos_discovery_pilots where id=a.source_id and group_id=p.group_id
  and pilot_kind=a.kind and cardinality(customer_ids)=2 and customer_ids @> array[p.customer_a,p.customer_b];
 if not found then return false;end if;
 available:=d.retired_at is null and d.expires_at>clock_timestamp();
 foreach u in array array[p.user_a,p.user_b] loop
  cid:=case when u=p.user_a then p.customer_a else p.customer_b end; idx:=array_position(d.customer_ids,cid)-1;
  done:=coalesce(d.responses->idx->'consent'='true'::jsonb,false);
  if a.kind='paraclete' then done:=done and coalesce(d.responses->(1-idx)->'consent'='true'::jsonb,false)
    and jsonb_typeof(d.paraclete->'finalized') is not distinct from 'object'
    and nullif(d.paraclete->'finalized'->>'at','') is not null
    and nullif(d.paraclete->'finalized'->>'date','') is not null;end if;
  -- Do not create positive records after expiry; do not erase an earlier
  -- same-revision record merely because time passed.
  if available or not done then perform anthos_account_private.put_journey_event(a.id,u,d.revision,done);end if;
 end loop;
 return available;
end $$;

-- Same authenticated account boundary; all IDs derived from session and
-- membership. The current month is computed in the database, never browser time.
create function anthos_account_private.journey_action(p_action text,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); account jsonb; c uuid; m anthos_account_private.journey_months; p anthos_account_private.legacy_pairs;
 a anthos_account_private.journey_activities; partner uuid; pair_valid boolean:=false; history_ready boolean:=false;
 avail boolean; mine boolean; theirs boolean; complete boolean; st text; items jsonb:='[]'; next_item jsonb;
 shared_total int:=0; shared_done int:=0; personal_total int:=0; personal_done int:=0; page_total int:=0; page_done int:=0; year_total int:=0; year_done int:=0;
 cmd uuid; prior anthos_account_private.journey_commands; desired boolean; expected bigint; open_week int;
begin
 perform pg_advisory_xact_lock(hashtextextended('anthos-account-phase1-link-v1',0));
 account:=anthos_account_private.account_action('status','{}');
 if account->>'state'<>'linked' then raise exception using errcode='42501',message='Linked account required';end if;
 select couple_id into c from public.couple_members where user_id=actor and status='accepted';
 select user_id into partner from public.couple_members where couple_id=c and user_id<>actor and status='accepted';
 if partner is null or (select count(*) from public.couple_members where couple_id=c and status='accepted')<>2 then
  raise exception using errcode='42501',message='Membership unavailable';end if;
 if p_payload is null or jsonb_typeof(p_payload)<>'object' or length(p_payload::text)>2000
  or p_action is null or p_action not in ('journey-status','journey-pause','journey-resume','journey-approve-history','journey-withdraw-history') then
  raise exception using errcode='22023',message='Invalid journey request';end if;
 select * into p from anthos_account_private.legacy_pairs where couple_id=c;
 pair_valid:=p.couple_id is not null and anthos_account_private.valid_legacy_pair(p);
 if p_action in ('journey-approve-history','journey-withdraw-history') then
  if p_payload->'confirm' is distinct from 'true'::jsonb or p.couple_id is null
   or (p_payload->>'expectedHistoryRevision') is distinct from p.consent_revision::text
   or (p_action='journey-approve-history' and not pair_valid) then raise exception using errcode='22023',message='Review history first';end if;
  if p_action='journey-withdraw-history' then
   update anthos_account_private.legacy_pairs set consent_a=null,consent_b=null,consent_revision=consent_revision+1 where couple_id=c;
  else
   update anthos_account_private.legacy_pairs set consent_a=case when user_a=actor then coalesce(consent_a,clock_timestamp()) else consent_a end,
    consent_b=case when user_b=actor then coalesce(consent_b,clock_timestamp()) else consent_b end,consent_revision=consent_revision+1 where couple_id=c;
  end if;
  select * into p from anthos_account_private.legacy_pairs where couple_id=c;
 end if;
 history_ready:=pair_valid and p.consent_a is not null and p.consent_b is not null;
 select * into m from anthos_account_private.journey_months where couple_id=c and starts_at<=clock_timestamp() and ends_at>clock_timestamp();
 if p_action in ('journey-pause','journey-resume') then
  if m.id is null or p_payload->>'monthKey' is distinct from m.month_key::text or coalesce(p_payload->>'commandId','') !~* '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'
   or coalesce(p_payload->>'expectedRevision','') !~ '^[0-9]{1,15}$' then raise exception using errcode='22023',message='Refresh your month';end if;
  cmd:=(p_payload->>'commandId')::uuid;expected:=(p_payload->>'expectedRevision')::bigint;desired:=p_action='journey-pause';
  select * into prior from anthos_account_private.journey_commands where month_id=m.id and actor_id=actor and command_id=cmd;
  if found then
   if prior.paused<>desired or prior.expected_revision<>expected then raise exception using errcode='22023',message='Conflicting command';end if;
  else
   if m.revision<>expected then raise exception using errcode='22023',message='Refresh your month';end if;
   insert into anthos_account_private.journey_commands values(m.id,actor,cmd,desired,expected);
   update anthos_account_private.journey_months set paused=desired,revision=revision+1 where id=m.id returning * into m;
  end if;
 end if;
 if m.id is not null then
  open_week:=greatest(1,least(4,1+floor(extract(day from (clock_timestamp() at time zone m.zone)-m.month_key::timestamp)/7)::int));
  for a in select * from anthos_account_private.journey_activities where month_id=m.id and (owner_id is null or owner_id=actor) order by week,position,activity_key loop
   avail:=false;mine:=false;theirs:=false;
   if a.source_kind='legacy' and history_ready then avail:=anthos_account_private.sync_legacy_activity(a,p);end if;
   if a.source_kind='owned' or history_ready then
    select coalesce((select completed from anthos_account_private.journey_events where activity_id=a.id and actor_id=actor order by source_revision desc limit 1),false),
      coalesce((select completed from anthos_account_private.journey_events where activity_id=a.id and actor_id=partner order by source_revision desc limit 1),false) into mine,theirs;
   end if;
   complete:=mine and (a.owner_id is not null or theirs);
   if a.owner_id is null then shared_total:=shared_total+1;if complete then shared_done:=shared_done+1;end if;
   else personal_total:=personal_total+1;if complete then personal_done:=personal_done+1;end if;end if;
   if a.kind='shared-page' then page_total:=page_total+1;if complete then page_done:=page_done+1;end if;end if;
   st:=case when complete then 'done' when m.paused then 'paused' when a.week>open_week then 'upcoming'
    when a.source_kind='legacy' and not history_ready then 'history-pending'
    when a.source_kind='legacy' and not avail then 'invitation-unavailable'
    when a.owner_id is null and mine then 'awaiting-partner'
    when a.source_kind='legacy' then 'existing-invitation'
    else 'not-connected' end;
   items:=items||jsonb_build_array(jsonb_build_object('key',a.activity_key,'title',a.title,'week',a.week,'kind',a.kind,'scope',case when a.owner_id is null then 'shared' else 'personal' end,'state',st));
   if next_item is null and not complete then next_item:=items->(jsonb_array_length(items)-1);end if;
  end loop;
  -- Yearly denominator is the actual assigned page rows, never 84 or 96.
  select count(*),count(*) filter(where
    coalesce((select completed from anthos_account_private.journey_events e where e.activity_id=j.id and e.actor_id=actor order by source_revision desc limit 1),false)
    and coalesce((select completed from anthos_account_private.journey_events e where e.activity_id=j.id and e.actor_id=partner order by source_revision desc limit 1),false))
   into year_total,year_done
   from anthos_account_private.journey_activities j join anthos_account_private.journey_months jm on jm.id=j.month_id
   where jm.couple_id=c and extract(year from jm.month_key)=extract(year from m.month_key) and j.kind='shared-page';
 end if;
 return jsonb_build_object('ok',true,'monthState',case when m.id is null then 'not-assigned' when m.paused then 'paused' else 'assigned' end,
  'monthKey',m.month_key,'planVersion',m.plan_version,'zone',m.zone,'revision',m.revision,'openWeek',open_week,
  'historyState',case when p.couple_id is null then 'not-reviewed' when not pair_valid then 'unavailable' when history_ready then 'linked' when (case when actor=p.user_a then p.consent_a else p.consent_b end) is not null then 'awaiting-partner' else 'review-required' end,
  'historyRevision',p.consent_revision,
  'shared',jsonb_build_object('done',shared_done,'total',shared_total),'personal',jsonb_build_object('done',personal_done,'total',personal_total),
  'comic',jsonb_build_object('done',page_done,'total',page_total),'yearComic',jsonb_build_object('done',year_done,'total',year_total),
  'activities',items,'next',next_item);
end $$;
-- Explicit privilege hygiene; no direct table grant or public definer.
revoke all on function anthos_account_private.valid_legacy_pair(anthos_account_private.legacy_pairs),
 anthos_account_private.review_legacy_pair(uuid,uuid,uuid,uuid,uuid,uuid,text),
 anthos_account_private.assign_journey_month(uuid,date,text,text,jsonb),
 anthos_account_private.put_journey_event(uuid,uuid,bigint,boolean),
 anthos_account_private.record_owned_event(uuid,uuid,uuid,bigint,boolean),
 anthos_account_private.sync_legacy_activity(anthos_account_private.journey_activities,anthos_account_private.legacy_pairs),
 anthos_account_private.journey_action(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function anthos_account_private.review_legacy_pair(uuid,uuid,uuid,uuid,uuid,uuid,text),
 anthos_account_private.assign_journey_month(uuid,date,text,text,jsonb),
 anthos_account_private.record_owned_event(uuid,uuid,uuid,bigint,boolean) to service_role;
grant execute on function anthos_account_private.journey_action(text,jsonb) to authenticated;
create function public.anthos_customer_journey_action(p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select anthos_account_private.journey_action(p_action,p_payload)
$$;
revoke all on function public.anthos_customer_journey_action(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.anthos_customer_journey_action(text,jsonb) to authenticated;
commit;
