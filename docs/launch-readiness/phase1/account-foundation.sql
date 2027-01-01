-- REVIEW/QA ONLY. Additive account contract against the existing participants,
-- couples and couple_members tables. Never apply to production without approval.
-- The legacy signup/CRM, pilots, private content and messaging tables are untouched.
begin;
create schema if not exists anthos_account_private;
revoke all on schema anthos_account_private from public, anon, authenticated;
grant usage on schema anthos_account_private to authenticated;

create table public.anthos_account_pilot_allowlist(
 email_hash text primary key check (email_hash ~ '^[a-f0-9]{64}$'),
 enabled boolean not null default true
);
create table public.anthos_account_enrollments(
 user_id uuid primary key references public.participants(user_id) on delete cascade,
 consent_version text not null check(consent_version='phase1-private-pilot-v1'),
 agreed_at timestamptz not null default now()
);
create table public.anthos_account_invites(
 id uuid primary key default gen_random_uuid(),
 inviter_id uuid not null references public.participants(user_id),
 intended_email text not null check (intended_email=lower(trim(intended_email)) and length(intended_email)<=254),
 token_hash text not null unique check(token_hash ~ '^[a-f0-9]{64}$'),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null,
 revoked_at timestamptz,
 accepted_at timestamptz,
 accepted_by uuid references public.participants(user_id),
 couple_id uuid references public.couples(id),
 check (expires_at>created_at),
 check ((accepted_at is null and accepted_by is null and couple_id is null)
   or (accepted_at is not null and accepted_by is not null and couple_id is not null)),
 check (revoked_at is null or accepted_at is null),
 check (accepted_by is null or accepted_by<>inviter_id)
);
create unique index anthos_invites_one_pending_per_inviter
 on public.anthos_account_invites(inviter_id) where revoked_at is null and accepted_at is null;
create unique index if not exists one_accepted_couple_per_user
 on public.couple_members(user_id) where status='accepted';

alter table public.anthos_account_pilot_allowlist enable row level security;
alter table public.anthos_account_enrollments enable row level security;
alter table public.anthos_account_invites enable row level security;
revoke all on public.anthos_account_pilot_allowlist, public.anthos_account_enrollments,
 public.anthos_account_invites from public, anon, authenticated;

