-- Who may see a profile, step 1 of 2 (granskning 2026-10-20, P0): additive only.
--
-- Today profiles has one SELECT policy, `TO authenticated USING (true)`, and
-- every demo visitor becomes an anonymous (= authenticated) user, so anyone can
-- list every profile's e-mail, phone, personnummer and bank account. Step 2
-- (20261020120100) swaps that policy for can_view_profile(). This step adds the
-- rule and the professionals' public card first, so the frontend can move onto
-- the card before the policy narrows.
--
-- can_view_profile is SECURITY DEFINER: it reads projects, project_shares and
-- property tables whose own policies select from profiles, and an invoker
-- function here would close that loop (the 2026-09-03 outage).
--
-- Revert:
--   drop function if exists public.professional_cards();
--   drop function if exists public.can_view_profile(uuid);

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
      select 1 from public.projects p
      where (p.owner_id = p_profile_id
             or exists (select 1 from public.project_shares s
                        where s.project_id = p.id and s.shared_with_user_id = p_profile_id))
        and (public.user_owns_project(p.id) or public.user_has_project_access(p.id))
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

revoke all on function public.can_view_profile(uuid) from public;
grant execute on function public.can_view_profile(uuid) to authenticated;

-- A professional's public card (Hitta proffs): business fields only, never
-- e-mail, phone, personnummer or bank. SECURITY DEFINER so it does not depend
-- on the row policy above; a function rather than a view because a definer
-- view is auto-updatable as its owner. (The older professional_profiles view
-- is security_invoker, unused by the app, and narrows with the policy.)
-- Your own card shows before you list yourself.
create or replace function public.professional_cards()
returns table (
  id uuid, name text, avatar_url text, company_name text, contractor_category text,
  company_description text, company_city text, company_address text,
  company_postal_code text, company_website text, certifications jsonb,
  latitude double precision, longitude double precision
)
language sql
stable
security definer
set search_path to 'public'
as $$
  select p.id, p.name, p.avatar_url, p.company_name, p.contractor_category, p.company_description,
         p.company_city, p.company_address, p.company_postal_code, p.company_website,
         p.certifications, p.latitude, p.longitude
  from public.profiles p
  where p.is_professional or p.user_id = auth.uid();
$$;

revoke all on function public.professional_cards() from public;
grant execute on function public.professional_cards() to authenticated;
