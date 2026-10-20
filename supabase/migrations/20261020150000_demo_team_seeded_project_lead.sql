-- The public demo's team no longer includes Carl's real account (Carl 2026-10-20).
--
-- Every visitor can read the demo team's profiles (visible_profile_ids), and the
-- only member with a profile was Carl's own (gmail, phone). The admin share,
-- Carl's three activity rows and one time entry in the demo move to a seeded
-- project lead, "Sara Holm" <projektledare@renomate.demo> (auth user created
-- with the admin API, no password: nobody can sign in as her). Carl keeps
-- editing the demo through his system-admin account. Carl's account is not
-- touched. The seed functions never write project_shares, so a reseed keeps this.
--
-- Revert:
--   update public.project_shares set shared_with_user_id = '8b0ba3aa-25c1-4e82-99ed-419301129593', display_name = 'Carl Palmquist'
--     where id = 'bfd308b1-47a4-49e0-9589-33bf6e5597fc';
--   update public.activity_log set actor_id = '8b0ba3aa-25c1-4e82-99ed-419301129593'
--     where id in ('1bcf013d-1f77-411c-937f-4e46f1708c6e','55243ca0-cdca-4a4b-b16a-a75fc19392e3','9ac3fbbf-6cfc-4ab6-a043-a8c12b3f2606');
--   update public.time_entries set user_id = '8b0ba3aa-25c1-4e82-99ed-419301129593'
--     where id = '043901c5-f2f9-4105-8970-8561128f6a0c';

do $$
declare sara uuid;
begin
  select id into sara from public.profiles where email = 'projektledare@renomate.demo';
  if sara is null then
    raise notice 'seeded project lead missing; nothing moved';
    return;
  end if;

  update public.profiles set name = 'Sara Holm' where id = sara;

  update public.project_shares set shared_with_user_id = sara, display_name = 'Sara Holm'
  where id = 'bfd308b1-47a4-49e0-9589-33bf6e5597fc'
    and shared_with_user_id = '8b0ba3aa-25c1-4e82-99ed-419301129593';

  update public.activity_log set actor_id = sara
  where id in ('1bcf013d-1f77-411c-937f-4e46f1708c6e','55243ca0-cdca-4a4b-b16a-a75fc19392e3','9ac3fbbf-6cfc-4ab6-a043-a8c12b3f2606')
    and actor_id = '8b0ba3aa-25c1-4e82-99ed-419301129593';

  update public.time_entries set user_id = sara
  where id = '043901c5-f2f9-4105-8970-8561128f6a0c'
    and user_id = '8b0ba3aa-25c1-4e82-99ed-419301129593';
end $$;
