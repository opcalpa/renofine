-- Who may see a profile, step 2 of 2 (granskning 2026-10-20, P0).
--
-- Replaces `TO authenticated USING (true)` with can_view_profile() (step 1).
-- It is the only other SELECT policy on profiles, so nothing else wakes up
-- when the true policy goes. Your own row stays visible, which the ~35
-- policies that do `select id from profiles where user_id = auth.uid()` need.
--
-- Revert:
--   drop policy if exists "Profiles visible to people you work with" on public.profiles;
--   create policy "Authenticated users can view profiles" on public.profiles
--     for select to authenticated using (true);

drop policy if exists "Authenticated users can view profiles" on public.profiles;
drop policy if exists "Profiles visible to people you work with" on public.profiles;
create policy "Profiles visible to people you work with" on public.profiles
  for select to authenticated
  using (user_id = auth.uid() or public.can_view_profile(id));
