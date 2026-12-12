-- PROPOSED 5.0 schema, not a production migration. Run only in disposable QA.
-- Additive extension: old stories and chapters retain their existing contracts.
begin;
create table public.anthos_comic_editions (
 id uuid primary key default gen_random_uuid(),
 scenario_id uuid not null references public.anthos_jj2_scenarios(id) on delete restrict,
 source_story_id uuid not null references public.deep_dive_stories(id) on delete restrict,
 curriculum_version integer not null check(curriculum_version>0),
 edition_version integer not null check(edition_version>0),
 title text not null check(length(btrim(title))>0),
 mode text not null check(mode in ('shared','individual')),
 learning_objective text not null check(length(btrim(learning_objective))>0),
 primary_skill text not null references public.anthos_atlas_skill_catalog(skill_id),
 supporting_skills text[] not null default '{}',
 source_snapshot jsonb not null check(jsonb_typeof(source_snapshot)='object'),
 closing_reflection text,
 state text not null default 'draft' check(state in ('draft','in_review','sealed')),
 created_at timestamptz not null default now(),
 unique(scenario_id,edition_version),
 check(cardinality(supporting_skills)<=2 and not(primary_skill=any(supporting_skills)))
);
create function public.anthos_comic_validate_source() returns trigger language plpgsql security invoker set search_path='' as $$
declare s record;
begin
 select id,source_story_id,content_version,mode,learning_objective,episode_studio into s from public.anthos_jj2_scenarios where id=new.scenario_id;
 if not found or s.source_story_id is distinct from new.source_story_id or s.content_version is distinct from new.curriculum_version or s.mode is distinct from new.mode or s.episode_studio->>'primarySkill' is distinct from new.primary_skill or new.supporting_skills is distinct from array(select jsonb_array_elements_text(coalesce(s.episode_studio->'supportingSkills','[]'::jsonb))) or new.source_snapshot is distinct from s.episode_studio or new.learning_objective is distinct from coalesce(s.episode_studio->>'learningObjective',s.learning_objective) then
 raise exception 'Comic curriculum snapshot does not match scenario';
 end if;
 if exists(select 1 from unnest(new.supporting_skills) x(skill) left join public.anthos_atlas_skill_catalog k on k.skill_id=x.skill where k.skill_id is null) or cardinality(new.supporting_skills)<>(select count(distinct x) from unnest(new.supporting_skills) x) then raise exception 'Invalid supporting skill'; end if;
 if new.state<>'draft' then raise exception 'New comic must begin as draft'; end if;
 return new;
