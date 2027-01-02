-- Additive living story projection. No changes to assignment, completion, SMS or profile records.
begin;
create table anthos_mobile_private.story_whispers (
 group_id uuid not null, customer_a uuid not null, customer_b uuid not null,
 author_id uuid not null, month_key date not null, quote text not null,
 updated_at timestamptz not null default clock_timestamp(),
 primary key(group_id,customer_a,customer_b,author_id,month_key),
 check (author_id in (customer_a,customer_b)),
 check (extract(day from month_key)=1),
 check (length(trim(quote)) between 1 and 400)
);
alter table anthos_mobile_private.story_whispers enable row level security;
revoke all on anthos_mobile_private.story_whispers from public,anon,authenticated,service_role;

create function anthos_mobile_private.story_action(p_action text,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare sh text; sess anthos_mobile_private.sessions; c public.anthos_customer_directory; peer uuid;
 l anthos_mobile_private.pair_links; a public.anthos_customer_directory; b public.anthos_customer_directory;
 d date; today date; zone_name text; mk date; q text; pid uuid; idx int; photo text;
 rec record; entry jsonb; images jsonb; trips jsonb:='[]'; quotes jsonb:='[]'; n int:=0;
begin
 if p_action is null or p_action not in ('story-status','story-photo','story-share','story-remove')
  or p_payload is null or jsonb_typeof(p_payload)<>'object' or length(p_payload::text)>1800 then
  raise exception using errcode='22023',message='Invalid story request';
 end if;
 perform pg_advisory_xact_lock(hashtextextended('anthos-mobile-foundation-v1',0));
 sh:=p_payload->>'sessionHash';
 if coalesce(sh,'') !~ '^[a-f0-9]{64}$' then raise exception using errcode='42501',message='Sign in required';end if;
 select * into sess from anthos_mobile_private.sessions where token_hash=sh and revoked_at is null and expires_at>clock_timestamp();
 select * into c from public.anthos_customer_directory x where x.id=sess.customer_id and x.phone_e164=sess.phone_snapshot and anthos_mobile_private.eligible(x);
 if c.id is null then raise exception using errcode='42501',message='Sign in required';end if;
 peer:=anthos_mobile_private.partner_of(c);
 select * into l from anthos_mobile_private.pair_links where group_id=c.group_id and customer_a=least(c.id,peer) and customer_b=greatest(c.id,peer);
 if peer is null or l.group_id is null or not anthos_mobile_private.valid_journey_pair(l) then raise exception using errcode='22023',message='Linked account required';end if;
 select * into a from public.anthos_customer_directory where id=l.customer_a;
 select * into b from public.anthos_customer_directory where id=l.customer_b;
 select x.zone into zone_name from anthos_mobile_private.journey_months x where x.group_id=l.group_id and x.customer_a=l.customer_a and x.customer_b=l.customer_b and x.starts_at<=clock_timestamp() order by x.starts_at desc limit 1;
 today:=(clock_timestamp() at time zone coalesce(zone_name,'UTC'))::date;
 if a.wedding_date is null or b.wedding_date is null or a.wedding_date=b.wedding_date then d:=coalesce(a.wedding_date,b.wedding_date);end if;
 if d>today then d:=null;end if;
 if p_action in ('story-share','story-remove') then
  if coalesce(p_payload->>'monthKey','') !~ '^[0-9]{4}-(0[1-9]|1[0-2])-01$' then raise exception using errcode='22023',message='Choose a month';end if;
  mk:=(p_payload->>'monthKey')::date;
  if mk>today or extract(year from mk)<>extract(year from today) then raise exception using errcode='22023',message='Choose an available month';end if;
  if p_action='story-share' then
   q:=trim(p_payload->>'quote');
   if p_payload->'confirm' is distinct from 'true'::jsonb or q is null or length(q) not between 1 and 400 then raise exception using errcode='22023',message='Confirm your shared words';end if;
   insert into anthos_mobile_private.story_whispers(group_id,customer_a,customer_b,author_id,month_key,quote)
   values(l.group_id,l.customer_a,l.customer_b,c.id,mk,q)
   on conflict(group_id,customer_a,customer_b,author_id,month_key) do update set quote=excluded.quote,updated_at=clock_timestamp();
  else
   delete from anthos_mobile_private.story_whispers w where w.group_id=l.group_id and w.customer_a=l.customer_a and w.customer_b=l.customer_b and w.author_id=c.id and w.month_key=mk;
  end if;
 end if;
 if p_action='story-photo' then
  if coalesce(p_payload->>'adventureId','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or coalesce(p_payload->>'index','') not in ('0','1') then raise exception using errcode='22023',message='Memory unavailable';end if;
  pid:=(p_payload->>'adventureId')::uuid;idx:=(p_payload->>'index')::int;
 end if;
 -- Retained, mutually shared finalized Paraclete memories, even after invitation expiry.
 -- A scheduled date alone is not proof of an adventure experienced.
 for rec in
  select x.id,x.paraclete,coalesce(x.paraclete#>>'{finalized,trip,returnDate}',x.paraclete#>>'{finalized,date}') as end_date,
   x.paraclete#>>'{finalized,date}' as event_date
  from public.anthos_discovery_pilots x where x.group_id=l.group_id and x.pilot_kind in ('paraclete','discovery')
   and cardinality(x.customer_ids)=2 and x.customer_ids @> array[l.customer_a,l.customer_b]
   and x.retired_at is null and x.responses#>>'{0,consent}'='true' and x.responses#>>'{1,consent}'='true'
   and x.paraclete#>>'{finalized,date}' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
   and coalesce(x.paraclete#>>'{finalized,trip,returnDate}',x.paraclete#>>'{finalized,date}')<=today::text
   and (pid is null or x.id=pid)
  order by end_date desc,x.id
 loop
  images:='[]';
  for i in 0..1 loop
   entry:=rec.paraclete->'memory'->i;
   photo:=entry->>'photoPath';
   if photo is not null and photo ~* ('^'||rec.id::text||'/'||i||'-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$') then
    images:=images||jsonb_build_array(i);
    if p_action='story-photo' and idx=i then return jsonb_build_object('ok',true,'photoPath',photo);end if;
   end if;
  end loop;
  if p_action<>'story-photo' and (jsonb_array_length(images)>0 or length(trim(coalesce(rec.paraclete#>>'{memory,0,reflection}','')))>0 or length(trim(coalesce(rec.paraclete#>>'{memory,1,reflection}','')))>0) then
   n:=n+1;
   if n<=60 then trips:=trips||jsonb_build_array(jsonb_build_object('id',rec.id,'date',rec.event_date,'photos',images));end if;
  end if;
 end loop;
 if p_action='story-photo' then raise exception using errcode='22023',message='Memory unavailable';end if;
 select coalesce(jsonb_agg(jsonb_build_object('monthKey',w.month_key::text,'quote',w.quote,'mine',w.author_id=c.id,'name',case when w.author_id=l.customer_a then coalesce(nullif(a.first_name,''),a.display_name) else coalesce(nullif(b.first_name,''),b.display_name) end) order by w.month_key desc,w.updated_at desc),'[]'::jsonb)
 into quotes from anthos_mobile_private.story_whispers w where w.group_id=l.group_id and w.customer_a=l.customer_a and w.customer_b=l.customer_b and extract(year from w.month_key)=extract(year from today);
 return jsonb_build_object('ok',true,'names',jsonb_build_array(coalesce(nullif(a.first_name,''),a.display_name),coalesce(nullif(b.first_name,''),b.display_name)),
 'today',today::text,'weddingDate',d::text,'dateState',case when d is not null then 'saved' when a.wedding_date is not null and b.wedding_date is not null and a.wedding_date<>b.wedding_date then 'conflict' else 'missing' end,
 'adventureCount',n,'adventures',trips,'whispers',quotes);
end $$;
revoke all on function anthos_mobile_private.story_action(text,jsonb) from public,anon,authenticated;
grant execute on function anthos_mobile_private.story_action(text,jsonb) to service_role;
create function public.anthos_mobile_story_action(p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb language sql set search_path='' as $$select anthos_mobile_private.story_action(p_action,p_payload)$$;
revoke all on function public.anthos_mobile_story_action(text,jsonb) from public,anon,authenticated;
grant execute on function public.anthos_mobile_story_action(text,jsonb) to service_role;
commit;
