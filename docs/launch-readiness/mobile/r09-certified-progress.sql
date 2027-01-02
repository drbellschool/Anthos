-- R09: track only immutable, approved learning evidence; no publication gate changes.
begin;
create table anthos_mobile_private.journey_certified_assignments(
 month_id uuid primary key references anthos_mobile_private.journey_months(id),
 edition_id uuid not null references public.anthos_comic_editions(id),
 compilation_digest text not null check(compilation_digest ~ '^[a-f0-9]{64}$'),
 assigned_at timestamptz not null default clock_timestamp(),
 revoked_at timestamptz
);
create table anthos_mobile_private.journey_certified_receipts(
 month_id uuid not null references anthos_mobile_private.journey_certified_assignments(month_id),
 actor_id uuid not null references public.anthos_customer_directory(id),
 edition_id uuid not null references public.anthos_comic_editions(id),
 step smallint not null check(step between 1 and 8),
 content_digest text not null check(content_digest ~ '^[a-f0-9]{64}$'),
 reader_event_id uuid not null unique,
 recorded_at timestamptz not null default clock_timestamp(),
 primary key(month_id,actor_id,step)
);
alter table anthos_mobile_private.journey_certified_assignments enable row level security;
alter table anthos_mobile_private.journey_certified_receipts enable row level security;
revoke all on anthos_mobile_private.journey_certified_assignments,anthos_mobile_private.journey_certified_receipts from public,anon,authenticated,service_role;
-- A script preview, an in-review compilation, or panel-only art cannot qualify.
-- This reads the publication decision; it does not make or bypass that decision.
create function anthos_mobile_private.certified_content(p_edition uuid,p_digest text)
returns text[] language sql stable set search_path='' as $$
 select (select array_agg(c.page_art_digest order by c.day)
         from public.anthos_comic_chapters c where c.edition_id=e.id)
         || array[encode(sha256(convert_to(e.closing_reflection,'UTF8')),'hex')]
 from public.anthos_comic_editions e join public.anthos_comic_compilations k on k.edition_id=e.id
 where e.id=p_edition and e.state='sealed' and e.mode='shared' and k.digest=p_digest
 and k.review->'accepted'='true'::jsonb and k.review->>'digest'=k.digest
 and nullif(btrim(k.review->>'reviewer'),'') is not null
 and nullif(btrim(e.closing_reflection),'') is not null
 and (select count(*) from public.anthos_comic_chapters c where c.edition_id=e.id)=7
 and (select count(distinct c.day) from public.anthos_comic_chapters c where c.edition_id=e.id
      and c.day between 1 and 7 and nullif(btrim(c.page_art_path),'') is not null
      and c.page_art_digest ~ '^[a-f0-9]{64}$' and c.page_visual_review->'safe'='true'::jsonb)=7
$$;
-- Owner-only future approved-reader integration points. No public RPC, browser,
-- service-role grant, or draft source can insert certified learning receipts.
create function anthos_mobile_private.assign_certified_month(p_month uuid,p_edition uuid,p_digest text)
returns void language plpgsql set search_path='' as $$
declare m anthos_mobile_private.journey_months;l anthos_mobile_private.pair_links;
begin
 perform pg_advisory_xact_lock(hashtextextended('anthos-mobile-foundation-v1',0));
 select * into m from anthos_mobile_private.journey_months where id=p_month;
 select * into l from anthos_mobile_private.pair_links where group_id=m.group_id and customer_a=m.customer_a and customer_b=m.customer_b;
 if m.id is null or m.starts_at>clock_timestamp() or l.group_id is null or not anthos_mobile_private.valid_journey_pair(l)
 or cardinality(anthos_mobile_private.certified_content(p_edition,p_digest)) is distinct from 8 then
  raise exception using errcode='22023',message='Exact published shared edition and linked month required';
 end if;
 insert into anthos_mobile_private.journey_certified_assignments(month_id,edition_id,compilation_digest) values(p_month,p_edition,p_digest) on conflict do nothing;
 if not exists(select 1 from anthos_mobile_private.journey_certified_assignments where month_id=p_month and edition_id=p_edition and compilation_digest=p_digest and revoked_at is null) then
  raise exception using errcode='22023',message='Conflicting or revoked assignment';
 end if;
