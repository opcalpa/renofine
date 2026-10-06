-- Creating an address has failed with 403 since the epic shipped (2026-08-24).
--
-- createProperty does INSERT ... RETURNING id. RETURNING makes Postgres apply
-- the SELECT policy to the new row, and that policy asked
-- user_owns_property(id) — a SECURITY DEFINER lookup of the row by id, which
-- cannot see the row the statement is still inserting. Owner = NULL, check
-- false, whole insert rejected. Every address in the table was made by the
-- backfill; none was ever created by the app.
--
-- Read owner_id off the row itself instead. Same rule, no self-lookup.
-- Verified before the fix as the owner: plain INSERT passed, INSERT RETURNING
-- failed with "new row violates row-level security policy".
--
-- Revert:
--   DROP POLICY IF EXISTS "Members can view properties" ON public.properties;
--   CREATE POLICY "Members can view properties" ON public.properties FOR SELECT
--   USING (public.user_owns_property(id) OR public.user_is_property_member(id));

DROP POLICY IF EXISTS "Members can view properties" ON public.properties;
CREATE POLICY "Members can view properties"
ON public.properties FOR SELECT
USING (
  owner_id = public.get_user_profile_id()
  OR public.user_is_property_member(id)
);
