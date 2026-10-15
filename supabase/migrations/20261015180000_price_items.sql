-- Firmans prislista ("Artiklar"): ett à-pris per sak firman säljer, som
-- mängderna i planeraren och offertens "antal ur ritningen" läser.
-- BACKLOG company-price-list-articles (Fable-beslut 15 okt, Carl: ja, firma
-- först och tid per enhet).
--
-- Ägare: firman (company_id) när personen är medlem i en, annars personen
-- själv (profile_id) — enmansfirman utan companies-rad. Exakt en av dem.
-- Nyckel: kind + key. 'object' = objektdefinitionens id i planeraren
-- (electrical_outlet_double …), 'work' = arbete per enhet (floor_sqm,
-- wall_sqm, skirting_m), 'material' = firmans egna. Inga rader från oss:
-- listan fylls av firman ("ingen katalog" står).
--
-- Additiv, rör inga befintliga data.
--
-- REVERT:
--   DROP TABLE IF EXISTS public.price_items CASCADE;

create table if not exists public.price_items (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid references public.companies(id) on delete cascade,
  profile_id      uuid references public.profiles(id) on delete cascade,
  kind            text not null check (kind in ('object','work','material')),
  key             text not null,
  title           text not null,
  unit            text not null default 'st' check (unit in ('st','m2','m','h')),
  -- Proffs räknar ex moms (CLAUDE.md: alla belopp märkta).
  unit_price_ex_vat numeric(12,2),
  hours_per_unit  numeric(8,2),
  is_rot_eligible boolean not null default false,
  supplier_url    text,
  notes           text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint price_items_one_owner check ((company_id is null) <> (profile_id is null))
);

-- One price per thing per owner. Two partial indexes: a unique index over a
-- nullable column treats NULLs as distinct, so (company_id, kind, key) alone
-- would let a person write the same key twice.
create unique index if not exists price_items_company_key
  on public.price_items (company_id, kind, key) where company_id is not null;
create unique index if not exists price_items_profile_key
  on public.price_items (profile_id, kind, key) where profile_id is not null;

alter table public.price_items enable row level security;

-- Members read and write their company's list; a person owns their own rows.
-- my_company_ids() and get_user_profile_id() are the house's SECURITY DEFINER
-- helpers (no recursion through company_members' own policies).
drop policy if exists price_items_select on public.price_items;
create policy price_items_select on public.price_items
  for select using (
    company_id in (select public.my_company_ids())
    or profile_id = (select public.get_user_profile_id())
  );

drop policy if exists price_items_write on public.price_items;
create policy price_items_write on public.price_items
  for all using (
    company_id in (select public.my_company_ids())
    or profile_id = (select public.get_user_profile_id())
  )
  with check (
    company_id in (select public.my_company_ids())
    or profile_id = (select public.get_user_profile_id())
  );

create or replace function public.tg_price_items_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end; $$;

drop trigger if exists price_items_updated_at on public.price_items;
create trigger price_items_updated_at before update on public.price_items
  for each row execute function public.tg_price_items_updated_at();
