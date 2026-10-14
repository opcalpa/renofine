-- Anonymous users (guest-can-draw, B lat), 2026-10-14.
--
-- A visitor who asks us to e-mail them their drawing becomes an anonymous
-- Supabase user, then attaches the address. Three things must hold first:
--
-- 1. The profile learns the e-mail. handle_new_user copies NEW.email at
--    insert, which for an anonymous user is NULL; the address arrives later
--    as an UPDATE. Only the e-mail is synced — never is_system_admin.
-- 2. An anonymous user cannot make our servers e-mail strangers. They own
--    their project, and owners may create invitations / intake requests,
--    which the send-* functions mail out with our domain. RESTRICTIVE, so it
--    narrows every existing permissive policy instead of adding to them.
-- 3. Abandoned anonymous users are removed after 30 days, one at a time, so a
--    single row that cannot cascade does not stop the rest.
--
-- Revert:
--   drop trigger if exists on_auth_user_email_changed on auth.users;
--   drop function if exists public.sync_profile_email();
--   drop policy if exists "Anonymous users cannot invite" on public.project_invitations;
--   drop policy if exists "Anonymous users cannot send intake requests" on public.customer_intake_requests;
--   select cron.unschedule('cleanup-anonymous-users');
--   drop function if exists public.cleanup_anonymous_users();

-- 1. Profile e-mail follows the account's e-mail.
create or replace function public.sync_profile_email()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  update public.profiles set email = new.email where user_id = new.id;
  return new;
end;
$$;

drop trigger if exists on_auth_user_email_changed on auth.users;
create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row
  when (new.email is distinct from old.email)
  execute function public.sync_profile_email();

-- 2. No outgoing mail on behalf of an anonymous user.
drop policy if exists "Anonymous users cannot invite" on public.project_invitations;
create policy "Anonymous users cannot invite"
  on public.project_invitations
  as restrictive
  for insert
  to authenticated
  with check (coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false);

drop policy if exists "Anonymous users cannot send intake requests" on public.customer_intake_requests;
create policy "Anonymous users cannot send intake requests"
  on public.customer_intake_requests
  as restrictive
  for insert
  to authenticated
  with check (coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false);

-- 3. Clean up anonymous users nobody came back to.
create extension if not exists pg_cron with schema pg_catalog;

create or replace function public.cleanup_anonymous_users()
returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  u record;
  removed integer := 0;
begin
  for u in
    select id from auth.users
    where is_anonymous is true
      and created_at < now() - interval '30 days'
      and coalesce(last_sign_in_at, created_at) < now() - interval '30 days'
  loop
    begin
      delete from auth.users where id = u.id;
      removed := removed + 1;
    exception when others then
      raise warning 'cleanup_anonymous_users: kept % (%)', u.id, sqlerrm;
    end;
  end loop;
  return removed;
end;
$$;

revoke all on function public.cleanup_anonymous_users() from public, anon, authenticated;

select cron.unschedule('cleanup-anonymous-users')
where exists (select 1 from cron.job where jobname = 'cleanup-anonymous-users');
select cron.schedule('cleanup-anonymous-users', '17 3 * * *', 'select public.cleanup_anonymous_users()');
