\set ON_ERROR_STOP on
insert into public.anthos_comic_editions(id,scenario_id,source_story_id,curriculum_version,edition_version,title,mode,learning_objective,primary_skill,supporting_skills,source_snapshot)
select '00000000-0000-4000-8000-000000000003',id,source_story_id,content_version,1,'Synthetic episode',mode,learning_objective,'s-decisions',array['g-start'],episode_studio from public.anthos_jj2_scenarios;
insert into public.anthos_comic_chapters(edition_id,day,title) select '00000000-0000-4000-8000-000000000003',n,'Day '||n from generate_series(1,7) n;
insert into public.anthos_comic_panels(edition_id,day,panel_no,visual_brief,dialogue) values ('00000000-0000-4000-8000-000000000003',1,1,'Kitchen','[{"speaker":"Jack","text":"Can we talk?"}]');
insert into public.anthos_comic_questions(edition_id,day,question_no,kind,prompt,correct_answer,rationale,misconception,skill_id,panel_no) values ('00000000-0000-4000-8000-000000000003',1,1,'true_false','Shared decisions matter',true,'Both voices count','One spouse decides','s-decisions',1);
insert into public.anthos_comic_skill_evidence(edition_id,day,panel_no,skill_id,character_key,evidence_kind,source_anchor,alignment,rationale) values ('00000000-0000-4000-8000-000000000003',1,1,'g-start','jack','dialogue','Can we talk?','attempted','Invites dialogue');
do $$ begin
 if (select count(*) from public.anthos_comic_chapters)<>7 then raise exception 'Roundtrip failed'; end if;
 if has_table_privilege('anon','public.anthos_comic_editions','select') or has_table_privilege('authenticated','public.anthos_comic_questions','select') then raise exception 'Client grants leak'; end if;
 if (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname like 'anthos_comic_%' and c.relkind='r' and c.relrowsecurity)<>7 then raise exception 'RLS missing'; end if;
 begin update public.anthos_comic_editions set state='sealed'; raise exception 'Unexpected sealing' using errcode='XX000'; exception when raise_exception then null; end;
 begin update public.anthos_comic_editions set curriculum_version=2; raise exception 'Unexpected mutation' using errcode='XX000'; exception when raise_exception then null; end;
 begin insert into public.anthos_comic_chapters values ('00000000-0000-4000-8000-000000000003',8,'Invalid','','',''); raise exception 'Unexpected day' using errcode='XX000'; exception when check_violation then null; end;
 begin insert into public.anthos_comic_questions(edition_id,day,question_no,kind,prompt,correct_answer,skill_id,panel_no) values ('00000000-0000-4000-8000-000000000003',1,2,'reflection','Private',true,'s-decisions',1); raise exception 'Unexpected graded reflection' using errcode='XX000'; exception when check_violation then null; end;
 if (select count(*) from public.anthos_jj2_scenarios)<>1 then raise exception 'Legacy changed'; end if;
end $$;

insert into public.anthos_comic_workspaces(scenario_id,state) values ('00000000-0000-4000-8000-000000000002','{"draft":{}}');
do $$ begin if has_table_privilege('authenticated','public.anthos_comic_workspaces','select') then raise exception 'Workspace client grants leak'; end if; end $$;

do $$ begin
 begin update public.anthos_comic_panels set art_path='partial' where day=1; raise exception 'Partial art accepted' using errcode='XX000'; exception when check_violation then null; end;
 if has_function_privilege('authenticated','public.anthos_comic_compile_draft(uuid,integer,text)','execute') then raise exception 'Compile RPC leaked'; end if;