end $$;
create function anthos_mobile_private.record_certified_checkpoint(p_month uuid,p_actor uuid,p_edition uuid,p_digest text,p_step integer,p_content text,p_event uuid)
returns void language plpgsql set search_path='' as $$
declare m anthos_mobile_private.journey_months;l anthos_mobile_private.pair_links; a anthos_mobile_private.journey_certified_assignments; pins text[];
begin
 perform pg_advisory_xact_lock(hashtextextended('anthos-mobile-foundation-v1',0));
 select * into m from anthos_mobile_private.journey_months where id=p_month;
 select * into l from anthos_mobile_private.pair_links where group_id=m.group_id and customer_a=m.customer_a and customer_b=m.customer_b;
 select * into a from anthos_mobile_private.journey_certified_assignments where month_id=p_month and revoked_at is null;
 pins:=anthos_mobile_private.certified_content(p_edition,p_digest);
 if m.id is null or m.starts_at>clock_timestamp() or l.group_id is null or not anthos_mobile_private.valid_journey_pair(l)
 or p_actor is null or p_actor not in(m.customer_a,m.customer_b) or a.month_id is null
 or a.edition_id is distinct from p_edition or a.compilation_digest is distinct from p_digest
 or cardinality(pins) is distinct from 8 or p_step is null or p_step not between 1 and 8 or p_content is null
 or pins[p_step] is distinct from p_content or p_event is null then
  raise exception using errcode='22023',message='Invalid certified checkpoint';
 end if;
 if exists(select 1 from anthos_mobile_private.journey_certified_receipts where month_id=p_month and actor_id=p_actor and step=p_step and edition_id=p_edition and content_digest=p_content and reader_event_id=p_event) then return;end if;
 if exists(select 1 from anthos_mobile_private.journey_certified_receipts where month_id=p_month and actor_id=p_actor and step=p_step)
 or exists(select 1 from generate_series(1,p_step-1) s where not exists(select 1 from anthos_mobile_private.journey_certified_receipts r where r.month_id=p_month and r.actor_id=p_actor and r.step=s and r.edition_id=p_edition and r.content_digest=pins[s])) then
  raise exception using errcode='22023',message='Complete the previous checkpoints first';
 end if;
 insert into anthos_mobile_private.journey_certified_receipts(month_id,actor_id,edition_id,step,content_digest,reader_event_id) values(p_month,p_actor,p_edition,p_step,p_content,p_event);
end $$;
create function anthos_mobile_private.certified_month_progress(m anthos_mobile_private.journey_months)
returns jsonb language plpgsql stable set search_path='' as $$
declare a anthos_mobile_private.journey_certified_assignments;pins text[];mutual int;
begin
 select * into a from anthos_mobile_private.journey_certified_assignments where month_id=m.id and revoked_at is null;
 pins:=anthos_mobile_private.certified_content(a.edition_id,a.compilation_digest);
 if cardinality(pins) is distinct from 8 then return '{"pages":{"done":0,"total":0},"closing":{"done":0,"total":0}}'::jsonb;end if;
 select coalesce(min(s)-1,8) into mutual from generate_series(1,8) s
 where (select count(distinct r.actor_id) from anthos_mobile_private.journey_certified_receipts r
 where r.month_id=m.id and r.edition_id=a.edition_id and r.step=s and r.content_digest=pins[s] and r.actor_id in(m.customer_a,m.customer_b))<>2;
 return jsonb_build_object('pages',jsonb_build_object('done',least(mutual,7),'total',7),'closing',jsonb_build_object('done',case when mutual=8 then 1 else 0 end,'total',1));
