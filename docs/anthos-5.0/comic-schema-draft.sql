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
 narration text not null default '', art_path text, art_digest text, alt_text text,
 primary key(edition_id,day,panel_no), foreign key(edition_id,day) references public.anthos_comic_chapters(edition_id,day) on delete restrict,
 check((art_path is null and art_digest is null) or (art_path is not null and art_digest is not null and alt_text is not null and length(btrim(art_path))>0 and art_digest ~ '^[0-9a-f]{64}))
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
alter table public.anthos_comic_workspaces enable row level security;
revoke all on public.anthos_comic_workspaces from public, anon, authenticated;
grant select,insert,update,delete on public.anthos_comic_workspaces to service_role;
commit;
 and length(btrim(alt_text))>0))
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
alter table public.anthos_comic_workspaces enable row level security;
revoke all on public.anthos_comic_workspaces from public, anon, authenticated;
grant select,insert,update,delete on public.anthos_comic_workspaces to service_role;
commit;
