-- can_view_profile, faster (granskning 2026-10-20, P0, between step 1 and 2).
--
-- Step 1 asked "can you open this project?" for every project in the database
-- per profile row: 87 projects x four non-inlined SQL functions x every row
-- timed out a 29-profile scan. Ask it only for the projects the profile owns
-- or is shared on (usually one to three).
--
-- Revert: re-run the function body from 20261020120000_profile_visibility_rule.sql.

create or replace function public.can_view_profile(p_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  with me as (select public.get_user_profile_id() as id)
  select
    -- yourself
    p_profile_id = (select id from me)
    -- someone on a project you can open: its owner or anyone it is shared with
    or exists (
      select 1 from (
        select p.id from public.projects p where p.owner_id = p_profile_id
        union
        select s.project_id from public.project_shares s where s.shared_with_user_id = p_profile_id
      ) theirs
      where public.user_owns_project(theirs.id) or public.user_has_project_access(theirs.id)
    )
    -- someone who can open one of your projects
    or exists (
      select 1 from public.projects p
      join public.project_shares s on s.project_id = p.id
      where p.owner_id = (select id from me) and s.shared_with_user_id = p_profile_id
    )
    -- the owner or an accepted member of an address you belong to
    or exists (
      select 1 from public.properties pr
      where (pr.owner_id = (select id from me)
             or exists (select 1 from public.property_members m
                        where m.property_id = pr.id and m.member_profile_id = (select id from me)
                          and m.accepted_at is not null))
        and (pr.owner_id = p_profile_id
             or exists (select 1 from public.property_members m
                        where m.property_id = pr.id and m.member_profile_id = p_profile_id))
    )
    -- someone you have written to or heard from
    or exists (
      select 1 from public.direct_messages d
      where (d.from_user_id = (select id from me) and d.to_user_id = p_profile_id)
         or (d.to_user_id = (select id from me) and d.from_user_id = p_profile_id)
    )
    -- the public demo's team (seeded people, no real data)
    or public.is_public_demo_team_profile(p_profile_id)
    -- system admins
    or exists (select 1 from public.profiles a where a.id = (select id from me) and a.is_system_admin);
$$;
