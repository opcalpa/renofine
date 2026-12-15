-- Carls ok 15 dec (produktionsändring i RLS, bevis före/efter för ägare, inbjuden, länkgäst, utomstående, anon i sessionen).
-- En gäst som kom in via en delningslänk (project_shares.plan_link_id) ska se ritningen, inte människorna eller fotona:
-- 1. visible_profile_ids(): en länkrad räknas inte som "projekt jag arbetar i", så gästen ser bara sig själv.
--    Ägaren och inbjudna oförändrade (deras rader har plan_link_id null).
-- 2. photos: en RESTRICTIVE spärr för den som bara är länkgäst i fotots projekt.
-- Revert: kör förra definitionen av visible_profile_ids (utan raden "and s.plan_link_id is null") och
--   drop policy if exists "Plan link guests see no photos" on public.photos; drop policy if exists "Plan link guests see no activity" on public.activity_log; drop function if exists public.is_plan_link_guest(uuid);

CREATE OR REPLACE FUNCTION public.visible_profile_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with me as (select public.get_user_profile_id() as id),
  my_properties as (
    select pr.id from public.properties pr where pr.owner_id = (select id from me)
    union
    select m.property_id from public.property_members m
    where m.member_profile_id = (select id from me) and m.accepted_at is not null
  ),
  my_projects as (
    select p.id from public.projects p where p.owner_id = (select id from me)
    union
    select s.project_id from public.project_shares s where s.shared_with_user_id = (select id from me)
      and s.plan_link_id is null
    union
    select p.id from public.projects p where p.property_id in (select id from my_properties)
  )
  select id from me
  union select p.owner_id from public.projects p where p.id in (select id from my_projects)
  union select s.shared_with_user_id from public.project_shares s where s.project_id in (select id from my_projects)
  union select pr.owner_id from public.properties pr where pr.id in (select id from my_properties)
  union select m.member_profile_id from public.property_members m where m.property_id in (select id from my_properties)
  union select d.to_user_id from public.direct_messages d where d.from_user_id = (select id from me)
  union select d.from_user_id from public.direct_messages d where d.to_user_id = (select id from me)
  union select s.shared_with_user_id from public.project_shares s
        join public.projects p on p.id = s.project_id where p.project_type = 'public_demo'
  union select p.owner_id from public.projects p where p.project_type = 'public_demo'
  union select a.id from public.profiles a
        where exists (select 1 from public.profiles x where x.id = (select id from me) and x.is_system_admin);
$function$;

create or replace function public.is_plan_link_guest(p_project_id uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select p_project_id is not null
    and exists (select 1 from public.project_shares s
                where s.project_id = p_project_id and s.plan_link_id is not null
                  and s.shared_with_user_id = public.get_user_profile_id())
    and not exists (select 1 from public.project_shares s
                    where s.project_id = p_project_id and s.plan_link_id is null
                      and s.shared_with_user_id = public.get_user_profile_id())
    and not public.user_owns_project(p_project_id);
$$;

drop policy if exists "Plan link guests see no photos" on public.photos;
create policy "Plan link guests see no photos" on public.photos as restrictive for select
  using (not public.is_plan_link_guest(public.resolve_project_id_from_entity(linked_to_type, linked_to_id)));

-- 3. activity_log: läses via user_has_project_access och bär medlemmarnas namn; samma spärr som fotona.
drop policy if exists "Plan link guests see no activity" on public.activity_log;
create policy "Plan link guests see no activity" on public.activity_log as restrictive for select
  using (not public.is_plan_link_guest(project_id));