-- The private definer is intentionally not exposed as a Data API schema.
-- The public invoker wrapper below is the only intended RPC; all operations
-- derive actor from provider JWT, require a current auth.sessions row, and
-- constrain results to that person's own profile or consented shared status.
create function anthos_account_private.account_action(p_action text,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=auth.uid(); claims jsonb:=auth.jwt(); session_key uuid;
 actor_email text; profile_name text; enrolled bool; linked_id uuid; partner_name text;
 pending public.anthos_account_invites%rowtype; invite public.anthos_account_invites%rowtype;
 target_email text; plain_token text; token_digest text; new_couple uuid;
 version constant text:='phase1-private-pilot-v1';
begin
 if actor is null or claims->>'role' is distinct from 'authenticated'
   or coalesce(claims->>'session_id','') !~* '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'
   or coalesce(claims->>'is_anonymous','false') <> 'false' then
  raise exception using errcode='42501',message='Authentication required';
 end if;
 session_key:=(claims->>'session_id')::uuid;
 select lower(trim(u.email)) into actor_email from auth.users u
 join auth.sessions s on s.user_id=u.id and s.id=session_key
 where u.id=actor and u.email_confirmed_at is not null and u.is_anonymous is false
   and u.deleted_at is null and (u.banned_until is null or u.banned_until<=clock_timestamp())
   and (s.not_after is null or s.not_after>clock_timestamp());
 if actor_email is null or not exists(
   select 1 from public.anthos_account_pilot_allowlist a
   where a.enabled and a.email_hash=encode(sha256(convert_to(actor_email,'UTF8')),'hex')) then
  raise exception using errcode='42501',message='Authentication required';
 end if;
 if p_payload is null or jsonb_typeof(p_payload)<>'object' or length(p_payload::text)>4000 then
  raise exception using errcode='22023',message='Invalid account request';
 end if;
 if p_action not in ('status','profile','create-invite','review-invite','accept-invite','reject-invite','revoke-invite','unlink')
   or p_action is null then raise exception using errcode='22023',message='Invalid account action'; end if;
 -- Serializes account mutations during the limited pilot; prevents competing
 -- accept/revoke/unlink races (the existing accepted-membership index also guards uniqueness).
 if p_action<>'status' then perform pg_advisory_xact_lock(hashtextextended('anthos-account-phase1-link-v1',0)); end if;
 select p.display_name into profile_name from public.participants p where p.user_id=actor;
 enrolled:=exists(select 1 from public.anthos_account_enrollments e where e.user_id=actor and e.consent_version=version);
 select m.couple_id into linked_id from public.couple_members m join public.couples c on c.id=m.couple_id
 where m.user_id=actor and m.status='accepted' and c.status='active';
 if p_action='status' then
  if not enrolled then return jsonb_build_object('ok',true,'state','profile-required'); end if;
  if linked_id is not null then
   select p.display_name into partner_name from public.couple_members m join public.participants p on p.user_id=m.user_id
   where m.couple_id=linked_id and m.user_id<>actor and m.status='accepted';
   if partner_name is null then raise exception using errcode='42501',message='Membership unavailable'; end if;
   return jsonb_build_object('ok',true,'state','linked','displayName',profile_name,'partnerName',partner_name,'monthState','not-assigned');
  end if;
  select * into pending from public.anthos_account_invites i where i.inviter_id=actor
    and i.revoked_at is null and i.accepted_at is null and i.expires_at>clock_timestamp();
  return jsonb_build_object('ok',true,'state',case when pending.id is null then 'unlinked' else 'awaiting-partner' end,
    'displayName',profile_name,'inviteExpiresAt',pending.expires_at,'intendedEmail',pending.intended_email);
 end if;
 if p_action='profile' then
  profile_name:=trim(coalesce(p_payload->>'displayName',''));
  if length(profile_name) not between 1 and 80 or profile_name ~ '[<>[:cntrl:]]'
    or p_payload->'adult' is distinct from 'true'::jsonb
    or p_payload->'married' is distinct from 'true'::jsonb
    or p_payload->'consent' is distinct from 'true'::jsonb
    or p_payload->>'consentVersion' is distinct from version then
    raise exception using errcode='22023',message='Review your name and consent'; end if;
  insert into public.participants(user_id,display_name) values(actor,profile_name)
    on conflict(user_id) do update set display_name=excluded.display_name;
  insert into public.anthos_account_enrollments(user_id,consent_version) values(actor,version) on conflict(user_id) do nothing;
  return jsonb_build_object('ok',true);
 end if;
 if not enrolled then raise exception using errcode='42501',message='Complete your own profile first'; end if;
 if p_action='unlink' then
  if p_payload->'confirm' is distinct from 'true'::jsonb or linked_id is null then
    raise exception using errcode='22023',message='Confirm the current link'; end if;
  -- Close shared access for both immediately. Retain data for later R06
  -- export/retention policy; do not delete or transfer anybody's private content.
  update public.couple_members set status='withdrawn' where couple_id=linked_id and status='accepted';
  update public.couples set status='closed' where id=linked_id and status='active';
  return jsonb_build_object('ok',true);
 end if;
 if p_action='revoke-invite' then
  update public.anthos_account_invites set revoked_at=clock_timestamp() where inviter_id=actor
   and accepted_at is null and revoked_at is null;
  return jsonb_build_object('ok',true);
 end if;
 if p_action='create-invite' then
  if p_payload->'confirm' is distinct from 'true'::jsonb then raise exception using errcode='22023',message='Explicit consent required'; end if;
  if linked_id is not null or exists(select 1 from public.couple_members m where m.user_id=actor and m.status='accepted') then
    raise exception using errcode='22023',message='A current membership already exists'; end if;
  target_email:=lower(trim(coalesce(p_payload->>'email','')));
  if length(target_email)>254 or target_email !~ '^[^[:space:]@<>]+@[^[:space:]@<>]+\.[^[:space:]@<>]+$'
     or target_email=actor_email then raise exception using errcode='22023',message='Enter your spouse’s separate email'; end if;
  update public.anthos_account_invites set revoked_at=clock_timestamp()
   where inviter_id=actor and revoked_at is null and accepted_at is null;
  plain_token:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
  insert into public.anthos_account_invites(inviter_id,intended_email,token_hash,expires_at)
   values(actor,target_email,encode(sha256(convert_to(plain_token,'UTF8')),'hex'),clock_timestamp()+interval '24 hours')
   returning * into pending;
  return jsonb_build_object('ok',true,'invitationCode',plain_token,'expiresAt',pending.expires_at);
 end if;
 plain_token:=coalesce(p_payload->>'token','');
 if plain_token !~ '^[a-f0-9]{64}$' then raise exception using errcode='22023',message='Invitation unavailable'; end if;
 token_digest:=encode(sha256(convert_to(plain_token,'UTF8')),'hex');
 select * into invite from public.anthos_account_invites i where i.token_hash=token_digest
   and i.intended_email=actor_email and i.inviter_id<>actor and i.accepted_at is null
   and i.revoked_at is null and i.expires_at>clock_timestamp() for update;
 if invite.id is null then raise exception using errcode='22023',message='Invitation unavailable'; end if;
 if p_action='reject-invite' then
  update public.anthos_account_invites set revoked_at=clock_timestamp() where id=invite.id;
  return jsonb_build_object('ok',true);
 end if;
 if exists(select 1 from public.couple_members m where m.user_id in (actor,invite.inviter_id) and m.status='accepted')
  or not exists(select 1 from public.anthos_account_enrollments e where e.user_id=invite.inviter_id and e.consent_version=version)
  or not exists(select 1 from auth.users u join public.anthos_account_pilot_allowlist a
      on a.email_hash=encode(sha256(convert_to(lower(trim(u.email)),'UTF8')),'hex') and a.enabled
      where u.id=invite.inviter_id and u.email_confirmed_at is not null and u.is_anonymous is false
        and u.deleted_at is null and (u.banned_until is null or u.banned_until<=clock_timestamp())) then
    raise exception using errcode='22023',message='Invitation unavailable';
 end if;
 if p_action='review-invite' then
   select display_name into partner_name from public.participants where user_id=invite.inviter_id;
   return jsonb_build_object('ok',true,'inviterName',partner_name,'expiresAt',invite.expires_at);
 end if;
 if p_action<>'accept-invite' or p_payload->'confirm' is distinct from 'true'::jsonb then
  raise exception using errcode='22023',message='Explicit consent required';
 end if;
 insert into public.couples(status) values('active') returning id into new_couple;
 insert into public.couple_members(couple_id,user_id,status) values
   (new_couple,invite.inviter_id,'accepted'),(new_couple,actor,'accepted');
 update public.anthos_account_invites set accepted_at=clock_timestamp(),accepted_by=actor,couple_id=new_couple where id=invite.id;
 update public.anthos_account_invites set revoked_at=clock_timestamp()
 where accepted_at is null and revoked_at is null and inviter_id in (actor,invite.inviter_id);
 return jsonb_build_object('ok',true);
end $$;
revoke all on function anthos_account_private.account_action(text,jsonb) from public,anon,authenticated;
grant execute on function anthos_account_private.account_action(text,jsonb) to authenticated;
create function public.anthos_customer_account_action(p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select anthos_account_private.account_action(p_action,p_payload)
$$;
revoke all on function public.anthos_customer_account_action(text,jsonb) from public,anon,authenticated;
grant execute on function public.anthos_customer_account_action(text,jsonb) to authenticated;
commit;