end $$;
revoke all on function anthos_mobile_private.certified_content(uuid,text),anthos_mobile_private.assign_certified_month(uuid,uuid,text),anthos_mobile_private.record_certified_checkpoint(uuid,uuid,uuid,text,integer,text,uuid),anthos_mobile_private.certified_month_progress(anthos_mobile_private.journey_months) from public,anon,authenticated,service_role;
-- Older assigned activities are retained and never automatically completed.
-- A still-active exact invitation may be resumed; an expired one stays visible.
create function anthos_mobile_private.journey_catchup(l anthos_mobile_private.pair_links,actor uuid)
returns jsonb language plpgsql set search_path='' as $$
declare m anthos_mobile_private.journey_months;a anthos_mobile_private.journey_activities;r jsonb;p anthos_mobile_private.journey_preview_evidence;v jsonb;kind text;items jsonb:='[]';st text;
begin
 if actor not in(l.customer_a,l.customer_b) or not anthos_mobile_private.valid_journey_pair(l) then raise exception using errcode='42501',message='Linked account required';end if;
 for m in select x.* from anthos_mobile_private.journey_months x where x.group_id=l.group_id and x.customer_a=l.customer_a and x.customer_b=l.customer_b and x.ends_at<=clock_timestamp() order by x.month_key desc limit 24 loop
  for a in select x.* from anthos_mobile_private.journey_activities x where x.month_id=m.id order by x.week loop
   r:=anthos_mobile_private.sync_journey_activity(a,m);
   if r->>'done' is distinct from 'true' then
    st:=case when r->>'available' is distinct from 'true' then 'unavailable' when r->>(case when actor=m.customer_a then 'a' else 'b' end)='true' and r->>(case when actor=m.customer_a then 'b' else 'a' end) is distinct from 'true' then 'awaiting-partner' else 'continue' end;
    items:=items||jsonb_build_array(jsonb_build_object('monthKey',m.month_key::text,'kind',a.kind,'state',st,'available',st<>'unavailable'));
   end if;
   if a.kind='discovery' then
    p:=anthos_mobile_private.sync_journey_preview(a,m);
    foreach kind in array array['shared-preview','solo-preview'] loop
     if (kind='shared-preview' and p.shared_digest is not null and least(p.shared_a,p.shared_b)<7) or
       (kind='solo-preview' and (case when actor=m.customer_a then p.solo_a_digest is not null and p.solo_a<7 else p.solo_b_digest is not null and p.solo_b<7 end)) then
      v:=anthos_mobile_private.journey_deep_dive(a,m,actor,kind,r);
      st:=case when v->>'available'='true' then v->>'state' else 'unavailable' end;
      if st<>'complete' then items:=items||jsonb_build_array(jsonb_build_object('monthKey',m.month_key::text,'kind',kind,'state',st,'available',st<>'unavailable'));end if;
     end if;
    end loop;
   end if;
  end loop;
 end loop;
 return items;
end $$;
revoke all on function anthos_mobile_private.journey_catchup(anthos_mobile_private.pair_links,uuid) from public,anon,authenticated,service_role;
create or replace function anthos_mobile_private.journey_year(l anthos_mobile_private.pair_links,actor uuid,zone text)
returns jsonb language plpgsql set search_path='' as $$
declare yr int; start_date date; m anthos_mobile_private.journey_months;a anthos_mobile_private.journey_activities;
 p anthos_mobile_private.journey_preview_evidence;r jsonb; months jsonb:='[]'; n int;done int;sh_total int;sh_done int;solo_total int;solo_done int;own_shared int; certified jsonb;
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
  certified:=anthos_mobile_private.certified_month_progress(m);
  months:=months||jsonb_build_array(jsonb_build_object('monthKey',m.month_key::text,'milestones',jsonb_build_object('done',done,'total',n),
   'sharedPreview',jsonb_build_object('done',sh_done,'total',sh_total,'mine',own_shared),'soloPreview',jsonb_build_object('done',solo_done,'total',solo_total),
   'approvedSharedPages',certified->'pages','approvedClosing',certified->'closing'));
 end loop;
 return jsonb_build_object('year',yr,'months',months);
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
 select * into m from anthos_mobile_private.journey_months x where x.group_id=l.group_id and x.customer_a=l.customer_a and x.customer_b=l.customer_b and x.starts_at<=clock_timestamp() and ((p_action='journey-open' and x.month_key::text=p_payload->>'monthKey') or (p_action<>'journey-open' and x.ends_at>clock_timestamp()));
 if m.id is null then
  if p_action not in ('journey-status','journey-start') then raise exception using errcode='22023',message='No current month';end if;
  select x.zone into year_zone from anthos_mobile_private.journey_months x where x.group_id=l.group_id and x.customer_a=l.customer_a and x.customer_b=l.customer_b and x.starts_at<=clock_timestamp() order by x.starts_at desc limit 1;
  return jsonb_build_object('ok',true,'monthState','not-assigned','activities','[]'::jsonb,'catchUp',anthos_mobile_private.journey_catchup(l,c.id),'year',anthos_mobile_private.journey_year(l,c.id,coalesce(year_zone,'UTC')));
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
  'planVersion',m.plan_version,'shared',jsonb_build_object('done',completed,'total',n),'comicAssigned',false,'nextKind',next_kind,'activities',items,'deepDives',dives,'catchUp',anthos_mobile_private.journey_catchup(l,c.id),'year',anthos_mobile_private.journey_year(l,c.id,m.zone));
end $$;
commit;
