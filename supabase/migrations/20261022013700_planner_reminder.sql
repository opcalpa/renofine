-- The planner's one reminder (guest-can-draw steg 6), 2026-10-22.
--
-- Carl 14 okt: "länken direkt + EN påminnelse efter 7 dagar utan återbesök.
-- Servicemejl om ritningen de bad oss spara, inget mer." The link goes out
-- when they save (saveDemoDrawing). This adds the reminder:
--
-- 1. planner_reminders: one row per visitor who gave their e-mail in the
--    planner, and when the reminder went (NULL = not yet). Written only by
--    the trigger below and the edge function (service role); no policies, so
--    no client can read or change it.
-- 2. A trigger notes the moment an ANONYMOUS user attaches an address: in
--    this app that only happens in "Mejla mig länken" (saveDemoDrawing), so
--    it is exactly "gave e-mail in the planner". Visitors who saved before
--    this migration have no row and get no reminder.
-- 3. planner_reminder_candidates(): every row not yet reminded, with the
--    address, the newest project they own and when they were last in the app
--    (sign-in or session refresh). select.ts in the function decides who is
--    due (7–30 days quiet).
-- 4. pg_cron calls the edge function once a day at 10.23 (Stockholm ≈ 11/12)
--    with the shared secret from Vault. Needs pg_net and the Vault secret
--    'planner_reminder_secret' (same value as the function's
--    PLANNER_REMINDER_SECRET) before the job does anything.
--
-- Revert:
--   select cron.unschedule('planner-reminder');
--   drop function if exists public.planner_reminder_candidates();
--   drop trigger if exists on_anonymous_user_gave_email on auth.users;
--   drop function if exists public.note_planner_email();
--   drop table if exists public.planner_reminders;

-- 1. The table.
create table if not exists public.planner_reminders (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email_given_at timestamptz not null default now(),
  reminder_sent_at timestamptz
);

alter table public.planner_reminders enable row level security;
revoke all on table public.planner_reminders from anon, authenticated;

-- 2. Note the address the moment an anonymous user gives it.
create or replace function public.note_planner_email()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  insert into public.planner_reminders (user_id) values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

revoke all on function public.note_planner_email() from public, anon, authenticated;

drop trigger if exists on_anonymous_user_gave_email on auth.users;
create trigger on_anonymous_user_gave_email
  after update of email on auth.users
  for each row
  when (old.is_anonymous is true and old.email is null and new.email is not null)
  execute function public.note_planner_email();

-- 3. Who might be due: everything select.ts needs, nothing more.
create or replace function public.planner_reminder_candidates()
returns table (
  user_id uuid,
  email text,
  project_id uuid,
  email_given_at timestamptz,
  last_seen_at timestamptz,
  reminder_sent_at timestamptz
)
language sql
stable
security definer
set search_path to 'public'
as $$
  select
    r.user_id,
    u.email::text,
    (
      select pr.id from public.projects pr
      join public.profiles pf on pf.id = pr.owner_id
      where pf.user_id = r.user_id
      order by pr.created_at desc
      limit 1
    ) as project_id,
    r.email_given_at,
    greatest(
      u.last_sign_in_at,
      (select max(coalesce(rt.updated_at, rt.created_at)) from auth.refresh_tokens rt where rt.user_id = r.user_id::text)
    ) as last_seen_at,
    r.reminder_sent_at
  from public.planner_reminders r
  join auth.users u on u.id = r.user_id
  where r.reminder_sent_at is null
    and r.email_given_at > now() - interval '31 days';
$$;

revoke all on function public.planner_reminder_candidates() from public, anon, authenticated;
grant execute on function public.planner_reminder_candidates() to service_role;

-- 4. Once a day.
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

select cron.unschedule('planner-reminder')
where exists (select 1 from cron.job where jobname = 'planner-reminder');
select cron.schedule(
  'planner-reminder',
  '23 10 * * *',
  $job$
    select net.http_post(
      url := 'https://pfyxywuchbakuphxhgec.supabase.co/functions/v1/planner-reminder',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-reminder-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'planner_reminder_secret')
      ),
      body := '{}'::jsonb
    )
    where exists (select 1 from vault.decrypted_secrets where name = 'planner_reminder_secret');
  $job$
);
