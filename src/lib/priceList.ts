/**
 * Firmans prislista, the data half: whose list a project reads, loading it,
 * and saving one price. The pure rules are in `priceListCore.ts`.
 *
 * Whose list (Carl 2026-10-15: firma först): the project's company if it has
 * one, else the company the person is a member of, else the person's own
 * list — the one-man firm without a companies row. A homeowner gets no owner
 * at all (`useIsProfessional`), so nothing shows a price to them.
 */

import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { create } from 'zustand';
import { indexPrices, priceKey, type PriceIndex, type PriceItem, type PriceKind, type PriceUnit } from './priceListCore';
import { parseEstimationSettings } from './materialRecipes';

export type PriceOwner = { companyId: string; profileId?: undefined } | { profileId: string; companyId?: undefined };

async function resolveOwner(projectId: string | null): Promise<PriceOwner | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase.from('profiles').select('id').eq('user_id', user.id).maybeSingle();
  if (!profile) return null;
  if (projectId) {
    const { data: project } = await supabase.from('projects').select('company_id').eq('id', projectId).maybeSingle();
    if (project?.company_id) return { companyId: project.company_id };
  }
  const { data: member } = await supabase
    .from('company_members')
    .select('company_id')
    .eq('profile_id', profile.id)
    .limit(1)
    .maybeSingle();
  return member?.company_id ? { companyId: member.company_id } : { profileId: profile.id };
}

type Row = {
  id: string;
  kind: string;
  key: string;
  title: string;
  unit: string;
  unit_price_ex_vat: number | null;
  hours_per_unit: number | null;
};

const toItem = (r: Row): PriceItem => ({
  id: r.id,
  kind: r.kind as PriceKind,
  key: r.key,
  title: r.title,
  unit: r.unit as PriceUnit,
  unitPriceExVat: r.unit_price_ex_vat,
  hoursPerUnit: r.hours_per_unit,
});

const ownerFilter = (owner: PriceOwner) =>
  owner.companyId ? (['company_id', owner.companyId] as const) : (['profile_id', owner.profileId] as const);

export async function loadPriceList(owner: PriceOwner): Promise<PriceItem[]> {
  const [col, val] = ownerFilter(owner);
  const { data, error } = await supabase
    .from('price_items')
    .select('id, kind, key, title, unit, unit_price_ex_vat, hours_per_unit')
    .eq(col, val);
  if (error) throw error;
  return (data ?? []).map(toItem);
}

export interface PriceInput {
  kind: PriceKind;
  key: string;
  title: string;
  unit: PriceUnit;
  unitPriceExVat: number | null;
}

/** Write one price: the row for this key is updated, or made the first time a price is typed. */
export async function savePrice(owner: PriceOwner, input: PriceInput): Promise<void> {
  const [col, val] = ownerFilter(owner);
  const { data: existing, error: readError } = await supabase
    .from('price_items')
    .select('id')
    .eq(col, val)
    .eq('kind', input.kind)
    .eq('key', input.key)
    .maybeSingle();
  if (readError) throw readError;
  if (existing) {
    const { error } = await supabase
      .from('price_items')
      .update({ unit_price_ex_vat: input.unitPriceExVat })
      .eq('id', existing.id);
    if (error) throw error;
    return;
  }
  const { error } = await supabase.from('price_items').insert({
    company_id: owner.companyId ?? null,
    profile_id: owner.profileId ?? null,
    kind: input.kind,
    key: input.key,
    title: input.title,
    unit: input.unit,
    unit_price_ex_vat: input.unitPriceExVat,
  });
  if (error) throw error;
}

/**
 * The price list a project reads. `enabled` false (a homeowner, the demo) =
 * no owner, no list, no queries.
 */
