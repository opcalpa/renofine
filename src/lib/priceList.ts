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
import { indexPrices, type PriceIndex, type PriceItem, type PriceKind, type PriceUnit } from './priceListCore';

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
