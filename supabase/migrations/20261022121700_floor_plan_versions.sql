-- Planversioner (BACKLOG plan-versions-and-revision-clouds), 2026-10-22.
--
-- "Spara som version": a named, dated snapshot of a plan's parts with a revision letter (A, B,
-- C…), so the planner can draw revision clouds around what changed since the drawing the
-- builder has, and the sheet export can print the revision rows in the title block.
--
-- 1. floor_plan_versions: one row per saved version. `shapes` holds the plan's parts as the same
--    rows floor_map_shapes stores (shape_data in millimetres, schema_version per row), without
--    plan_id. A version is never edited, only added or removed; (plan_id, rev) is unique.
-- 2. RLS: everyone who can see the project sees its versions (owner, shared, public demo); the
--    owner and those who may edit the project save them; only the owner removes one.
--
-- Revert:
--   drop table if exists public.floor_plan_versions;

-- 1. The table.
create table if not exists public.floor_plan_versions (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.floor_map_plans (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  rev text not null check (rev ~ '^[A-Z]{1,3}$'),
  name text not null default '',
  created_by uuid references public.profiles (id) on delete set null default public.get_user_profile_id(),
  created_at timestamptz not null default now(),
  shapes jsonb not null default '[]'::jsonb,
  constraint floor_plan_versions_plan_rev_key unique (plan_id, rev)
);

create index if not exists idx_floor_plan_versions_plan_id on public.floor_plan_versions (plan_id);
create index if not exists idx_floor_plan_versions_project_id on public.floor_plan_versions (project_id);

alter table public.floor_plan_versions enable row level security;

-- 2. Who sees, saves and removes versions.
drop policy if exists "Project members can view plan versions" on public.floor_plan_versions;
create policy "Project members can view plan versions" on public.floor_plan_versions
for select using (
  public.user_owns_project(project_id)
  or public.user_has_project_access(project_id)
  or public.is_public_demo_project(project_id)
);

drop policy if exists "Editors can save plan versions" on public.floor_plan_versions;
create policy "Editors can save plan versions" on public.floor_plan_versions
for insert with check (
  (public.user_owns_project(project_id) or public.user_can_manage_project(project_id))
  -- The plan must be this project's own.
  and exists (
    select 1 from public.floor_map_plans p
    where p.id = floor_plan_versions.plan_id and p.project_id = floor_plan_versions.project_id
  )
);

drop policy if exists "Owners can remove plan versions" on public.floor_plan_versions;
create policy "Owners can remove plan versions" on public.floor_plan_versions
for delete using (public.user_owns_project(project_id));

grant select, insert, delete on table public.floor_plan_versions to authenticated;
grant select on table public.floor_plan_versions to anon;