end $$;
create trigger comic_validate_source before insert on public.anthos_comic_editions for each row execute function public.anthos_comic_validate_source();
create table public.anthos_comic_chapters (
 edition_id uuid not null references public.anthos_comic_editions(id) on delete restrict,
 day smallint not null check(day between 1 and 7),
 title text not null check(length(btrim(title))>0),
 summary text not null default '', sophia_note text not null default '', commitment_prompt text not null default '',
 primary key(edition_id,day)
);
create table public.anthos_comic_panels (
 edition_id uuid not null, day smallint not null, panel_no smallint not null check(panel_no between 1 and 20),
 visual_brief text not null check(length(btrim(visual_brief))>0),
 dialogue jsonb not null default '[]' check(jsonb_typeof(dialogue)='array'),
 narration text not null default '', action_text text not null default '', art_path text, art_digest text, alt_text text,
 primary key(edition_id,day,panel_no), foreign key(edition_id,day) references public.anthos_comic_chapters(edition_id,day) on delete restrict,
 check((art_path is null and art_digest is null) or (art_path is not null and art_digest is not null and alt_text is not null and length(btrim(art_path))>0 and art_digest ~ '^[0-9a-f]{64}$' and length(btrim(alt_text))>0))
);
create table public.anthos_comic_questions (
 edition_id uuid not null, day smallint not null, question_no smallint not null check(question_no between 1 and 10),
 kind text not null check(kind in ('true_false','reflection')),
 prompt text not null check(length(btrim(prompt))>0),
 correct_answer boolean, rationale text, misconception text,
 skill_id text not null references public.anthos_atlas_skill_catalog(skill_id),
 panel_no smallint not null,
 primary key(edition_id,day,question_no), foreign key(edition_id,day,panel_no) references public.anthos_comic_panels(edition_id,day,panel_no) on delete restrict,
 check((kind='true_false' and correct_answer is not null and rationale is not null and length(btrim(rationale))>0 and misconception is not null and length(btrim(misconception))>0) or (kind='reflection' and correct_answer is null))
);
create table public.anthos_comic_skill_evidence (
 id uuid primary key default gen_random_uuid(),
 edition_id uuid not null, day smallint not null, panel_no smallint not null,
 skill_id text not null references public.anthos_atlas_skill_catalog(skill_id),
 character_key text not null check(length(btrim(character_key))>0),
 evidence_kind text not null check(evidence_kind in ('dialogue','action','visual')),
 source_anchor text not null check(length(btrim(source_anchor))>0),
 alignment text not null check(alignment in ('misaligned','attempted','demonstrated','not_observed')),
 rationale text not null check(length(btrim(rationale))>0),
 foreign key(edition_id,day,panel_no) references public.anthos_comic_panels(edition_id,day,panel_no) on delete restrict
);
-- Sealing intentionally unavailable at this phase. P4.4 must implement certified publication.
create function public.anthos_comic_guard_edition() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='DELETE' then if old.state='sealed' then raise exception 'Sealed comic immutable'; end if; return old; end if;
 if old.state='sealed' or new.state='sealed' then raise exception 'Seal unavailable pending certification implementation'; end if;
 if row(new.id,new.scenario_id,new.source_story_id,new.curriculum_version,new.edition_version,new.mode,new.learning_objective,new.primary_skill,new.supporting_skills,new.source_snapshot) is distinct from row(old.id,old.scenario_id,old.source_story_id,old.curriculum_version,old.edition_version,old.mode,old.learning_objective,old.primary_skill,old.supporting_skills,old.source_snapshot) then raise exception 'Curriculum identity immutable'; end if;
 return new;
end $$;
create trigger comic_guard_edition before update or delete on public.anthos_comic_editions for each row execute function public.anthos_comic_guard_edition();
create function public.anthos_comic_guard_child() returns trigger language plpgsql security invoker set search_path='' as $$
declare parent_id uuid; parent_state text;
begin
 if tg_op='UPDATE' and old.edition_id is distinct from new.edition_id then raise exception 'Cannot move content between editions'; end if;
 if tg_op='DELETE' then parent_id=old.edition_id; else parent_id=new.edition_id; end if;
 select state into parent_state from public.anthos_comic_editions where id=parent_id for update;
 if not found or parent_state='sealed' then raise exception 'Edition unavailable or sealed'; end if;
 if tg_op='DELETE' then return old; end if; return new;
