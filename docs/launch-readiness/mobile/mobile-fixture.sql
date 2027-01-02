create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create table public.anthos_customer_directory(
 id uuid primary key,phone_e164 text,spouse_phone_e164 text,phone_verified_at timestamptz,program text,record_status text,questionnaire_submitted_at timestamptz,sms_consent_at timestamptz,sms_disclosure_version text,group_id uuid,first_name text,display_name text
);
create table public.anthos_jj41_sms_suppression(phone_e164 text primary key,stopped_at timestamptz);
create table public.anthos_discovery_pilots(id uuid primary key,group_id uuid,pilot_kind text,customer_ids uuid[],responses jsonb,paraclete jsonb,retired_at timestamptz,expires_at timestamptz);
insert into public.anthos_customer_directory select
 ('00000000-0000-0000-0000-00000000000'||n)::uuid,
 '+1555010000'||n,'+1555010000'||(case n when 1 then 2 when 2 then 1 when 3 then 4 when 4 then 3 else 6 end),
 case when n=5 then null else now() end,'standard','pending',now(),now(),'v1',
 ('10000000-0000-0000-0000-00000000000'||(case when n<3 then 1 when n<5 then 2 else 3 end))::uuid,
 'Fixture'||n,'Fixture'||n from generate_series(1,5) n;
insert into public.anthos_jj41_sms_suppression values('+15550100004',now());
insert into public.anthos_discovery_pilots values
 ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','discovery',array['00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001']::uuid[],'[null,{"consent":true,"answers":{"private":"DO NOT EXPOSE"}}]','{}',null,now()+interval '1 day'),
 ('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001','paraclete',array['00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002']::uuid[],'[{"consent":true},{"consent":true}]','{}',null,now()+interval '1 day');
create temp table before_mobile as select (select jsonb_agg(t order by id) from public.anthos_customer_directory t) as customers,(select jsonb_agg(t order by id) from public.anthos_discovery_pilots t) as pilots;
