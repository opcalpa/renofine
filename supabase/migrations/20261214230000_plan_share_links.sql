-- Dela ritningen som en länk, steg 1 (docs/beslut-fable-2026-12-14-dela-ritningen-som-lank.md § 3).
--
-- One link per project opens the drawing for someone without an account. The visitor is signed in
-- anonymously and redeem_plan_link() gives them an ordinary read-only share: Ritning = titta, every
-- other module 'none'. Nothing existing changes: a new table, one new nullable column on
-- project_shares and three new functions. The existing RLS reads the share row as for any viewer.
--
-- Link guests are told apart by project_shares.plan_link_id (not by `source`: its CHECK allows only
-- 'manual' and 'company', and widening it would change an existing constraint).
--
-- Revert:
--   drop function if exists public.close_plan_link(uuid);
--   drop function if exists public.redeem_plan_link(text);
--   alter table public.project_shares drop column if exists plan_link_id;
--   drop table if exists public.plan_share_links;
--   drop function if exists public.plan_link_token();

-- 16 characters a-z0-9 from the database's own random source.
create or replace function public.plan_link_token()
returns text
language sql
volatile
set search_path to 'public', 'extensions'
as $$
  select string_agg(substr('abcdefghijklmnopqrstuvwxyz0123456789', (get_byte(r.b, i) % 36) + 1, 1), '' order by i)
  from (select extensions.gen_random_bytes(16) as b) r, generate_series(0, 15) as i;
$$;

create table if not exists public.plan_share_links (
  id uuid primary key default gen_random_uuid(),
  token text not null unique default public.plan_link_token(),
  project_id uuid not null references public.projects(id) on delete cascade,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  start_view text not null default 'plan' check (start_view in ('plan', 'wall', '3d', 'walk')),
  start_room text,
  opened_count integer not null default 0,
  last_opened_at timestamptz
);

-- One open link per project: "Stäng länken" then "Skapa en ny".
create unique index if not exists plan_share_links_one_open_per_project
  on public.plan_share_links (project_id) where revoked_at is null;

alter table public.plan_share_links enable row level security;

drop policy if exists "Project owners manage plan links" on public.plan_share_links;
create policy "Project owners manage plan links"
  on public.plan_share_links
  for all
  to authenticated
  using (public.user_owns_project(project_id))
  with check (public.user_owns_project(project_id));

-- Which link a share came from; closing the link removes its shares.
alter table public.project_shares
  add column if not exists plan_link_id uuid references public.plan_share_links(id) on delete cascade;

create index if not exists project_shares_plan_link_id_idx
  on public.project_shares (plan_link_id) where plan_link_id is not null;

-- Opens a link for the signed-in (anonymous is enough) visitor. Owner or someone who already has a share:
-- nothing changes. Otherwise one share row with Ritning = titta and everything else 'none'.
create or replace function public.redeem_plan_link(p_token text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_uid uuid := auth.uid();
  v_profile uuid;
  v_link public.plan_share_links%rowtype;
  v_owner uuid;
  v_name text;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;

  select * into v_link from public.plan_share_links where token = lower(btrim(coalesce(p_token, '')));
  if not found or v_link.revoked_at is not null then
    return jsonb_build_object('status', 'closed');
  end if;

  select id into v_profile from public.profiles where user_id = v_uid limit 1;
  if v_profile is null then
    -- As handle_new_user does, for a user whose profile was never made.
    insert into public.profiles (user_id, name, email, is_system_admin, language_preference)
    values (v_uid, 'User', (select email from auth.users where id = v_uid), false, null)
    returning id into v_profile;
  end if;

  select owner_id, name into v_owner, v_name from public.projects where id = v_link.project_id;

  if v_owner is distinct from v_profile then
    if not exists (
      select 1 from public.project_shares
      where project_id = v_link.project_id and shared_with_user_id = v_profile
    ) then
      insert into public.project_shares (
        project_id, shared_with_user_id, role, plan_link_id, source,
        space_planner_access,
        tasks_access, tasks_scope, timeline_access, purchases_access, purchases_scope,
        overview_access, teams_access, budget_access, files_access,
        customer_view_access, time_tracking_access, can_create_purchase_requests
      ) values (
        v_link.project_id, v_profile, 'viewer', v_link.id, 'manual',
        'view',
        'none', 'assigned', 'none', 'none', 'assigned',
        'none', 'none', 'none', 'none',
        'none', 'none', false
      );
      -- A visitor is not a team member: the share trigger's "member added" stays out of the project's feed.
      delete from public.activity_log
      where project_id = v_link.project_id and entity_id = v_profile
        and action = 'member_added' and created_at >= now();
    end if;
    update public.plan_share_links
      set opened_count = opened_count + 1, last_opened_at = now()
      where id = v_link.id;
  end if;

  return jsonb_build_object(
    'status', 'open',
    'project_id', v_link.project_id,
    'project_name', v_name,
    'start_view', v_link.start_view,
    'start_room', v_link.start_room
  );
end;
$$;

-- Closes a link: nobody can open it again, and everyone who came in through it loses the drawing.
create or replace function public.close_plan_link(p_link_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_project uuid;
  v_guests uuid[];
begin
  select project_id into v_project from public.plan_share_links where id = p_link_id;
  if v_project is null or not public.user_owns_project(v_project) then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  update public.plan_share_links set revoked_at = coalesce(revoked_at, now()) where id = p_link_id;

  -- Two statements: the share trigger logs "member removed" when the delete ends, and those rows go too.
  select array_agg(shared_with_user_id) into v_guests from public.project_shares where plan_link_id = p_link_id;
  delete from public.project_shares where plan_link_id = p_link_id;
  delete from public.activity_log
  where project_id = v_project and action = 'member_removed' and created_at >= now()
    and entity_id = any(coalesce(v_guests, '{}'));
end;
$$;

revoke all on function public.plan_link_token() from public, anon;
revoke all on function public.redeem_plan_link(text) from public, anon;
revoke all on function public.close_plan_link(uuid) from public, anon;
grant execute on function public.plan_link_token() to authenticated;
grant execute on function public.redeem_plan_link(text) to authenticated;
grant execute on function public.close_plan_link(uuid) to authenticated;
