-- DISPOSABLE CI ONLY: mirrors the specific immutable edition columns consumed
-- by R09. Production uses the actual comic tables and its existing seal guard.
create table public.anthos_comic_editions(id uuid primary key,state text,mode text,closing_reflection text);
create table public.anthos_comic_compilations(edition_id uuid primary key references public.anthos_comic_editions(id),digest text,review jsonb);
create table public.anthos_comic_chapters(edition_id uuid references public.anthos_comic_editions(id),day int,page_art_path text,page_art_digest text,page_visual_review jsonb,primary key(edition_id,day));
insert into public.anthos_comic_editions values('30000000-0000-0000-0000-000000000001','in_review','shared','A fixture closing reflection');
insert into public.anthos_comic_compilations values('30000000-0000-0000-0000-000000000001',repeat('c',64),jsonb_build_object('accepted',true,'digest',repeat('c',64),'reviewer','Fixture reviewer','publicationAllowed',false));
insert into public.anthos_comic_chapters select '30000000-0000-0000-0000-000000000001',d,'fixture/page-'||d,repeat(d::text,64),'{"safe":true}' from generate_series(1,7)d;
