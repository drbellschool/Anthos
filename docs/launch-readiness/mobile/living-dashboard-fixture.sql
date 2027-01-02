-- Disposable CI only. Add profile field to prior minimal fixture, not production.
alter table public.anthos_customer_directory add column wedding_date date;
update public.anthos_customer_directory set wedding_date='2015-06-15' where id in ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002');
insert into anthos_mobile_private.sessions(token_hash,customer_id,phone_snapshot,expires_at)
 select repeat('a5',32),id,phone_e164,clock_timestamp()+interval '1 day' from public.anthos_customer_directory where id='00000000-0000-0000-0000-000000000001';
update public.anthos_discovery_pilots set paraclete=jsonb_build_object('finalized',jsonb_build_object('date',(now()-interval '2 days')::date::text),'memory',jsonb_build_array(jsonb_build_object('photoPath',id::text||'/0-33333333-3333-3333-3333-333333333333.jpg','reflection','private material not projected'),null)),responses='[{"consent":true},{"consent":true}]',expires_at=now()-interval '1 day',revision=revision+1 where pilot_kind='paraclete';
