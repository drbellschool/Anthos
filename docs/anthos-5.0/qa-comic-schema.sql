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
 if (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname like 'anthos_comic_%' and c.relkind='r' and c.relrowsecurity)<>6 then raise exception 'RLS missing'; end if;
 begin update public.anthos_comic_editions set state='sealed'; raise exception 'Unexpected sealing' using errcode='XX000'; exception when raise_exception then null; end;
 begin update public.anthos_comic_editions set curriculum_version=2; raise exception 'Unexpected mutation' using errcode='XX000'; exception when raise_exception then null; end;
 begin insert into public.anthos_comic_chapters values ('00000000-0000-4000-8000-000000000003',8,'Invalid','','',''); raise exception 'Unexpected day' using errcode='XX000'; exception when check_violation then null; end;
 begin insert into public.anthos_comic_questions(edition_id,day,question_no,kind,prompt,correct_answer,skill_id,panel_no) values ('00000000-0000-4000-8000-000000000003',1,2,'reflection','Private',true,'s-decisions',1); raise exception 'Unexpected graded reflection' using errcode='XX000'; exception when check_violation then null; end;
 if (select count(*) from public.anthos_jj2_scenarios)<>1 then raise exception 'Legacy changed'; end if;
end $$;

insert into public.anthos_comic_workspaces(scenario_id,state) values ('00000000-0000-4000-8000-000000000002','{"draft":{}}');
do $$ begin if has_table_privilege('authenticated','public.anthos_comic_workspaces','select') then raise exception 'Workspace client grants leak'; end if; end $$;
