-- profiles policy, computed once per query (granskning 2026-10-20, P0, follow-up).
--
-- The step-2 policy called can_view_profile(id) per row. ~35 policies on other
-- tables do an inline `select id from profiles where user_id = auth.uid()`,
-- which seq-scans profiles and evaluates the row policy before that filter:
-- ~85 ms per lookup, ~3 s per projects request. visible_profile_ids() builds
-- the whole set once (an uncorrelated subquery becomes a hashed InitPlan) and
-- each row is a hash probe. Same people as can_view_profile, which stays for
-- single checks.
--
-- Revert (back to the per-row rule, slow but closed):
--   drop policy if exists "Profiles visible to people you work with" on public.profiles;
--   create policy "Profiles visible to people you work with" on public.profiles
--     for select to authenticated using (user_id = auth.uid() or public.can_view_profile(id));
--   drop function if exists public.visible_profile_ids();

create or replace function public.visible_profile_ids()
returns setof uuid
language sql
stable
security definer
set search_path to 'public'
as $$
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
  union select a.id from public.profiles a
        where exists (select 1 from public.profiles x where x.id = (select id from me) and x.is_system_admin);
$$;

revoke all on function public.visible_profile_ids() from public;
grant execute on function public.visible_profile_ids() to authenticated;

drop policy if exists "Profiles visible to people you work with" on public.profiles;
create policy "Profiles visible to people you work with" on public.profiles
  for select to authenticated
  using (user_id = auth.uid() or id in (select public.visible_profile_ids()));
