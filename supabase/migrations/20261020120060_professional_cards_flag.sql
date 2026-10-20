-- professional_cards also says whether the card is listed (granskning 2026-10-20, P0).
-- It returns your own card before you list yourself (the profile page's
-- preview), so Hitta proffs filters on is_professional. Nothing calls the
-- function yet, so dropping it is safe.
--
-- Revert: re-run the professional_cards block from 20261020120000_profile_visibility_rule.sql.

drop function if exists public.professional_cards();
create function public.professional_cards()
returns table (
  id uuid, name text, avatar_url text, company_name text, contractor_category text,
  company_description text, company_city text, company_address text,
  company_postal_code text, company_website text, certifications jsonb,
  latitude double precision, longitude double precision, is_professional boolean
)
language sql
stable
security definer
set search_path to 'public'
as $$
  select p.id, p.name, p.avatar_url, p.company_name, p.contractor_category, p.company_description,
         p.company_city, p.company_address, p.company_postal_code, p.company_website,
         p.certifications, p.latitude, p.longitude, coalesce(p.is_professional, false)
  from public.profiles p
  where p.is_professional or p.user_id = auth.uid();
$$;

revoke all on function public.professional_cards() from public;
grant execute on function public.professional_cards() to authenticated;