end $$;
do $$ declare t text; begin
 foreach t in array array['anthos_comic_editions','anthos_comic_chapters','anthos_comic_panels','anthos_comic_questions','anthos_comic_skill_evidence'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public, anon, authenticated',t);
 execute format('grant select,insert,update,delete on public.%I to service_role',t);
 if t<>'anthos_comic_editions' then execute format('create trigger comic_guard_child before insert or update or delete on public.%I for each row execute function public.anthos_comic_guard_child()',t); end if;
 end loop;
end $$;
revoke all on function public.anthos_comic_validate_source(),public.anthos_comic_guard_edition(),public.anthos_comic_guard_child() from public,anon,authenticated;
create table public.anthos_comic_workspaces (
 id uuid primary key default gen_random_uuid(), scenario_id uuid not null references public.anthos_jj2_scenarios(id) on delete restrict, revision integer not null default 1 check(revision>0), state jsonb not null check(jsonb_typeof(state)='object'), created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.anthos_comic_compilations (
 workspace_id uuid not null references public.anthos_comic_workspaces(id) on delete restrict,
 digest text not null check(digest ~ '^[0-9a-f]{64}$'),
 edition_id uuid not null unique references public.anthos_comic_editions(id) on delete restrict,
 workspace_revision integer not null check(workspace_revision>0),
 review jsonb not null check(jsonb_typeof(review)='object'),
 compiled_at timestamptz not null default now(),
 primary key(workspace_id,digest)
);
alter table public.anthos_comic_workspaces enable row level security;
alter table public.anthos_comic_compilations enable row level security;
revoke all on public.anthos_comic_workspaces,public.anthos_comic_compilations from public, anon, authenticated;
grant select,insert,update,delete on public.anthos_comic_workspaces to service_role;
grant select,insert on public.anthos_comic_compilations to service_role;
-- Server has independently validated actual panel evidence and human rubric before invoking.
-- Transaction copies the pinned, stored workspace into normalized draft rows; never publishes.
-- Compiled in-review artifacts are immutable until a future explicitly designed publication transition.
create function public.anthos_comic_guard_compiled() returns trigger language plpgsql security invoker set search_path='' as $$
declare ed uuid;
begin
 if tg_table_name='anthos_comic_editions' then
  if tg_op='DELETE' then ed=old.id; else ed=new.id; end if;
 else
  if tg_op='DELETE' then ed=old.edition_id; else ed=new.edition_id; end if;
 end if;
 if exists(select 1 from public.anthos_comic_compilations where edition_id=ed) then raise exception 'Compiled edition immutable; create a new revision'; end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end $$;
do $$ declare t text; begin
 foreach t in array array['anthos_comic_editions','anthos_comic_chapters','anthos_comic_panels','anthos_comic_questions','anthos_comic_skill_evidence'] loop
  if t='anthos_comic_editions' then execute format('create trigger comic_compiled_guard before update or delete on public.%I for each row execute function public.anthos_comic_guard_compiled()',t);
  else execute format('create trigger comic_compiled_guard before insert or update or delete on public.%I for each row execute function public.anthos_comic_guard_compiled()',t); end if;
 end loop;
end $$;
revoke all on function public.anthos_comic_guard_compiled() from public,anon,authenticated;
create function public.anthos_comic_compile_draft(p_workspace uuid,p_revision integer,p_digest text) returns uuid language plpgsql security invoker set search_path='' as $$
declare w public.anthos_comic_workspaces%rowtype; s jsonb; src jsonb; rev jsonb; c jsonb; p jsonb; a jsonb; q jsonb; e jsonb; img jsonb; ed uuid; d integer; n integer; v integer; score numeric; k text;
begin
 select * into w from public.anthos_comic_workspaces where id=p_workspace for update;
 if not found or w.revision<>p_revision then raise exception 'Stale workspace revision'; end if;
 s=w.state; src=s->'draft'->'curriculum'; rev=s->'review';
 if p_digest is null or p_digest !~ '^[0-9a-f]{64}$' or rev->>'digest' is distinct from p_digest or rev->>'accepted' is distinct from 'true' or rev->>'publicationAllowed' is distinct from 'false' or nullif(btrim(rev->>'reviewer'),'') is null then raise exception 'Exact accepted human review required'; end if;
 score=0;
 foreach k in array array['skillAlignment','behavioralEvidence','dramatization','dialogue','illustration','assessment','continuity','resolution','usability'] loop
  if jsonb_typeof(rev->'scores'->k) is distinct from 'number' or (rev->'scores'->>k)!~'^[0-9]+$' or (rev->'scores'->>k)::int not between 7 and 10 or (k in ('skillAlignment','behavioralEvidence') and (rev->'scores'->>k)::int<8) then raise exception 'Human score below threshold'; end if;
  score=score+(rev->'scores'->>k)::int*case k when 'skillAlignment' then 2.5 when 'behavioralEvidence' then 1.5 when 'dramatization' then 1.5 when 'dialogue' then 1 when 'illustration' then 1 when 'assessment' then 1 else 0.5 end;
 end loop;
 if score<80 or (rev->>'score')::numeric is distinct from score then raise exception 'Invalid overall review score'; end if;
 select edition_id into ed from public.anthos_comic_compilations where workspace_id=p_workspace and digest=p_digest;
 if found then return ed; end if;
 if jsonb_typeof(s->'chapters') is distinct from 'object' or (select count(*) from jsonb_object_keys(s->'chapters'))<>7 then raise exception 'Seven chapters required'; end if;
 perform pg_advisory_xact_lock(hashtextextended(w.scenario_id::text,0));
 select coalesce(max(edition_version),0)+1 into v from public.anthos_comic_editions where scenario_id=w.scenario_id;
 insert into public.anthos_comic_editions(scenario_id,source_story_id,curriculum_version,edition_version,title,mode,learning_objective,primary_skill,supporting_skills,source_snapshot,closing_reflection)
 values(w.scenario_id,(src->>'sourceStoryId')::uuid,(src->>'curriculumVersion')::int,v,s->'draft'->'plan'->>'title',src->>'mode',src->>'learningObjective',src->>'primarySkill',array(select jsonb_array_elements_text(src->'supportingSkills')),src->'snapshot',s->'draft'->'plan'->>'closingReflection') returning id into ed;
 for d in 1..7 loop
  c=s->'chapters'->d::text; a=s->'audits'->d::text;
  if (c->>'day')::int is distinct from d or jsonb_typeof(c->'panels') is distinct from 'array' or jsonb_array_length(c->'panels') not between 6 and 10 or a->'issues' is distinct from '[]'::jsonb or a->'report'->>'continuityPass' is distinct from 'true' then raise exception 'Incomplete chapter or audit: %',d; end if;
  insert into public.anthos_comic_chapters(edition_id,day,title,sophia_note,commitment_prompt) values(ed,d,c->>'title',c->>'sophiaNote',c->>'commitmentPrompt');
  n=0;
  for p in select value from jsonb_array_elements(c->'panels') loop
   n=n+1; img=s->'art'->(d::text||':'||n::text);
   if (p->>'panelNo')::int is distinct from n or img->>'state' is distinct from 'ready' or coalesce(img->>'path','') not like 'comics50/'||p_workspace::text||'/%' then raise exception 'Artwork or panel missing'; end if;
   insert into public.anthos_comic_panels(edition_id,day,panel_no,visual_brief,dialogue,narration,action_text,art_path,art_digest,alt_text) values(ed,d,n,p->>'visualBrief',p->'dialogue',p->>'narration',p->>'action',img->>'path',img->>'digest',p->>'altText');
  end loop;
  if jsonb_typeof(a->'report'->'questions') is distinct from 'array' or jsonb_array_length(a->'report'->'questions')<>3 then raise exception 'Three questions required'; end if;
  n=0;
  for q in select value from jsonb_array_elements(a->'report'->'questions') loop
   n=n+1; insert into public.anthos_comic_questions(edition_id,day,question_no,kind,prompt,correct_answer,rationale,misconception,skill_id,panel_no) values(ed,d,n,'true_false',q->>'statement',(q->>'correctAnswer')::boolean,q->>'rationale',q->>'misconception',q->>'skillId',(q->>'panelNo')::smallint);
  end loop;
  insert into public.anthos_comic_questions(edition_id,day,question_no,kind,prompt,skill_id,panel_no) values(ed,d,4,'reflection',a->'report'->>'reflectionPrompt',src->>'primarySkill',1);
  for e in select value from jsonb_array_elements(a->'report'->'evidence') loop
   insert into public.anthos_comic_skill_evidence(edition_id,day,panel_no,skill_id,character_key,evidence_kind,source_anchor,alignment,rationale) values(ed,d,(e->>'panelNo')::smallint,e->>'skillId',e->>'character',e->>'kind',e->>'quote',e->>'alignment',e->>'rationale');
  end loop;
 end loop;
 update public.anthos_comic_editions set state='in_review' where id=ed;
 insert into public.anthos_comic_compilations(workspace_id,digest,edition_id,workspace_revision,review) values(p_workspace,p_digest,ed,p_revision,rev);
 return ed;
end $$;
revoke all on function public.anthos_comic_compile_draft(uuid,integer,text) from public,anon,authenticated;
grant execute on function public.anthos_comic_compile_draft(uuid,integer,text) to service_role;
commit;