end $$;
-- Fully synthetic complete week; no actual model or artwork is represented.
with days as (select generate_series(1,7) d), panels as (
 select d,jsonb_agg(jsonb_build_object('panelNo',n,'action','Jack sets a receipt down','narration','The room is quiet','dialogue',jsonb_build_array(jsonb_build_object('speaker','Jack','text','Can we talk?')),'visualBrief','A receipt in the kitchen','altText','Receipt in kitchen') order by n) p from days cross join generate_series(1,6) n group by d
), chap as (
 select jsonb_object_agg(d,jsonb_build_object('day',d,'title','Day '||d,'panels',p,'sophiaNote','Notice the decision','commitmentPrompt','Name a decision')) v from panels
), aud as (
 select jsonb_object_agg(d,jsonb_build_object('issues','[]'::jsonb,'report',jsonb_build_object('continuityPass',true,'questions',(select jsonb_agg(jsonb_build_object('panelNo',1,'skillId','s-decisions','statement','Statement '||n,'correctAnswer',n<>2,'rationale','Both voices matter','misconception','One decides')) from generate_series(1,3) n),'reflectionPrompt','What could you try?','evidence',jsonb_build_array(jsonb_build_object('panelNo',1,'skillId','g-start','character','jack','kind','dialogue','quote','Can we talk?','alignment','attempted','rationale','Invites discussion'))))) v from days
), art as (
 select jsonb_object_agg(d||':'||n,jsonb_build_object('state','ready','path','comics50/00000000-0000-4000-8000-000000000004/mock-'||d||'-'||n||'.jpg','digest',repeat('a',64))) v from days cross join generate_series(1,6) n
)
insert into public.anthos_comic_workspaces(id,scenario_id,state)
select '00000000-0000-4000-8000-000000000004',s.id,jsonb_build_object('draft',jsonb_build_object('curriculum',jsonb_build_object('sourceStoryId',s.source_story_id,'curriculumVersion',s.content_version,'mode',s.mode,'learningObjective',s.learning_objective,'primarySkill','s-decisions','supportingSkills',jsonb_build_array('g-start'),'snapshot',s.episode_studio),'plan',jsonb_build_object('title','Compiled synthetic','closingReflection','Reflect together')),'chapters',chap.v,'audits',aud.v,'art',art.v,'review',jsonb_build_object('digest',repeat('b',64),'accepted',true,'publicationAllowed',false,'reviewer','Synthetic QA only','score',90,'scores','{"skillAlignment":9,"behavioralEvidence":9,"dramatization":9,"dialogue":9,"illustration":9,"assessment":9,"continuity":9,"resolution":9,"usability":9}'::jsonb)) from public.anthos_jj2_scenarios s,chap,aud,art;
do $$ declare ed uuid; again uuid; begin
 ed=public.anthos_comic_compile_draft('00000000-0000-4000-8000-000000000004',1,repeat('b',64));
 again=public.anthos_comic_compile_draft('00000000-0000-4000-8000-000000000004',1,repeat('b',64));
 if ed is distinct from again or (select count(*) from public.anthos_comic_panels where edition_id=ed)<>42 or (select count(*) from public.anthos_comic_questions where edition_id=ed)<>28 or (select count(*) from public.anthos_comic_chapters where edition_id=ed)<>7 or (select state from public.anthos_comic_editions where id=ed)<>'in_review' then raise exception 'Compilation failed'; end if;
 begin perform public.anthos_comic_compile_draft('00000000-0000-4000-8000-000000000004',2,repeat('b',64)); raise exception 'Stale revision accepted' using errcode='XX000'; exception when raise_exception then null; end;
end $$;

do $$ declare ed uuid; begin
 select edition_id into ed from public.anthos_comic_compilations where workspace_id='00000000-0000-4000-8000-000000000004';
 begin update public.anthos_comic_panels set narration='tampered' where edition_id=ed; raise exception 'Compiled panel mutation accepted' using errcode='XX000'; exception when raise_exception then null; end;
 begin update public.anthos_comic_editions set title='tampered' where id=ed; raise exception 'Compiled edition mutation accepted' using errcode='XX000'; exception when raise_exception then null; end;
end $$;
