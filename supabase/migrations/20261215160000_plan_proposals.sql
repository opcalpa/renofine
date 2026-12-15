-- Mottagarens ändringar (docs/beslut-fable-2026-12-15-foresla-andringar.md § 5, S2).
--
-- Someone who got the drawing's link changes it as if it were theirs; the changes are kept as edits against the
-- owner's drawing, one row per drawing and person, and the owner approves or rejects them one at a time. Approving
-- writes the owner's drawing through the ordinary planner (an approved edit is then simply no longer different);
-- only a rejection has to be remembered, so the same edit does not come back.
--
-- Writes go through two functions, never straight to the table: only a person with an account and the link saves
-- edits (their own row), only the owner rejects. Both read who the caller is from the session.
--
-- Also here, found 15 dec: a link guest passes user_has_project_access, so the INSERT policies on comments let
-- someone who opened a link write comments in the project (reading them is already refused). A restrictive policy
-- closes that for every kind of comment.

create table if not exists public.plan_proposals (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  plan_id uuid not null references public.floor_map_plans(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  author_name text not null default '',
  edits jsonb not null default '[]'::jsonb,
  -- shape id -> the fingerprint of the edit the owner rejected
  rejected jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (plan_id, author_id)
);

create index if not exists plan_proposals_project_id_idx on public.plan_proposals (project_id);

alter table public.plan_proposals enable row level security;

drop policy if exists "Authors and project owners read proposals" on public.plan_proposals;
create policy "Authors and project owners read proposals"
  on public.plan_proposals
  for select
  to authenticated
  using (author_id = (select public.get_user_profile_id()) or public.user_owns_project(project_id));

create or replace function public.save_plan_proposal(p_plan_id uuid, p_edits jsonb, p_author_name text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_profile uuid;
  v_project uuid;
  v_row public.plan_proposals%rowtype;
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'an account is needed' using errcode = '28000';
  end if;
  v_profile := public.get_user_profile_id();
  select project_id into v_project from public.floor_map_plans where id = p_plan_id;
  if v_project is null or v_profile is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  -- The owner draws in the drawing itself; a proposal is someone else's.
  if public.user_owns_project(v_project) or not exists (
    select 1 from public.project_shares where project_id = v_project and shared_with_user_id = v_profile
  ) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if jsonb_typeof(p_edits) is distinct from 'array' or jsonb_array_length(p_edits) > 3000 or octet_length(p_edits::text) > 3000000 then
    raise exception 'proposal too large' using errcode = '22023';
  end if;

  insert into public.plan_proposals (project_id, plan_id, author_id, author_name, edits)
  values (v_project, p_plan_id, v_profile, left(btrim(coalesce(p_author_name, '')), 80), p_edits)
  on conflict (plan_id, author_id) do update
    set edits = excluded.edits,
        author_name = case when excluded.author_name = '' then plan_proposals.author_name else excluded.author_name end,
        updated_at = now()
  returning * into v_row;

  return jsonb_build_object('id', v_row.id, 'rejected', v_row.rejected);
end;
$$;

create or replace function public.reject_plan_edit(p_proposal_id uuid, p_shape_id text, p_fingerprint text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_project uuid;
begin
  select project_id into v_project from public.plan_proposals where id = p_proposal_id;
  if v_project is null or not public.user_owns_project(v_project) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update public.plan_proposals
    set rejected = case
      when p_fingerprint is null then rejected - p_shape_id
      else rejected || jsonb_build_object(p_shape_id, p_fingerprint)
    end
    where id = p_proposal_id;
end;
$$;

revoke all on function public.save_plan_proposal(uuid, jsonb, text) from public, anon;
revoke all on function public.reject_plan_edit(uuid, text, text) from public, anon;
grant execute on function public.save_plan_proposal(uuid, jsonb, text) to authenticated;
grant execute on function public.reject_plan_edit(uuid, text, text) to authenticated;

-- The link says whose drawing it is: "Calles ritning". Only the first name.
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
  v_owner_name text;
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
    -- An anonymous visitor has no profile yet: the trigger skips them.
    insert into public.profiles (user_id, name, email, is_system_admin, language_preference)
    values (v_uid, 'User', (select email from auth.users where id = v_uid), false, null)
    returning id into v_profile;
  end if;

  select owner_id, name into v_owner, v_name from public.projects where id = v_link.project_id;
  select nullif(split_part(btrim(coalesce(name, '')), ' ', 1), '') into v_owner_name from public.profiles where id = v_owner;
  if v_owner_name = 'User' then
    v_owner_name := null;
  end if;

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
      -- A link visitor is not a member: no "lades till" row in the project's activity.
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
    'owner_name', v_owner_name,
    'start_view', v_link.start_view,
    'start_room', v_link.start_room
  );
end;
$$;

revoke all on function public.redeem_plan_link(text) from public, anon;
grant execute on function public.redeem_plan_link(text) to authenticated;

-- Link guests write no comments, of any kind.
create or replace function public.is_plan_link_guest_of(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select p_project_id is not null and exists (
    select 1 from public.project_shares
    where project_id = p_project_id
      and shared_with_user_id = public.get_user_profile_id()
      and plan_link_id is not null
  );
$$;

revoke all on function public.is_plan_link_guest_of(uuid) from public, anon;
grant execute on function public.is_plan_link_guest_of(uuid) to authenticated;

drop policy if exists "Link guests write no comments" on public.comments;
create policy "Link guests write no comments"
  on public.comments
  as restrictive
  for insert
  to authenticated
  with check (
    not public.is_plan_link_guest_of(coalesce(
      comments.project_id,
      (select t.project_id from public.tasks t where t.id = comments.task_id),
      (select m.project_id from public.materials m where m.id = comments.material_id),
      (select q.project_id from public.quotes q
        where comments.entity_type = 'quote'
          and comments.entity_id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          and q.id = comments.entity_id::uuid)
    ))
  );