export function usePriceList(projectId: string | null, enabled: boolean) {
  const queryClient = useQueryClient();
  const ownerQuery = useQuery({
    queryKey: ['price-owner', projectId],
    queryFn: () => resolveOwner(projectId),
    enabled,
    staleTime: 5 * 60_000,
  });
  const owner = ownerQuery.data ?? null;
  const ownerKey = owner ? (owner.companyId ?? owner.profileId) : null;
  const listQuery = useQuery({
    queryKey: ['price-items', ownerKey],
    queryFn: () => loadPriceList(owner!),
    enabled: enabled && !!owner,
    staleTime: 60_000,
  });
  const index: PriceIndex = indexPrices(listQuery.data ?? []);

  const save = useCallback(
    async (input: PriceInput) => {
      if (!owner) return;
      await savePrice(owner, input);
      await queryClient.invalidateQueries({ queryKey: ['price-items', ownerKey] });
    },
    [owner, ownerKey, queryClient]
  );

  return { owner, index, ready: !!owner && listQuery.isSuccess, save };
}

/**
 * The example project's price list: a visitor looking at the demo as a firm types prices that live
 * in this browser only (nobody owns the demo, nothing is written), so she sees what the list does
 * before she has an account. Same shape as `usePriceList`.
 */
// Kept in this browser like the visitor's drawing (blind review 22 okt: a reload emptied them).
const DEMO_PRICES_KEY = 'rf:demo-prices:v1';
function readDemoPrices(): PriceItem[] {
  try {
    const raw = localStorage.getItem(DEMO_PRICES_KEY);
    const items = raw ? (JSON.parse(raw) as PriceItem[]) : [];
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
}
const useDemoPrices = create<{ items: PriceItem[] }>(() => ({ items: readDemoPrices() }));

export function useDemoPriceList() {
  const items = useDemoPrices((s) => s.items);
  const index: PriceIndex = indexPrices(items);
  const save = useCallback(async (input: PriceInput) => {
    const key = priceKey(input.kind, input.key);
    const rest = useDemoPrices.getState().items.filter((i) => priceKey(i.kind, i.key) !== key);
    const item: PriceItem = { id: key, kind: input.kind, key: input.key, title: input.title, unit: input.unit, unitPriceExVat: input.unitPriceExVat, hoursPerUnit: null };
    const items = [...rest, item];
    useDemoPrices.setState({ items });
    try {
      localStorage.setItem(DEMO_PRICES_KEY, JSON.stringify(items));
    } catch {
      // Blocked storage: the prices live as long as the tab.
    }
  }, []);
  return { owner: null, index, ready: true, save };
}

/** How many prices the visitor typed in this browser (the save dialog says they come along). */
export function demoPriceCount(): number {
  return readDemoPrices().filter((i) => i.unitPriceExVat !== null).length;
}

/**
 * "Spara min ritning" (beslut 4 nov § 2): the prices typed in this browser go into the new account's price list,
 * so the next project and the quote know them. Returns how many were written; the browser keeps its copy.
 */
export async function carryDemoPrices(projectId: string): Promise<number> {
  const items = readDemoPrices().filter((i) => i.unitPriceExVat !== null);
  if (items.length === 0) return 0;
  const owner = await resolveOwner(projectId);
  if (!owner) return 0;
  let written = 0;
  for (const item of items) {
    try {
      await savePrice(owner, { kind: item.kind, key: item.key, title: item.title, unit: item.unit, unitPriceExVat: item.unitPriceExVat });
      written++;
    } catch (error) {
      console.error('Failed to carry a price to the new price list:', error);
    }
  }
  return written;
}

/** What el and VVS cost per point drawn: the firm's hourly rate and hours per point (Profil). */
export interface PointRates {
  hourlyRate: number | null;
  electricalHoursPerPoint: number;
  plumbingHoursPerPoint: number;
}

async function loadPointRates(): Promise<PointRates | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from('profiles').select('default_hourly_rate, estimation_settings').eq('user_id', user.id).maybeSingle();
  if (!data) return null;
  const settings = parseEstimationSettings(data.estimation_settings as Record<string, unknown> | null);
  return {
    hourlyRate: data.default_hourly_rate ?? null,
    electricalHoursPerPoint: settings.electrical_hours_per_point,
    plumbingHoursPerPoint: settings.plumbing_hours_per_point,
  };
}

export function usePointRates(enabled: boolean): PointRates | null {
  const query = useQuery({ queryKey: ['point-rates'], queryFn: loadPointRates, enabled, staleTime: 5 * 60_000 });
  return enabled ? (query.data ?? null) : null;
}
