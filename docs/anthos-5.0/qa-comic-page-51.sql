-- Synthetic page-mode compilation after legacy fixture tests.
insert into public.anthos_comic_workspaces(id,scenario_id,state)
select '00000000-0000-4000-8000-000000000005',scenario_id,
 state||jsonb_build_object('renderMode','page','art','{}'::jsonb,'review',(state->'review')||jsonb_build_object('digest',repeat('c',64)), 'pageArt',(select jsonb_object_agg(d,jsonb_build_object('state','ready','path','comics51/00000000-0000-4000-8000-000000000005/mock-'||d||'.jpg','digest',repeat('a',64),'issues','[]'::jsonb,'review',jsonb_build_object('safe',true))) from generate_series(1,7) d))
from public.anthos_comic_workspaces where id='00000000-0000-4000-8000-000000000004';
do $$ declare ed uuid; again uuid; begin
 update public.anthos_comic_workspaces set state=jsonb_set(state,'{pageArt,7,state}','"needs_review"') where id='00000000-0000-4000-8000-000000000005';
 begin perform public.anthos_comic_compile_draft('00000000-0000-4000-8000-000000000005',1,repeat('c',64));raise exception 'Unreviewed page compiled' using errcode='XX000';exception when raise_exception then null;end;
 update public.anthos_comic_workspaces set state=jsonb_set(state,'{pageArt,7,state}','"ready"') where id='00000000-0000-4000-8000-000000000005';
 ed=public.anthos_comic_compile_draft('00000000-0000-4000-8000-000000000005',1,repeat('c',64));
 again=public.anthos_comic_compile_draft('00000000-0000-4000-8000-000000000005',1,repeat('c',64));
 if ed is distinct from again or (select count(*) from public.anthos_comic_chapters where edition_id=ed and page_art_path is not null)<>7 or (select count(*) from public.anthos_comic_panels where edition_id=ed and art_path is null)<>42 then raise exception 'Page compile failed';end if;
 begin update public.anthos_comic_chapters set page_art_path='tampered' where edition_id=ed;raise exception 'Compiled page mutation accepted' using errcode='XX000';exception when raise_exception then null;end;
 if has_function_privilege('anon','public.anthos_comic_compile_draft(uuid,integer,text)','execute') then raise exception 'Compile RPC leaked';end if;
end $$;
