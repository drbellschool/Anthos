-- 5.1 additive chapter-level artwork; retain legacy panel art and compiler compatibility.
begin;
alter table public.anthos_comic_chapters add column page_art_path text, add column page_art_digest text, add column page_visual_review jsonb;
alter table public.anthos_comic_chapters add constraint comic_chapter_page_art_complete check((page_art_path is null and page_art_digest is null and page_visual_review is null) or (page_art_path is not null and page_art_digest is not null and page_visual_review is not null and length(btrim(page_art_path))>0 and page_art_digest ~ '^[0-9a-f]{64}$' and jsonb_typeof(page_visual_review)='object' and page_visual_review->>'safe' is not distinct from 'true'));
create or replace function public.anthos_comic_compile_draft(p_workspace uuid,p_revision integer,p_digest text) returns uuid language plpgsql security invoker set search_path='' as $$
declare w public.anthos_comic_workspaces%rowtype; s jsonb; src jsonb; rev jsonb; c jsonb; p jsonb; a jsonb; q jsonb; e jsonb; img jsonb; ed uuid; d integer; n integer; v integer; score numeric; k text; page_mode boolean; page_img jsonb;
begin
 select * into w from public.anthos_comic_workspaces where id=p_workspace for update;
 if not found or w.revision<>p_revision then raise exception 'Stale workspace revision'; end if;
 s=w.state; page_mode=coalesce(s->>'renderMode'='page',false); src=s->'draft'->'curriculum'; rev=s->'review';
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
  if page_mode then
   page_img=s->'pageArt'->d::text;
   if page_img->>'state' is distinct from 'ready' or page_img->'review'->>'safe' is distinct from 'true' or page_img->'issues' is distinct from '[]'::jsonb or coalesce(page_img->>'path','') not like 'comics51/'||p_workspace::text||'/%' or coalesce(page_img->>'digest','') !~ '^[0-9a-f]{64}
  n=0;
  for p in select value from jsonb_array_elements(c->'panels') loop
   n=n+1; img=s->'art'->(d::text||':'||n::text);
   if (p->>'panelNo')::int is distinct from n or (not page_mode and (img->>'state' is distinct from 'ready' or coalesce(img->>'path','') not like 'comics50/'||p_workspace::text||'/%')) then raise exception 'Artwork or panel missing'; end if;
   insert into public.anthos_comic_panels(edition_id,day,panel_no,visual_brief,dialogue,narration,action_text,art_path,art_digest,alt_text) values(ed,d,n,p->>'visualBrief',p->'dialogue',p->>'narration',p->>'action',case when page_mode then null else img->>'path' end,case when page_mode then null else img->>'digest' end,p->>'altText');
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
 then raise exception 'Reviewed full page required: %',d; end if;
   insert into public.anthos_comic_chapters(edition_id,day,title,sophia_note,commitment_prompt,page_art_path,page_art_digest,page_visual_review) values(ed,d,c->>'title',c->>'sophiaNote',c->>'commitmentPrompt',page_img->>'path',page_img->>'digest',page_img->'review');
  else
   insert into public.anthos_comic_chapters(edition_id,day,title,sophia_note,commitment_prompt) values(ed,d,c->>'title',c->>'sophiaNote',c->>'commitmentPrompt');
  end if;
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
