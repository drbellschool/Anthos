-- Disposable CI only: two spouses, an outsider, expired invitation and a stored photo.
set role service_role;
do $$declare
 a text:=repeat('a5',32); b text:=repeat('e',64); outsider text:=repeat('f',64);
 month text; r jsonb; trip text:='20000000-0000-0000-0000-000000000002'; photo text;
begin
 r:=public.anthos_mobile_story_action('story-status',jsonb_build_object('sessionHash',a));
 month:=left(r->>'today',7)||'-01';
 if r->'names' is distinct from '["Fixture1","Fixture2"]'::jsonb or r->>'weddingDate' is distinct from '2015-06-15' or r->>'adventureCount' is distinct from '1' or r#>>'{adventures,0,id}' is distinct from trip or r#>'{adventures,0,photos}' is distinct from '[0]'::jsonb then raise exception 'wrong actual dashboard projection %',r;end if;
 if r::text like '%photoPath%' or r::text like '%private material%' then raise exception 'private path or reflection exposed';end if;
 photo:=public.anthos_mobile_story_action('story-photo',jsonb_build_object('sessionHash',b,'adventureId',trip,'index',0))->>'photoPath';
 if photo is distinct from trip||'/0-33333333-3333-3333-3333-333333333333.jpg' then raise exception 'saved partner photo not authorized';end if;
 begin perform public.anthos_mobile_story_action('story-photo',jsonb_build_object('sessionHash',a,'adventureId','20000000-0000-0000-0000-000000000099','index',0));raise exception 'foreign adventure accepted';exception when invalid_parameter_value then null;end;
 begin perform public.anthos_mobile_story_action('story-status',jsonb_build_object('sessionHash',outsider));raise exception 'outsider story access';exception when insufficient_privilege or invalid_parameter_value then null;end;
 begin perform public.anthos_mobile_story_action('story-share',jsonb_build_object('sessionHash',a,'monthKey',month,'quote','Never shared'));raise exception 'unconfirmed share';exception when invalid_parameter_value then null;end;
 r:=public.anthos_mobile_story_action('story-share',jsonb_build_object('sessionHash',a,'monthKey',month,'quote','Our shared words','confirm',true));
 if r#>>'{whispers,0,mine}' is distinct from 'true' or r#>>'{whispers,0,quote}' is distinct from 'Our shared words' then raise exception 'author share failed';end if;
 r:=public.anthos_mobile_story_action('story-status',jsonb_build_object('sessionHash',b));
 if r#>>'{whispers,0,mine}' is distinct from 'false' or r#>>'{whispers,0,quote}' is distinct from 'Our shared words' then raise exception 'partner share failed';end if;
 r:=public.anthos_mobile_story_action('story-remove',jsonb_build_object('sessionHash',b,'monthKey',month,'authorId','00000000-0000-0000-0000-000000000001'));
 if jsonb_array_length(r->'whispers')<>1 then raise exception 'partner removed author quote';end if;
 r:=public.anthos_mobile_story_action('story-remove',jsonb_build_object('sessionHash',a,'monthKey',month));
 if jsonb_array_length(r->'whispers')<>0 then raise exception 'author could not remove quote';end if;
end$$;
reset role;
update public.anthos_customer_directory set wedding_date='2015-06-16' where id='00000000-0000-0000-0000-000000000002';
set role service_role;
do $$declare r jsonb;begin
 r:=public.anthos_mobile_story_action('story-status',jsonb_build_object('sessionHash',repeat('e',64)));
 if r->>'weddingDate' is not null or r->>'dateState'<>'conflict' then raise exception 'conflicting dates overstated';end if;
end$$;
reset role;
update public.anthos_discovery_pilots set responses='[{"consent":false},{"consent":true}]',revision=revision+1 where pilot_kind='paraclete';
set role service_role;
do $$declare r jsonb;begin
 r:=public.anthos_mobile_story_action('story-status',jsonb_build_object('sessionHash',repeat('e',64)));
 if r->>'adventureCount'<>'0' then raise exception 'withdrawn memories returned';end if;
 begin perform public.anthos_mobile_story_action('story-photo',jsonb_build_object('sessionHash',repeat('e',64),'adventureId','20000000-0000-0000-0000-000000000002','index',0));raise exception 'withdrawn photo returned';exception when invalid_parameter_value then null;end;
 r:=public.anthos_mobile_account_action('status',jsonb_build_object('sessionHash',repeat('e',64)));
 perform public.anthos_mobile_account_action('pair-withdraw',jsonb_build_object('sessionHash',repeat('e',64),'confirm',true,'expectedRevision',r->'pairRevision'));
 begin perform public.anthos_mobile_story_action('story-status',jsonb_build_object('sessionHash',repeat('a5',32)));raise exception 'unlinked story access';exception when invalid_parameter_value then null;end;
end$$;
reset role;
do $$begin
 if has_function_privilege('anon','public.anthos_mobile_story_action(text,jsonb)','execute') or has_function_privilege('authenticated','public.anthos_mobile_story_action(text,jsonb)','execute') or not has_function_privilege('service_role','public.anthos_mobile_story_action(text,jsonb)','execute') or has_table_privilege('service_role','anthos_mobile_private.story_whispers','select') then raise exception 'story privileges exposed';end if;
 raise notice 'PASS linked dates, actual retained memories, photo grants, author-owned shared quotes, conflict/withdrawal/outsider denial, service-only access';
end$$;
