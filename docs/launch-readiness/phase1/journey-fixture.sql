-- Extends the disposable fixture from verify-phase1-couple-account.mjs only.
alter table public.anthos_customer_directory add column phone_e164 text,
 add column spouse_phone_e164 text, add column record_status text default 'pending', add column program text default 'standard';
alter table public.anthos_discovery_pilots add column expires_at timestamptz default now()+interval '35 days', add column paraclete jsonb default '{}'::jsonb;
-- Two historical registrations; only one has reciprocal verified phones.
insert into public.anthos_customer_directory(id,group_id,first_name,email,phone_verified_at,phone_e164,spouse_phone_e164)
values
 ('20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','Spouse A','qa3@example.test',null,'+15550100003','+15550100004'),
 ('20000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000001','Spouse B','qa4@example.test',null,'+15550100004','+15550100003'),
 ('20000000-0000-4000-8000-000000000003','30000000-0000-4000-8000-000000000002','Spouse A','qa3@example.test',now(),'+15550100003','+15550100004'),
 ('20000000-0000-4000-8000-000000000004','30000000-0000-4000-8000-000000000002','Spouse B','qa4@example.test',now(),'+15550100004','+15550100003');
-- Reverse customer order to verify identity lookup is by ID, not assumed index.
insert into public.anthos_discovery_pilots(id,group_id,pilot_kind,customer_ids,progress,responses,stage,revision,paraclete)
values
 ('40000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000002','discovery',
 array['20000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000003']::uuid[],
 '[{"shared":0,"solo":0},{"shared":0,"solo":0}]','[null,{"consent":true,"private":"never display"}]',0,23,'{}'),
 ('40000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000002','paraclete',
 array['20000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000003']::uuid[],
 '[{},{}]','[{"consent":true,"private":"never display"},{"consent":true,"private":"never display"}]',0,41,'{}');
