-- Synthetic legacy schema only, no production/customer data.
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create table public.deep_dive_stories(id uuid primary key);
create table public.anthos_atlas_skill_catalog(skill_id text primary key);
create table public.anthos_jj2_scenarios(id uuid primary key,source_story_id uuid references public.deep_dive_stories(id),content_version integer not null,mode text not null,learning_objective text not null,episode_studio jsonb not null);
insert into public.deep_dive_stories values ('00000000-0000-4000-8000-000000000001');
insert into public.anthos_atlas_skill_catalog values ('s-decisions'),('g-start');
insert into public.anthos_jj2_scenarios values ('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001',1,'shared','Make shared decisions','{"primarySkill":"s-decisions","supportingSkills":["g-start"],"learningObjective":"Make shared decisions"}');
